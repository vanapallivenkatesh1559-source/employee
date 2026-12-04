
const mongoose = require("mongoose");

const trainingTaskSchema = new mongoose.Schema(
  {
    // Employee training assignment
    training: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmployeeTraining",
      required: true,
    },

    // Task information
    title: {
      type: String,
      required: true,
      trim: true,
    },

    description: {
      type: String,
      required: true,
      trim: true,
    },

    // Employee responsible for completing the task
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    // User who assigned the task (Admin / Team Lead)
    assignedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    assignedDate: {
      type: Date,
      default: Date.now,
    },

    // Task deadline
    deadline: {
      type: Date,
      required: true,
    },

    // Task priority
    priority: {
      type: String,
      enum: ["Low", "Medium", "High", "Critical"],
      default: "Medium",
    },

    // Task category
    taskType: {
      type: String,
      enum: ["Daily", "Project"],
      default: "Daily",
    },

    // Expected task outcome
    expectedOutcome: {
      type: String,
      required: true,
      trim: true,
    },

    // Evaluation criteria
    evaluationCriteria: {
      type: String,
      required: true,
      trim: true,
    },

    // Task workflow status
    status: {
      type: String,
      enum: [
        "Assigned",
        "Accepted",
        "In Progress",
        "Submitted",
        "Under Review",
        "Revision Required",
        "Completed",
        "Rejected",
      ],
      default: "Assigned",
    },

    // Employee submission
    submittedWork: {
      type: String,
      default: "",
      trim: true,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    // Reviewer feedback
    feedback: {
      type: String,
      default: "",
      trim: true,
    },

    // Evaluation score
    score: {
      type: Number,
      default: null,
      min: 0,
      max: 100,
    },

    // User who reviewed the task (Admin / Team Lead)
    reviewedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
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

// ==================================================
// INDEXES
// ==================================================

trainingTaskSchema.index({ employee: 1, status: 1 });
trainingTaskSchema.index({ deadline: 1 });
trainingTaskSchema.index({ training: 1 });
trainingTaskSchema.index({ assignedBy: 1 });
trainingTaskSchema.index({ reviewedBy: 1 });

// ==================================================
// EXPORT MODEL
// ==================================================

module.exports =
  mongoose.models.TrainingTask ||
  mongoose.model("TrainingTask", trainingTaskSchema);
