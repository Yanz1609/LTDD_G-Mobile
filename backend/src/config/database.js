
const mongoose = require("mongoose");

async function connectDatabase() {
  try {
    const mongoURI = process.env.MONGODB_URI;

    if (!mongoURI) {
      throw new Error("Chua cau hinh MONGODB_URI");
    }

    await mongoose.connect(mongoURI, {
      serverSelectionTimeoutMS: 5000,
    });

    console.log("==============================");
    console.log("MongoDB da ket noi thanh cong!");
    console.log("Database:", mongoose.connection.name);
    console.log("==============================");

    return mongoose.connection;
  } catch (error) {
    console.error("Loi ket noi MongoDB:", error.message);
    throw error;
  }
}

// Xuat ham de server.js su dung
module.exports = connectDatabase;
