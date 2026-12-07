
require("dotenv").config();

// ================= JWT CONFIG =================
if (
  !process.env.JWT_SECRET ||
  process.env.JWT_SECRET.length < 64
) {
  console.error("Invalid JWT_SECRET");
  process.exit(1);
}

const express = require("express");
const cors = require("cors");
const http = require("http");
const mongoose = require("mongoose");

// ================= AUTH =================
const authRoutes = require("./routes/authRoutes");
const { protect } = require("./middleware/authMiddleware");

// ================= MONGODB =================
const connectDatabase = require("./config/database");
const SensorData = require("./models/SensorData");

// ================= MQTT =================
const {
  connectMQTT,
  getLatestSensorData,
  getDeviceState,
  getMQTTStatus,
  sendCommand,
} = require("./services/mqttService");

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(express.json());

// ================= AUTH API =================
app.use("/api/auth", authRoutes);

// ================= TRANG CHU =================
app.get("/", (req, res) => {
  res.json({
    success: true,
    message: "Smart Home Backend is running",
  });
});

// ================= HEALTH =================
app.get("/api/health", (req, res) => {
  res.json({
    status: "OK",
    mqttConnected: getMQTTStatus(),
    mongodbConnected:
      mongoose.connection.readyState === 1,
    timestamp: new Date().toISOString(),
  });
});

// ================= SMART HOME STATUS =================
app.get("/api/status", (req, res) => {
  const sensor = getLatestSensorData();
  const state = getDeviceState();

  const lastUpdate = sensor?.timestamp || null;

  const online =
    getMQTTStatus() &&
    lastUpdate !== null &&
    Date.now() - Date.parse(lastUpdate) < 20000;

  res.json({
    success: true,

    temperature: sensor?.temperature ?? null,
    humidity: sensor?.humidity ?? null,

    livingLight: state?.livingLight ?? null,
    bedroomLight: state?.bedroomLight ?? null,
    fan: state?.fan ?? null,
    door: state?.door ?? null,
    security: state?.security ?? null,
    autoMode: state?.autoMode ?? null,
    motion: state?.motion ?? null,
    alarm: state?.alarm ?? null,

    mode: state?.mode ?? null,

    online,
    mqttConnected: getMQTTStatus(),

    mongodbConnected:
      mongoose.connection.readyState === 1,

    lastUpdate,
  });
});

// ================= CAM BIEN MOI NHAT =================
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

// ================= TRANG THAI THIET BI =================
app.get("/api/devices/status", (req, res) => {
  const state = getDeviceState();

  if (!state) {
    return res.status(404).json({
      success: false,
      message: "Chua co trang thai thiet bi",
    });
  }

  res.json({
    success: true,
    data: state,
  });
});

// ================= LICH SU CAM BIEN =================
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

// ================= THONG KE =================
app.get("/api/sensors/stats", async (req, res) => {
  try {
    const result = await SensorData.aggregate([
      {
        $group: {
          _id: null,

          totalRecords: { $sum: 1 },

          avgTemperature: {
            $avg: "$temperature",
          },

          minTemperature: {
            $min: "$temperature",
          },

          maxTemperature: {
            $max: "$temperature",
          },

          avgHumidity: {
            $avg: "$humidity",
          },

          minHumidity: {
            $min: "$humidity",
          },

          maxHumidity: {
            $max: "$humidity",
          },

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
        minHumidity: null,
        maxHumidity: null,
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

// ================= DIEU KHIEN THIET BI =================
async function controlDevices(req, res) {
  let command = req.body?.command ?? req.body;

  // Ho tro lenh cu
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
    return res.status(400).json({
      success: false,
      message: "Lenh dieu khien khong hop le",
    });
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
    return res.status(400).json({
      success: false,
      message: "Du lieu dieu khien khong hop le",
      allowedFields,
    });
  }

  // Kiem tra ket noi MQTT
  if (!getMQTTStatus()) {
    return res.status(503).json({
      success: false,
      message: "MQTT chua ket noi",
    });
  }

  // Quat chi dieu khien thu cong trong MANUAL
  const state = getDeviceState();

  const effectiveAutoMode =
    command.autoMode ?? state?.autoMode;

  if (
    typeof command.fan === "boolean" &&
    effectiveAutoMode !== false
  ) {
    return res.status(409).json({
      success: false,
      message: "Can chuyen sang MANUAL de dieu khien quat",
    });
  }

  try {
    await sendCommand(command);

    res.json({
      success: true,
      message: "Da gui lenh MQTT",
      command,
      confirmed: false,
    });

  } catch (error) {
    console.error("Loi dieu khien:", error.message);

    res.status(503).json({
      success: false,
      message: error.message,
    });
  }
}

// ================= CONTROL API =================

// Tam thoi giu tuong thich Mobile cu.
// Se them protect sau khi Mobile ho tro JWT.
app.post("/api/control", controlDevices);

app.post("/api/devices/command", controlDevices);

// ================= API KHONG TON TAI =================
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "API khong ton tai",
  });
});

// ================= KHOI DONG SERVER =================
const PORT = process.env.PORT || 5001;

async function startServer() {
  try {
    await connectDatabase();

    connectMQTT();

    server.listen(PORT, "0.0.0.0", () => {
      console.log("==============================");
      console.log("SMART HOME BACKEND");
      console.log(`Server: http://localhost:${PORT}`);
      console.log("Authentication: Enabled");
      console.log("==============================");

      console.log("AUTH API:");
      console.log("POST /api/auth/register");
      console.log("POST /api/auth/login");
      console.log("GET  /api/auth/profile");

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
