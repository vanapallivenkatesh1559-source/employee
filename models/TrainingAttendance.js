
const mongoose = require("mongoose");

// ==========================================
// TRAINING ATTENDANCE SCHEMA
// ==========================================

const trainingAttendanceSchema = new mongoose.Schema(
  {
    // Employee reference
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    // Employee training assignment reference
    training: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmployeeTraining",
      required: true,
    },

    // Attendance date
    attendanceDate: {
      type: Date,
      required: true,
    },

    // Attendance status
    status: {
      type: String,
      enum: ["Present", "Absent", "Leave"],
      required: true,
    },

    // Additional remarks
    remarks: {
      type: String,
      default: "",
      trim: true,
    },

    // User who marked attendance
    markedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// PREVENT DUPLICATE ATTENDANCE
// ==========================================

trainingAttendanceSchema.index(
  {
    employee: 1,
    training: 1,
    attendanceDate: 1,
  },
  {
    unique: true,
    name: "unique_employee_training_attendance_date",
  }
);

// ==========================================
// EXPORT MODEL
// ==========================================

module.exports =
  mongoose.models.TrainingAttendance ||
  mongoose.model(
    "TrainingAttendance",
    trainingAttendanceSchema
  );
