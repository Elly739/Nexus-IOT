#include <mqtt/async_client.h>
#include <mqtt/will_options.h>
#include <algorithm>
#include <chrono>
#include <cstdlib>
#include <ctime>
#include <iostream>
#include <random>
#include <sstream>
#include <string>
#include <thread>
#include <vector>

struct Device {
    std::string id, type, room;
    double value;
    int battery = 100;
    bool power = false;
    int level = 0;
};

class DeviceCallback final : public mqtt::callback {
public:
    explicit DeviceCallback(mqtt::async_client& client) : client_(client) {}
    std::vector<Device>* devices = nullptr;
    void connection_lost(const std::string& cause) override { std::cerr << "MQTT connection lost: " << cause << '\n'; }
    void message_arrived(mqtt::const_message_ptr message) override {
        const auto topic = message->get_topic();
        for (auto& d : *devices) {
            if (topic != "nexus/devices/" + d.id + "/command") continue;
            const auto body = message->to_string();
            const auto command_pos = body.find("\"command_id\"");
            const auto action_pos = body.find("\"action\"");
            const auto value_pos = body.find("\"value\"");
            if (action_pos == std::string::npos || value_pos == std::string::npos) return;
            const bool on = body.find("true", value_pos) < body.find_first_of(",}", value_pos);
            if (body.find("set_power", action_pos) != std::string::npos) d.power = on;
            if (body.find("set_locked", action_pos) != std::string::npos) d.power = on;
            if (body.find("set_brightness", action_pos) != std::string::npos || body.find("set_speed", action_pos) != std::string::npos) {
                try { d.level = std::stoi(body.substr(value_pos + 8)); } catch (...) { return; }
            }
            std::string command_id = "\"unknown\"";
            if (command_pos != std::string::npos) {
                const auto colon = body.find(':', command_pos);
                const auto first_quote = body.find('"', colon + 1);
                const auto last_quote = body.find('"', first_quote + 1);
                if (first_quote != std::string::npos && last_quote != std::string::npos)
                    command_id = body.substr(first_quote, last_quote - first_quote + 1);
            }
            client_.publish("nexus/devices/" + d.id + "/event", "{\"type\":\"command_ack\",\"command_id\":" + command_id + "}", 1, false);
            client_.publish("nexus/devices/" + d.id + "/state", "{\"device_id\":\"" + d.id + "\",\"power\":" + (d.power ? "true" : "false") + ",\"level\":" + std::to_string(d.level) + "}", 1, true);
        }
    }
private:
    mqtt::async_client& client_;
};

int main(int argc, char** argv) {
    const std::string broker = argc > 1 ? argv[1] : "tcp://127.0.0.1:1883";
    std::vector<Device> devices{
        {"temp_living_001", "temperature_sensor", "living_room", 23.0},
        {"humidity_bedroom_001", "humidity_sensor", "bedroom", 48.0},
        {"motion_entrance_001", "motion_sensor", "entrance", 0.0},
        {"light_living_001", "smart_light", "living_room", 0.0},
        {"fan_bedroom_001", "smart_fan", "bedroom", 0.0},
        {"lock_entrance_001", "smart_lock", "entrance", 0.0}
    };
    mqtt::async_client client(broker, "nexus-simulator");
    DeviceCallback callback(client); callback.devices = &devices; client.set_callback(callback);
    mqtt::connect_options options; options.set_clean_session(false);
    options.set_automatic_reconnect(true);
    const std::string offline_payload = "{\"status\":\"offline\"}";
    mqtt::will_options will("nexus/simulator/status", offline_payload, 1, true);
    options.set_will(will);
    client.connect(options)->wait();
    client.publish("nexus/simulator/status", "{\"status\":\"online\"}", 1, true);
    client.subscribe("nexus/devices/+/command", 1)->wait();
    std::mt19937 rng(std::random_device{}());
    std::uniform_real_distribution<double> drift(-0.45, 0.45), humidity_drift(-1.5, 1.5), motion(0.0, 1.0);
    unsigned long sequence = 0;
    for (;;) {
        const auto now = std::time(nullptr); char stamp[32]{}; std::strftime(stamp, sizeof(stamp), "%Y-%m-%dT%H:%M:%SZ", std::gmtime(&now));
        for (auto& d : devices) {
            d.battery = std::max(0, d.battery - (sequence && sequence % 180 == 0 ? 1 : 0));
            std::ostringstream payload;
            payload << "{\"device_id\":\"" << d.id << "\",\"device_type\":\"" << d.type << "\",\"room\":\"" << d.room << "\",\"battery_pct\":" << d.battery << ",\"sequence\":" << sequence << ",\"timestamp\":\"" << stamp << "\"";
            if (d.type == "temperature_sensor") { d.value = std::clamp(d.value + drift(rng), 16.0, 38.0); payload << ",\"temperature_c\":" << d.value; }
            else if (d.type == "humidity_sensor") { d.value = std::clamp(d.value + humidity_drift(rng), 20.0, 85.0); payload << ",\"humidity_pct\":" << d.value; }
            else if (d.type == "motion_sensor") { d.value = motion(rng) > 0.72 ? 1 : 0; payload << ",\"motion\":" << (d.value ? "true" : "false"); }
            else payload << ",\"power\":" << (d.power ? "true" : "false") << ",\"level\":" << d.level;
            payload << '}';
            client.publish("nexus/devices/" + d.id + "/telemetry", payload.str(), 1, false);
            client.publish("nexus/devices/" + d.id + "/status", "{\"status\":\"online\",\"last_seen\":\"" + std::string(stamp) + "\"}", 1, true);
        }
        ++sequence;
        std::this_thread::sleep_for(std::chrono::seconds(2));
    }
}
