
const mqtt = require("mqtt");
const crypto = require("crypto");
const mongoose = require("mongoose");

const SensorData = require("../models/SensorData");

let mqttClient = null;
let latestSensorData = null;

// =====================================
// 1. KET NOI MQTT
// =====================================
function connectMQTT() {
  const broker =
    process.env.MQTT_BROKER ||
    "mqtt://broker.hivemq.com:1883";

  const sensorTopic =
    process.env.MQTT_TOPIC_SENSOR ||
    "smarthome/demo205/sensors";

  const clientId =
    "SmartHomeBackend-" +
    crypto.randomBytes(6).toString("hex");

  mqttClient = mqtt.connect(broker, {
    clientId,
    reconnectPeriod: 5000,
    connectTimeout: 15000,
  });

  // =====================================
  // 2. KET NOI THANH CONG
  // =====================================
  mqttClient.on("connect", () => {
    console.log("MQTT Backend da ket noi!");

    mqttClient.subscribe(sensorTopic, (err) => {
      if (err) {
        console.error("Loi subscribe:", err.message);
      } else {
        console.log("Dang nghe topic:", sensorTopic);
      }
    });
  });

  // =====================================
  // 3. NHAN DU LIEU TU ESP32
  // =====================================
  mqttClient.on("message", async (topic, message) => {
    if (topic !== sensorTopic) return;

    try {
      const data = JSON.parse(message.toString());

      // Kiem tra du lieu
      if (
        typeof data.temperature !== "number" ||
        !Number.isFinite(data.temperature) ||
        typeof data.humidity !== "number" ||
        !Number.isFinite(data.humidity) ||
        data.humidity < 0 ||
        data.humidity > 100 ||
        typeof data.motion !== "boolean" ||
        typeof data.ledRed !== "boolean" ||
        typeof data.ledGreen !== "boolean" ||
        !["AUTO", "MANUAL"].includes(data.mode)
      ) {
        console.log("Du lieu cam bien khong hop le!");
        return;
      }

      // Cap nhat du lieu moi nhat
      latestSensorData = {
        temperature: data.temperature,
        humidity: data.humidity,
        motion: data.motion,
        ledRed: data.ledRed,
        ledGreen: data.ledGreen,
        mode: data.mode,
        timestamp: new Date().toISOString(),
      };

      console.log("============================");
      console.log("NHAN DU LIEU TU ESP32");
      console.log(latestSensorData);

      // =====================================
      // 4. LUU DU LIEU VAO MONGODB
      // =====================================
      if (mongoose.connection.readyState === 1) {
        const saved = await SensorData.create({
          temperature: data.temperature,
          humidity: data.humidity,
          motion: data.motion,
          ledRed: data.ledRed,
          ledGreen: data.ledGreen,
          mode: data.mode,
        });

        console.log(
          "Da luu MongoDB:",
          saved._id.toString()
        );
      } else {
        console.log("MongoDB chua ket noi!");
      }

      console.log("============================");

    } catch (error) {
      console.error(
        "Loi xu ly MQTT/MongoDB:",
        error.message
      );
    }
  });

  // =====================================
  // 5. XU LY LOI MQTT
  // =====================================
  mqttClient.on("error", (error) => {
    console.error("MQTT Error:", error.message);
  });

  mqttClient.on("offline", () => {
    console.log("MQTT dang offline...");
  });

  mqttClient.on("reconnect", () => {
    console.log("Dang ket noi lai MQTT...");
  });
}

// =====================================
// 6. LAY DU LIEU MOI NHAT
// =====================================
function getLatestSensorData() {
  return latestSensorData;
}

// =====================================
// 7. KIEM TRA TRANG THAI MQTT
// =====================================
function getMQTTStatus() {
  return mqttClient?.connected || false;
}

// =====================================
// 8. GUI LENH DIEU KHIEN LED
// =====================================
function sendCommand(command) {
  return new Promise((resolve, reject) => {
    if (!mqttClient || !mqttClient.connected) {
      return reject(
        new Error("MQTT chua ket noi")
      );
    }

    const topic =
      process.env.MQTT_TOPIC_COMMAND ||
      "smarthome/demo205/command";

    mqttClient.publish(
      topic,
      command,
      { qos: 0, retain: false },
      (error) => {
        if (error) {
          reject(error);
        } else {
          console.log("Da gui lenh:", command);
          resolve();
        }
      }
    );
  });
}

// =====================================
// 9. EXPORT
// =====================================
module.exports = {
  connectMQTT,
  getLatestSensorData,
  getMQTTStatus,
  sendCommand,
};
