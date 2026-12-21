# NEXUS IoT

NEXUS IoT is a software-only smart-home simulator. C++ virtual devices publish MQTT telemetry and subscribe to commands. Mosquitto routes messages, the Python API stores telemetry and streams live updates, and the React dashboard will show rooms, device state and controls.

## Architecture

`C++ devices → Mosquitto → FastAPI / SQLite → WebSocket → React`

Commands flow back through FastAPI and MQTT to the C++ device. Device-reported state is the source of truth shown by the UI.

## Local development

Prerequisites: Git, Visual Studio 2019 or newer with the C++ workload, CMake, vcpkg, Python 3.11+, Node.js, and Mosquitto. Paho MQTT C++ and its required Paho C library are declared in the simulator's vcpkg manifest.

### Install prerequisites on Windows

Open PowerShell. If Visual Studio with the **Desktop development with C++** workload is not installed, install Build Tools with that workload:

```powershell
winget install --exact --id Microsoft.VisualStudio.2022.BuildTools --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
winget install --exact --id Kitware.CMake
winget install --exact --id Python.Python.3.12
winget install --exact --id OpenJS.NodeJS.LTS
```

Install Git if needed. Install Mosquitto using the Windows installer from the [official download page](https://mosquitto.org/download/). The commands below use its default path, `C:\Program Files\mosquitto`.

Install vcpkg once in a shared development folder. These commands also make `VCPKG_ROOT` available in the current PowerShell window:

```powershell
git clone https://github.com/microsoft/vcpkg.git C:\dev\vcpkg
& C:\dev\vcpkg\bootstrap-vcpkg.bat
$env:VCPKG_ROOT = 'C:\dev\vcpkg'
```

Restart PowerShell after installing tools so PATH updates take effect. Verify with `git --version`, `cmake --version`, `python --version`, `node --version`, and `vcpkg --version`.

### Build and run

In PowerShell, set `VCPKG_ROOT` to your vcpkg checkout, then run from the repository root:

```powershell
$env:VCPKG_ROOT = 'C:\src\vcpkg'
& "$env:VCPKG_ROOT\vcpkg.exe" install --triplet x64-windows --x-manifest-root=device-simulator
cmake -S device-simulator -B device-simulator/build -A x64 `
  -DCMAKE_TOOLCHAIN_FILE="$env:VCPKG_ROOT\scripts\buildsystems\vcpkg.cmake"
cmake --build device-simulator/build --config Release
```

Start Mosquitto from the repository root in one terminal:

```powershell
& 'C:\Program Files\mosquitto\mosquitto.exe' -c infrastructure/mosquitto/mosquitto.conf -v
```

Start the simulator in another terminal with `device-simulator\build\Release\nexus-device-simulator.exe`. It connects to `tcp://127.0.0.1:1883`; an optional first argument can override the broker URI.

Start the Python backend in another terminal:

```powershell
py -3.12 -m venv backend/.venv
backend/.venv/Scripts/Activate.ps1
python -m pip install -r backend/requirements.txt
python -m uvicorn app.main:app --reload --app-dir backend
```

Start the frontend in a fourth terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open the Vite URL printed in the terminal, normally `http://localhost:5173`.

The broker, simulator, backend and frontend are separate local processes. Docker is optional. Vcpkg will download/build Paho MQTT C++ and its Paho C dependency from the declared manifest; Paho C++ requires CMake and a supported C++17 compiler on Windows. The simulator currently uses local unencrypted MQTT, suitable for this localhost development setup.

## MQTT protocol

Topics use `nexus/devices/{device_id}/{telemetry|state|status|command|event}`. See [docs/MQTT_PROTOCOL.md](docs/MQTT_PROTOCOL.md). Status is retained; devices should configure a Last Will status of offline.

The initial milestone establishes the architecture and message boundary. It models software behaviour and does not reproduce radio, electrical or hardware timing characteristics.
