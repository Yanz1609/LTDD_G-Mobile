
const express = require("express");
const { rateLimit } = require("express-rate-limit");

const {
  register,
  login,
  getProfile,
} = require("../controllers/authController");

const {
  protect,
} = require("../middleware/authMiddleware");

const router = express.Router();

// Giới hạn số lần đăng nhập
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: {
    success: false,
    message: "Too many login attempts. Try again in 15 minutes.",
  },
});

// Giới hạn số lần đăng ký
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many registration attempts. Try again later.",
  },
});

// Register
router.post("/register", registerLimiter, register);

// Login
router.post("/login", loginLimiter, login);

// Profile
router.get("/profile", protect, getProfile);

module.exports = router;
