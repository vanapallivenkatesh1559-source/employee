
const User = require("../models/User");
const Settings = require("../models/Settings");

// ==========================================
// GET SETTINGS DOCUMENT
// ==========================================

const getUserSettings = async (userId) => {
  let settings = await Settings.findOne({ user: userId });

  if (!settings) {
    settings = await Settings.create({ user: userId });
  }

  return settings;
};

// ==========================================
// GET PROFILE
// GET /api/settings/profile
// ==========================================

exports.getSettingsProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).select(
      "name email role"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const settings = await getUserSettings(user._id);

    return res.status(200).json({
      success: true,
      profile: {
        name: user.name,
        email: user.email,
        role: user.role,
        phone: settings.phone,
      },
    });
  } catch (error) {
    console.error("Get Settings Profile:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch profile",
    });
  }
};

// ==========================================
// UPDATE PROFILE
// PUT /api/settings/profile
// ==========================================

exports.updateSettingsProfile = async (req, res) => {
  try {
    const { name, email, phone } = req.body;

    if (
      name !== undefined &&
      (typeof name !== "string" || !name.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid name is required",
      });
    }

    if (
      email !== undefined &&
      (typeof email !== "string" ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid email is required",
      });
    }

    if (
      phone !== undefined &&
      typeof phone !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid phone number",
      });
    }

    const user = await User.findById(req.user._id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    if (name !== undefined) {
      user.name = name.trim();
    }

    if (email !== undefined) {
      user.email = email.trim().toLowerCase();
    }

    await user.save();

    const settings = await getUserSettings(user._id);

    if (phone !== undefined) {
      settings.phone = phone.trim();
      await settings.save();
    }

    return res.status(200).json({
      success: true,
      message: "Profile updated successfully",
      profile: {
        name: user.name,
        email: user.email,
        role: user.role,
        phone: settings.phone,
      },
    });
  } catch (error) {
    console.error("Update Settings Profile:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Unable to update profile",
    });
  }
};

// ==========================================
// GET COMPANY
// GET /api/settings/company
// ==========================================

exports.getCompanySettings = async (req, res) => {
  try {
    const settings = await getUserSettings(req.user._id);

    return res.status(200).json({
      success: true,
      company: settings.company,
    });
  } catch (error) {
    console.error("Get Company Settings:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch company details",
    });
  }
};

// ==========================================
// UPDATE COMPANY
// PUT /api/settings/company
// ==========================================

exports.updateCompanySettings = async (req, res) => {
  try {
    const { name, address } = req.body;

    if (
      name !== undefined &&
      (typeof name !== "string" || !name.trim())
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid company name is required",
      });
    }

    if (
      address !== undefined &&
      typeof address !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid company address",
      });
    }

    const settings = await getUserSettings(req.user._id);

    if (name !== undefined) {
      settings.company.name = name.trim();
    }

    if (address !== undefined) {
      settings.company.address = address.trim();
    }

    await settings.save();

    return res.status(200).json({
      success: true,
      message: "Company details updated successfully",
      company: settings.company,
    });
  } catch (error) {
    console.error("Update Company Settings:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update company details",
    });
  }
};

// ==========================================
// GET NOTIFICATIONS
// GET /api/settings/notifications
// ==========================================

exports.getNotifications = async (req, res) => {
  try {
    const settings = await getUserSettings(req.user._id);

    return res.status(200).json({
      success: true,
      notifications: settings.notifications,
    });
  } catch (error) {
    console.error("Get Notifications:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch notifications",
    });
  }
};

// ==========================================
// UPDATE NOTIFICATIONS
// PUT /api/settings/notifications
// ==========================================

