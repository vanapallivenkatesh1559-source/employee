
const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    phone: {
      type: String,
      default: "",
      trim: true,
    },

    company: {
      name: {
        type: String,
        default: "HRMS Organization",
      },
      address: {
        type: String,
        default: "",
      },
    },

    notifications: {
      emailNotifications: {
        type: Boolean,
        default: true,
      },
      taskNotifications: {
        type: Boolean,
        default: true,
      },
      trainingNotifications: {
        type: Boolean,
        default: true,
      },
      attendanceNotifications: {
        type: Boolean,
        default: true,
      },
    },

    preferences: {
      language: {
        type: String,
        enum: ["English", "Hindi", "Telugu"],
        default: "English",
      },
      dateFormat: {
        type: String,
        enum: ["DD/MM/YYYY", "MM/DD/YYYY", "YYYY-MM-DD"],
        default: "DD/MM/YYYY",
      },
      theme: {
        type: String,
        enum: ["Light", "Dark"],
        default: "Light",
      },
    },
  },
  {
    timestamps: true,
  }
);

module.exports =
  mongoose.models.Settings ||
  mongoose.model("Settings", settingsSchema);
