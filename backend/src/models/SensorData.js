
const mongoose = require("mongoose");

// Dinh nghia cau truc du lieu cam bien
const sensorDataSchema = new mongoose.Schema(
  {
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
      required: true,
    },

    ledRed: {
      type: Boolean,
      default: false,
    },

    ledGreen: {
      type: Boolean,
      default: false,
    },

    mode: {
      type: String,
      enum: ["AUTO", "MANUAL"],
      default: "AUTO",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Tao index de truy van lich su
sensorDataSchema.index({ createdAt: -1 });

// Tao Mongoose Model
const SensorData = mongoose.model(
  "SensorData",
  sensorDataSchema
);

// Export Model
module.exports = SensorData;
