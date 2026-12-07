
const mqtt = require("mqtt");
const crypto = require("crypto");
const mongoose = require("mongoose");

const SensorData = require("../models/SensorData");

let mqttClient = null;
let latestSensorData = null;
let latestDeviceState = null;

// ================= KET NOI MQTT =================
function connectMQTT() {
  const broker =
    process.env.MQTT_BROKER ||
    "mqtt://broker.emqx.io:1883";

  const sensorTopic =
    process.env.MQTT_TOPIC_SENSOR ||
    "khanh-iot/esp32/dht22/104087";

  const stateTopic =
    process.env.MQTT_TOPIC_STATE ||
    "khanh-iot/esp32/dht22/104087/state";

  const clientId =
    "SmartHomeBackend-" +
    crypto.randomBytes(6).toString("hex");

  mqttClient = mqtt.connect(broker, {
    clientId,
    reconnectPeriod: 5000,
    connectTimeout: 15000,
  });

  // ================= KET NOI THANH CONG =================
  mqttClient.on("connect", () => {
    console.log("MQTT Backend da ket noi!");

    mqttClient.subscribe(
      [sensorTopic, stateTopic],
      (err) => {
        if (err) {
          console.error("Loi subscribe:", err.message);
        } else {
          console.log("Sensor topic:", sensorTopic);
          console.log("State topic:", stateTopic);
        }
      }
    );
  });

  // ================= NHAN DU LIEU =================
  mqttClient.on("message", async (topic, message) => {
    try {
      const data = JSON.parse(message.toString());

      if (!data || typeof data !== "object") {
        return;
      }

      // ================= TRANG THAI THIET BI =================
      if (topic === stateTopic) {
        const state = parseDeviceState(data);

        if (!state) {
          console.log("Trang thai thiet bi khong hop le!");
          return;
        }

        latestDeviceState = state;

        console.log("============================");
        console.log("TRANG THAI THIET BI");
        console.log(latestDeviceState);
        console.log("============================");

        return;
      }

      // ================= DU LIEU CAM BIEN =================
      if (topic !== sensorTopic) return;

      if (
        !Number.isFinite(data.temperature) ||
        !Number.isFinite(data.humidity) ||
        data.humidity < 0 ||
        data.humidity > 100
      ) {
        console.log("Du lieu cam bien khong hop le!");
        return;
      }

      const state = parseDeviceState(data);

      if (!state) {
        console.log("Du lieu thiet bi khong hop le!");
        return;
      }

      latestDeviceState = state;

      latestSensorData = {
        temperature: data.temperature,
        humidity: data.humidity,

        ...state,

        source: data.source || "wokwi-esp32",
        timestamp: new Date().toISOString(),
      };

      console.log("============================");
      console.log("NHAN DU LIEU TU ESP32");
      console.log(latestSensorData);

      // ================= LUU MONGODB =================
      if (mongoose.connection.readyState === 1) {
        const saved = await SensorData.create(
          latestSensorData
        );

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

  // ================= XU LY LOI =================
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

// ================= CHUAN HOA TRANG THAI =================
function parseDeviceState(data) {
  const fields = [
    "livingLight",
    "bedroomLight",
    "fan",
    "door",
    "security",
    "autoMode",
    "motion",
    "alarm",
  ];

  for (const field of fields) {
    if (typeof data[field] !== "boolean") {
      return null;
    }
  }

  return {
    livingLight: data.livingLight,
    bedroomLight: data.bedroomLight,
    fan: data.fan,
    door: data.door,
    security: data.security,
    autoMode: data.autoMode,
    motion: data.motion,
    alarm: data.alarm,

    // Tuong thich Backend cu
    ledRed: data.livingLight,
    ledGreen: data.bedroomLight,
    mode: data.autoMode ? "AUTO" : "MANUAL",
  };
}

// ================= LAY DU LIEU MOI NHAT =================
function getLatestSensorData() {
  if (!latestSensorData) return null;

  return {
    ...latestSensorData,
    ...latestDeviceState,
  };
}

// ================= LAY TRANG THAI THIET BI =================
function getDeviceState() {
  return latestDeviceState;
}

// ================= KIEM TRA MQTT =================
function getMQTTStatus() {
  return mqttClient?.connected || false;
}

// ================= GUI LENH DIEU KHIEN =================
function sendCommand(command) {
  return new Promise((resolve, reject) => {
    if (!mqttClient || !mqttClient.connected) {
      return reject(
        new Error("MQTT chua ket noi")
      );
    }

    // Ho tro cac lenh cu
    const legacyCommands = {
      AUTO: { autoMode: true },
      MANUAL: { autoMode: false },
      RED_ON: { livingLight: true },
      RED_OFF: { livingLight: false },
      GREEN_ON: { bedroomLight: true },
      GREEN_OFF: { bedroomLight: false },
    };

    if (typeof command === "string") {
      command = legacyCommands[command];
    }

    if (
      !command ||
      typeof command !== "object" ||
      Array.isArray(command)
    ) {
      return reject(
        new Error("Lenh dieu khien khong hop le")
      );
    }

    const allowedFields = [
      "livingLight",
      "bedroomLight",
      "fan",
      "door",
      "security",
      "autoMode",
    ];

    const keys = Object.keys(command);

    if (
      keys.length === 0 ||
      keys.some(
        (key) =>
          !allowedFields.includes(key) ||
          typeof command[key] !== "boolean"
      )
    ) {
      return reject(
        new Error("Du lieu dieu khien khong hop le")
      );
    }

    const topic =
      process.env.MQTT_TOPIC_COMMAND ||
      "khanh-iot/esp32/dht22/104087/control";

    const payload = JSON.stringify(command);

    mqttClient.publish(
      topic,
      payload,
      {
        qos: 0,
        retain: false,
      },
      (error) => {
        if (error) {
          reject(error);
        } else {
          console.log("Da gui lenh:", payload);
          resolve();
        }
      }
    );
  });
}

// ================= EXPORT =================
module.exports = {
  connectMQTT,
  getLatestSensorData,
  getDeviceState,
  getMQTTStatus,
  sendCommand,
};
