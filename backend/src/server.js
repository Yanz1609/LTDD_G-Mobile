
require("dotenv").config();

const express = require("express");
const cors = require("cors");
const http = require("http");
const mongoose = require("mongoose");

// MongoDB
const connectDatabase = require("./config/database");
const SensorData = require("./models/SensorData");

// MQTT
const {
  connectMQTT,
  getLatestSensorData,
  getMQTTStatus,
  sendCommand,
} = require("./services/mqttService");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

// ==================================
// 1. API TRANG CHU
// ==================================
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Smart Home Backend is running",
  });
});

// ==================================
// 2. API HEALTH
// ==================================
app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    mqttConnected: getMQTTStatus(),
    mongodbConnected:
      mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  });
});

// ==================================
// 3. API DU LIEU CAM BIEN MOI NHAT
// ==================================
app.get("/api/sensors/latest", (req, res) => {
  const data = getLatestSensorData();

  if (!data) {
    return res.status(404).json({
      success: false,
      message: "Chua co du lieu tu ESP32",
    });
  }

  res.json({
    success: true,
    data,
  });
});

// ==================================
// 4. API LICH SU CAM BIEN
// ==================================
app.get("/api/sensors/history", async (req, res) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 20);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      page > 10000 ||
      limit < 1 ||
      limit > 100
    ) {
      return res.status(400).json({
        success: false,
        message: "page phai tu 1-10000, limit tu 1-100",
      });
    }

    const [data, total] = await Promise.all([
      SensorData.find()
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),

      SensorData.countDocuments(),
    ]);

    res.json({
      success: true,
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error("Loi lay lich su:", error.message);

    res.status(500).json({
      success: false,
      message: "Khong the lay lich su cam bien",
    });
  }
});

// ==================================
// 5. API THONG KE CAM BIEN
// ==================================
app.get("/api/sensors/stats", async (req, res) => {
  try {
    const result = await SensorData.aggregate([
      {
        $group: {
          _id: null,
          totalRecords: { $sum: 1 },
          avgTemperature: { $avg: "$temperature" },
          minTemperature: { $min: "$temperature" },
          maxTemperature: { $max: "$temperature" },
          avgHumidity: { $avg: "$humidity" },
          motionCount: {
            $sum: {
              $cond: ["$motion", 1, 0],
            },
          },
        },
      },
    ]);

    res.json({
      success: true,
      data: result[0] || {
        totalRecords: 0,
        avgTemperature: null,
        minTemperature: null,
        maxTemperature: null,
        avgHumidity: null,
        motionCount: 0,
      },
    });
  } catch (error) {
    console.error("Loi thong ke:", error.message);

    res.status(500).json({
      success: false,
      message: "Khong the thong ke cam bien",
    });
  }
});

// ==================================
// 6. API DIEU KHIEN LED
// ==================================
app.post("/api/devices/command", async (req, res) => {
  const { command } = req.body || {};

  const validCommands = [
    "AUTO",
    "MANUAL",
    "RED_ON",
    "RED_OFF",
    "GREEN_ON",
    "GREEN_OFF",
  ];

  if (!validCommands.includes(command)) {
    return res.status(400).json({
      success: false,
      message: "Lenh khong hop le",
      validCommands,
    });
  }

  try {
    await sendCommand(command);

    res.json({
      success: true,
      message: "Da gui lenh MQTT",
      command,
    });
  } catch (error) {
    res.status(503).json({
      success: false,
      message: error.message,
    });
  }
});

// ==================================
// 7. KHOI DONG BACKEND
// ==================================
const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    // Ket noi MongoDB truoc
    await connectDatabase();

    // Sau do ket noi MQTT
    connectMQTT();

    // Khoi dong REST API
    server.listen(PORT, () => {
      console.log("==============================");
      console.log("SMART HOME BACKEND");
      console.log(`Server: http://localhost:${PORT}`);
      console.log("==============================");
    });
  } catch (error) {
    console.error(
      "Khong the khoi dong Backend:",
      error.message
    );
    process.exit(1);
  }
}

startServer();
