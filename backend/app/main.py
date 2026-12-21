import asyncio
import json
import os
import sqlite3
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path

import aiomqtt
from fastapi import FastAPI, HTTPException, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

# aiomqtt needs an event loop with add_reader support on Windows.
if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

ROOT = Path(__file__).resolve().parents[1]
DB = Path(os.getenv("NEXUS_DB", ROOT / "nexus.db"))
BROKER = os.getenv("NEXUS_MQTT_HOST", "127.0.0.1")
connections: set[WebSocket] = set()
stop = asyncio.Event()


def database():
    conn = sqlite3.connect(DB)
    conn.row_factory = sqlite3.Row
    conn.execute("CREATE TABLE IF NOT EXISTS telemetry (id INTEGER PRIMARY KEY, device_id TEXT NOT NULL, received_at TEXT NOT NULL, payload TEXT NOT NULL)")
    conn.execute("CREATE TABLE IF NOT EXISTS devices (device_id TEXT PRIMARY KEY, device_type TEXT, room TEXT, status TEXT, state TEXT, updated_at TEXT)")
    return conn


class Command(BaseModel):
    action: str = Field(min_length=2, max_length=40)
    value: bool | int | float | str


async def broadcast(message: dict):
    dead = []
    for socket in connections:
        try:
            await socket.send_json(message)
        except Exception:
            dead.append(socket)
    for socket in dead:
        connections.discard(socket)


async def consume_mqtt():
    while not stop.is_set():
        try:
            async with aiomqtt.Client(BROKER, 1883, identifier="nexus-backend") as client:
                await client.subscribe("nexus/devices/+/+")
                async for message in client.messages:
                    topic = str(message.topic)
                    try:
                        payload = json.loads(message.payload.decode())
                    except (UnicodeDecodeError, json.JSONDecodeError):
                        continue
                    parts = topic.split("/")
                    if len(parts) != 4:
                        continue
                    device_id, kind = parts[2], parts[3]
                    now = datetime.now(timezone.utc).isoformat()
                    with database() as conn:
                        if kind == "telemetry":
                            conn.execute("INSERT INTO telemetry(device_id,received_at,payload) VALUES(?,?,?)", (device_id, now, json.dumps(payload)))
                            conn.execute("INSERT INTO devices(device_id,device_type,room,status,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(device_id) DO UPDATE SET device_type=excluded.device_type,room=excluded.room,status='online',updated_at=excluded.updated_at", (device_id, payload.get("device_type"), payload.get("room"), "online", now))
                        elif kind == "status":
                            conn.execute("INSERT INTO devices(device_id,status,updated_at) VALUES(?,?,?) ON CONFLICT(device_id) DO UPDATE SET status=excluded.status,updated_at=excluded.updated_at", (device_id, payload.get("status", "unknown"), now))
                        elif kind == "state":
                            conn.execute("INSERT INTO devices(device_id,state,updated_at) VALUES(?,?,?) ON CONFLICT(device_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at", (device_id, json.dumps(payload), now))
                    if kind in {"telemetry", "status", "state", "event"}:
                        await broadcast({"topic": topic, "kind": kind, "payload": payload, "received_at": now})
        except asyncio.CancelledError:
            raise
        except Exception:
            await asyncio.sleep(2)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    with database():
        pass
    stop.clear()
    task = asyncio.create_task(consume_mqtt())
    yield
    stop.set()
    task.cancel()
    try:
        await task
    except asyncio.CancelledError:
        pass


app = FastAPI(title="NEXUS IoT API", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health():
    return {"status": "ok", "mqtt_host": BROKER}


@app.get("/api/devices")
def list_devices():
    with database() as conn:
        rows = conn.execute("SELECT * FROM devices ORDER BY room, device_id").fetchall()
        result = []
        for row in rows:
            item = dict(row)
            item["state"] = json.loads(item["state"]) if item["state"] else None
            latest = conn.execute("SELECT payload,received_at FROM telemetry WHERE device_id=? ORDER BY id DESC LIMIT 1", (item["device_id"],)).fetchone()
            item["latest"] = {**json.loads(latest["payload"]), "received_at": latest["received_at"]} if latest else None
            result.append(item)
        return result


@app.get("/api/telemetry")
def telemetry(limit: int = 100):
    with database() as conn:
        rows = conn.execute("SELECT device_id,received_at,payload FROM telemetry ORDER BY id DESC LIMIT ?", (max(1, min(limit, 500)),)).fetchall()
        return [{"device_id": r["device_id"], "received_at": r["received_at"], **json.loads(r["payload"])} for r in reversed(rows)]


@app.post("/api/devices/{device_id}/commands")
async def send_command(device_id: str, command: Command):
    command_id = f"cmd-{int(datetime.now(timezone.utc).timestamp() * 1000)}"
    payload = {"command_id": command_id, **command.model_dump()}
    try:
        async with aiomqtt.Client(BROKER, 1883, identifier="nexus-api-command") as client:
            await client.publish(f"nexus/devices/{device_id}/command", json.dumps(payload), qos=1)
    except Exception as exc:
        raise HTTPException(status_code=503, detail=f"MQTT broker unavailable: {exc}") from exc
    return {"accepted": True, **payload}


@app.websocket("/ws")
async def websocket_endpoint(socket: WebSocket):
    await socket.accept()
    connections.add(socket)
    try:
        while True:
            await socket.receive_text()
    except WebSocketDisconnect:
        connections.discard(socket)
