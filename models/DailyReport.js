
const mongoose = require("mongoose");

const dailyReportSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    training: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmployeeTraining",
      required: true,
    },

    reportDate: {
      type: Date,
      required: true,
      default: Date.now,
    },

    completedTasks: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "TrainingTask",
      },
    ],

    pendingTasks: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "TrainingTask",
      },
    ],

    description: {
      type: String,
      required: true,
      trim: true,
    },

    challenges: {
      type: String,
      default: "",
      trim: true,
    },

    workProgress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    status: {
      type: String,
      enum: ["Submitted", "Reviewed", "Revision Required"],
      default: "Submitted",
    },

    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },

    reviewFeedback: {
      type: String,
      default: "",
      trim: true,
    },

    reviewedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Allow multiple reports on different training assignments,
// but only one report per employee per training per calendar day.
dailyReportSchema.index(
  {
    employee: 1,
    training: 1,
    reportDate: 1,
  },
  {
    unique: true,
  }
);

module.exports =
  mongoose.models.DailyReport ||
  mongoose.model("DailyReport", dailyReportSchema);
