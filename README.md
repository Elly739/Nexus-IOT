# NEXUS IoT

NEXUS IoT is a software-only smart-home simulator. C++ virtual devices publish MQTT telemetry and subscribe to commands. Mosquitto routes messages, the Python API stores telemetry and streams live updates, and the React dashboard will show rooms, device state and controls.

## Architecture

`C++ devices → Mosquitto → FastAPI / SQLite → WebSocket → React`

Commands flow back through FastAPI and MQTT to the C++ device. Device-reported state is the source of truth shown by the UI.

## Local development

Prerequisites: Visual Studio 2019 or newer with the C++ workload, CMake, vcpkg, Python 3.11+, Node.js, and Mosquitto. Paho MQTT C++ and its required Paho C library are declared in the simulator's vcpkg manifest.

In PowerShell, set `VCPKG_ROOT` to your vcpkg checkout, then run from the repository root:

```powershell
$env:VCPKG_ROOT = 'C:\src\vcpkg'
& "$env:VCPKG_ROOT\vcpkg.exe" install --triplet x64-windows --x-manifest-root=device-simulator
cmake -S device-simulator -B device-simulator/build -A x64 `
  -DCMAKE_TOOLCHAIN_FILE="$env:VCPKG_ROOT\scripts\buildsystems\vcpkg.cmake"
cmake --build device-simulator/build --config Release
```

Start the simulator in another terminal with `device-simulator\build\Release\nexus-device-simulator.exe`. It connects to `tcp://127.0.0.1:1883`; an optional first argument can override the broker URI.

Then:

1. Start Mosquitto using `infrastructure/mosquitto/mosquitto.conf`.
2. Install backend requirements with `python -m pip install -r backend/requirements.txt` and run `uvicorn app.main:app --reload --app-dir backend`.
3. Run `npm install` and `npm run dev` from `frontend`.

The broker, simulator, backend and frontend are separate local processes. Docker is optional. Vcpkg will download/build Paho MQTT C++ and its Paho C dependency from the declared manifest; Paho C++ requires CMake and a supported C++17 compiler on Windows. The simulator currently uses local unencrypted MQTT, suitable for this localhost development setup.

## MQTT protocol

Topics use `nexus/devices/{device_id}/{telemetry|state|status|command|event}`. See [docs/MQTT_PROTOCOL.md](docs/MQTT_PROTOCOL.md). Status is retained; devices should configure a Last Will status of offline.

The initial milestone establishes the architecture and message boundary. It models software behaviour and does not reproduce radio, electrical or hardware timing characteristics.
