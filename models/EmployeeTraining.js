
const mongoose = require("mongoose");

const employeeTrainingSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: true,
    },

    trainingProgram: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TrainingProgram",
      required: true,
    },

    mentor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },

    teamLead: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      default: null,
    },

    startDate: {
      type: Date,
      required: true,
    },

    endDate: {
      type: Date,
      required: true,
      validate: {
        validator: function (value) {
          return !this.startDate || value >= this.startDate;
        },
        message: "End date must be after or equal to start date.",
      },
    },

    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },

    status: {
      type: String,
      enum: [
        "Assigned",
        "In Progress",
        "On Hold",
        "Completed",
        "Cancelled",
      ],
      default: "Assigned",
    },

    attendance: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
  },
  { timestamps: true }
);

employeeTrainingSchema.index(
  { employee: 1, trainingProgram: 1 },
  { unique: true }
);

module.exports =
  mongoose.models.EmployeeTraining ||
  mongoose.model("EmployeeTraining", employeeTrainingSchema);
