# Architecture

The C++ process owns simulated device state and behaviour. It publishes telemetry, retained status and state over MQTT and handles commands on each device's command topic. Mosquitto is the broker boundary. FastAPI consumes MQTT, persists telemetry and events in SQLite, exposes REST endpoints and fans live updates out over WebSockets. React loads snapshots through REST and applies WebSocket updates.

The first vertical slice should prioritize one complete round trip: telemetry reaches the dashboard, then a dashboard command reaches a virtual actuator and its acknowledged state appears live.
