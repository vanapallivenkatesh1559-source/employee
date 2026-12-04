
const mongoose = require("mongoose");

const employeeSchema = new mongoose.Schema(
  {
    // Employee ID
    employeeCode: {
      type: String,
      required: [true, "Employee code is required"],
      unique: true,
      trim: true,
      uppercase: true,
    },

    // Link employee with login User account
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "User reference is required"],
      unique: true,
    },

    // Contact information
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },

    // Job information
    department: {
      type: String,
      required: [true, "Department is required"],
      trim: true,
    },

    designation: {
      type: String,
      required: [true, "Designation is required"],
      trim: true,
    },

    joiningDate: {
      type: Date,
      required: [true, "Joining date is required"],
    },

    // Employee's team lead
    teamLead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },

    // Employment status
    employmentStatus: {
      type: String,
      enum: ["active", "inactive", "on_leave"],
      default: "active",
    },
  },
  {
    timestamps: true,
  }
);

// Indexes
employeeSchema.index({ employeeCode: 1 }, { unique: true });
employeeSchema.index({ user: 1 }, { unique: true });
employeeSchema.index({ teamLead: 1 });
employeeSchema.index({ employmentStatus: 1 });

// Prevent model recompilation errors
module.exports =
  mongoose.models.Employee ||
  mongoose.model("Employee", employeeSchema);
