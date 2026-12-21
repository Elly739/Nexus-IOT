# MQTT protocol

Topics: `nexus/devices/{device_id}/telemetry`, `/state`, `/status`, `/command`, and `/event`.

Telemetry is published as JSON, for example:

```json
{"device_id":"temp_living_001","device_type":"temperature_sensor","room":"living_room","temperature_c":25.6,"humidity_pct":58.2,"battery_pct":91,"timestamp":"2026-12-21T09:00:00Z"}
```

Commands are JSON with a unique ID and action, for example `{"command_id":"cmd_001","action":"set_power","value":true}`. Devices publish an event acknowledgement with the command ID and publish their resulting state separately. Status uses retained messages; configure an MQTT Last Will payload with `status: offline`. Consumers should validate payload shape and ignore duplicate command IDs.
