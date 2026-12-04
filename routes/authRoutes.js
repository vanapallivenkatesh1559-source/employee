
const express = require("express");
const router = express.Router();

const {
  login,
  getProfile,
} = require("../controllers/authController");

const {
  protect,
} = require("../middleware/authMiddleware");

// Public login
router.post("/login", login);

// Protected user profile
router.get("/profile", protect, getProfile);

module.exports = router;
