
const mongoose = require("mongoose");

const sensorDataSchema = new mongoose.Schema(
  {
    // ================= CAM BIEN =================
    temperature: {
      type: Number,
      required: true,
    },

    humidity: {
      type: Number,
      required: true,
    },

    motion: {
      type: Boolean,
      default: false,
    },

    // ================= DEN =================
    livingLight: {
      type: Boolean,
      default: false,
    },

    bedroomLight: {
      type: Boolean,
      default: false,
    },

    // ================= QUAT =================
    fan: {
      type: Boolean,
      default: false,
    },

    // ================= CUA =================
    door: {
      type: Boolean,
      default: false,
    },

    // ================= AN NINH =================
    security: {
      type: Boolean,
      default: false,
    },

    alarm: {
      type: Boolean,
      default: false,
    },

    // ================= CHE DO =================
    autoMode: {
      type: Boolean,
      default: true,
    },

    mode: {
      type: String,
      enum: ["AUTO", "MANUAL"],
      default: "AUTO",
    },

    // ================= TUONG THICH CODE CU =================
    ledRed: {
      type: Boolean,
      default: false,
    },

    ledGreen: {
      type: Boolean,
      default: false,
    },

    // ================= NGUON DU LIEU =================
    source: {
      type: String,
      default: "wokwi-esp32",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index truy van lich su
sensorDataSchema.index({ createdAt: -1 });

// Tao Model
const SensorData = mongoose.model(
  "SensorData",
  sensorDataSchema
);

module.exports = SensorData;
