
const mongoose = require("mongoose");

const trainingEvaluationSchema = new mongoose.Schema(
  {
    // ==========================================
    // EMPLOYEE BEING EVALUATED
    // ==========================================
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Employee",
      required: [true, "Employee is required"],
    },

    // ==========================================
    // EMPLOYEE TRAINING ASSIGNMENT
    // ==========================================
    training: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "EmployeeTraining",
      required: [true, "Training assignment is required"],
    },

    // ==========================================
    // EVALUATOR
    // ==========================================
    evaluatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Evaluator is required"],
    },

    // ==========================================
    // TECHNICAL SCORE
    // ==========================================
    technicalScore: {
      type: Number,
      required: [true, "Technical score is required"],
      min: [0, "Score cannot be below 0"],
      max: [100, "Score cannot exceed 100"],
    },

    // ==========================================
    // COMMUNICATION SCORE
    // ==========================================
    communicationScore: {
      type: Number,
      required: [true, "Communication score is required"],
      min: [0, "Score cannot be below 0"],
      max: [100, "Score cannot exceed 100"],
    },

    // ==========================================
    // PERFORMANCE SCORE
    // ==========================================
    performanceScore: {
      type: Number,
      required: [true, "Performance score is required"],
      min: [0, "Score cannot be below 0"],
      max: [100, "Score cannot exceed 100"],
    },

    // ==========================================
    // OVERALL SCORE
    // ==========================================
    overallScore: {
      type: Number,
      required: true,
      min: 0,
      max: 100,
    },

    // ==========================================
    // EMPLOYEE STRENGTHS
    // ==========================================
    strengths: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================
    // AREAS FOR IMPROVEMENT
    // ==========================================
    weaknesses: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================
    // EVALUATOR FEEDBACK
    // ==========================================
    feedback: {
      type: String,
      trim: true,
      default: "",
    },

    // ==========================================
    // FINAL RECOMMENDATION
    // ==========================================
    recommendation: {
      type: String,
      enum: [
        "Pass",
        "Fail",
        "Needs Improvement",
        "Eligible for Next Level",
      ],
      default: "Needs Improvement",
    },

    // ==========================================
    // EVALUATION DATE
    // ==========================================
    evaluationDate: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// ==========================================
// DATABASE INDEXES
// ==========================================

// Retrieve employee evaluations efficiently.
trainingEvaluationSchema.index({
  employee: 1,
  evaluationDate: -1,
});

// Retrieve evaluations for a particular training.
trainingEvaluationSchema.index({
  employee: 1,
  training: 1,
});

// ==========================================
// EXPORT MODEL
// ==========================================
module.exports =
  mongoose.models.TrainingEvaluation ||
  mongoose.model("TrainingEvaluation", trainingEvaluationSchema);