exports.updateNotifications = async (req, res) => {
  try {
    const allowedFields = [
      "emailNotifications",
      "taskNotifications",
      "trainingNotifications",
      "attendanceNotifications",
    ];

    const updates = req.body;

    if (
      !updates ||
      typeof updates !== "object" ||
      Array.isArray(updates) ||
      Object.keys(updates).length === 0
    ) {
      return res.status(400).json({
        success: false,
        message: "Notification settings are required",
      });
    }

    for (const key of Object.keys(updates)) {
      if (
        !allowedFields.includes(key) ||
        typeof updates[key] !== "boolean"
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid notification setting: ${key}`,
        });
      }
    }

    const settings = await getUserSettings(req.user._id);

    Object.assign(settings.notifications, updates);

    await settings.save();

    return res.status(200).json({
      success: true,
      message: "Notifications updated successfully",
      notifications: settings.notifications,
    });
  } catch (error) {
    console.error("Update Notifications:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update notifications",
    });
  }
};

// ==========================================
// GET PREFERENCES
// GET /api/settings/preferences
// ==========================================

exports.getPreferences = async (req, res) => {
  try {
    const settings = await getUserSettings(req.user._id);

    return res.status(200).json({
      success: true,
      preferences: settings.preferences,
    });
  } catch (error) {
    console.error("Get Preferences:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch preferences",
    });
  }
};

// ==========================================
// UPDATE PREFERENCES
// PUT /api/settings/preferences
// ==========================================

exports.updatePreferences = async (req, res) => {
  try {
    const { language, dateFormat, theme } = req.body;

    const allowed = {
      language: ["English", "Hindi", "Telugu"],
      dateFormat: [
        "DD/MM/YYYY",
        "MM/DD/YYYY",
        "YYYY-MM-DD",
      ],
      theme: ["Light", "Dark"],
    };

    for (const [key, value] of Object.entries(req.body)) {
      if (
        !allowed[key] ||
        typeof value !== "string" ||
        !allowed[key].includes(value)
      ) {
        return res.status(400).json({
          success: false,
          message: `Invalid preference: ${key}`,
        });
      }
    }

    if (Object.keys(req.body).length === 0) {
      return res.status(400).json({
        success: false,
        message: "Preferences are required",
      });
    }

    const settings = await getUserSettings(req.user._id);

    if (language !== undefined) {
      settings.preferences.language = language;
    }

    if (dateFormat !== undefined) {
      settings.preferences.dateFormat = dateFormat;
    }

    if (theme !== undefined) {
      settings.preferences.theme = theme;
    }

    await settings.save();

    return res.status(200).json({
      success: true,
      message: "Preferences updated successfully",
      preferences: settings.preferences,
    });
  } catch (error) {
    console.error("Update Preferences:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to update preferences",
    });
  }
};

// ==========================================
// GET ROLES
// GET /api/settings/roles
// ==========================================

exports.getRoles = async (req, res) => {
  try {
    const roles = [
      {
        role: "super_admin",
        label: "Super Admin",
        description: "Full access to HRMS modules",
      },
      {
        role: "admin",
        label: "Admin",
        description: "Administrative access",
      },
      {
        role: "team_lead",
        label: "Team Lead",
        description: "Manage assigned employees and tasks",
      },
      {
        role: "trainee",
        label: "Trainee",
        description: "Access assigned training and tasks",
      },
    ];

    return res.status(200).json({
      success: true,
      roles,
    });
  } catch (error) {
    console.error("Get Roles:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch roles",
    });
  }
};

// ==========================================
// CHANGE PASSWORD
// PUT /api/settings/change-password
// ==========================================

exports.changePassword = async (req, res) => {
  try {
    const {
      currentPassword,
      newPassword,
      confirmPassword,
    } = req.body;

    if (
      !currentPassword ||
      !newPassword ||
      !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "All password fields are required",
      });
    }

    if (typeof newPassword !== "string" || newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "New passwords do not match",
      });
    }

    if (currentPassword === newPassword) {
      return res.status(400).json({
        success: false,
        message: "New password must differ from current password",
      });
    }

    const user = await User.findById(req.user._id).select(
      "+password"
    );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    const isValid = await user.comparePassword(currentPassword);

    if (!isValid) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect",
      });
    }

    // User model pre-save middleware hashes this password.
    user.password = newPassword;
    await user.save();

    return res.status(200).json({
      success: true,
      message: "Password changed successfully",
    });
  } catch (error) {
    console.error("Change Password:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to change password",
    });
  }
};
