
const express = require("express");
const router = express.Router();

const { protect } = require("../middleware/authMiddleware");

const {
  getSettingsProfile,
  updateSettingsProfile,
  getCompanySettings,
  updateCompanySettings,
  getNotifications,
  updateNotifications,
  getPreferences,
  updatePreferences,
  getRoles,
  changePassword,
} = require("../controllers/settingsController");

// All Settings routes require authentication.
router.use(protect);

// PROFILE
router.get("/profile", getSettingsProfile);
router.put("/profile", updateSettingsProfile);

// COMPANY
router.get("/company", getCompanySettings);
router.put("/company", updateCompanySettings);

// NOTIFICATIONS
router.get("/notifications", getNotifications);
router.put("/notifications", updateNotifications);

// PREFERENCES
router.get("/preferences", getPreferences);
router.put("/preferences", updatePreferences);

// ROLES
router.get("/roles", getRoles);

// SECURITY
router.put("/change-password", changePassword);

module.exports = router;
