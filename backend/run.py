"""Start the API with an asyncio loop compatible with aiomqtt on Windows."""
import asyncio
import os
from pathlib import Path
import sys

if os.name == "nt":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

import uvicorn

APP_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(APP_DIR))
config = uvicorn.Config(
    "app.main:app",
    host="127.0.0.1",
    port=8000,
    loop="none",
)
server = uvicorn.Server(config)
loop = asyncio.new_event_loop()
asyncio.set_event_loop(loop)
try:
    loop.run_until_complete(server.serve())
finally:
    loop.close()
