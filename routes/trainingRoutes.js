
const express = require("express");
const router = express.Router();

// ==========================================
// MIDDLEWARE IMPORTS
// ==========================================

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

// ==========================================
// TRAINING CONTROLLER IMPORTS
// ==========================================

const {
  createTraining,
  getTrainings,
  updateTraining,
  deleteTraining,

  assignTraining,
  getEmployeeTraining,

  assignTask,
  getEmployeeTasks,
  updateTaskStatus,
  reviewTask,

  submitDailyReport,
  getDailyReports,
  reviewDailyReport,

  evaluateEmployee,
  getEmployeeEvaluations,
} = require("../controllers/trainingController");

// ==========================================
// ROUTER INITIALIZATION
// ==========================================

console.log("TRAINING ROUTES FILE LOADED");

// All routes require authentication
router.use(protect);

// ==========================================
// 1. TRAINING PROGRAM ROUTES
// Base URL: /api/trainings
// ==========================================

// Create training program
// POST /api/trainings
router.post(
  "/",
  authorizeRoles("super_admin", "admin"),
  createTraining
);

// Get all training programs
// GET /api/trainings
router.get("/", getTrainings);

// Update training program
// PUT /api/trainings/:id
router.put(
  "/:id",
  authorizeRoles("super_admin", "admin"),
  updateTraining
);

// Delete training program
// DELETE /api/trainings/:id
router.delete(
  "/:id",
  authorizeRoles("super_admin", "admin"),
  deleteTraining
);

// ==========================================
// 2. EMPLOYEE TRAINING ASSIGNMENT ROUTES
// ==========================================

// Assign training to employee
// POST /api/trainings/assign
router.post(
  "/assign",
  authorizeRoles("super_admin", "admin", "team_lead"),
  assignTraining
);

// Trainee gets their own training
// GET /api/trainings/my
router.get(
  "/my",
  authorizeRoles("trainee"),
  getEmployeeTraining
);

// Get training for a specific employee
// GET /api/trainings/employee/:employeeId
router.get(
  "/employee/:employeeId",
  getEmployeeTraining
);

// ==========================================
// 3. TRAINING TASK ROUTES
// ==========================================

// Assign task to employee
// POST /api/trainings/tasks
router.post(
  "/tasks",
  authorizeRoles("super_admin", "admin", "team_lead"),
  assignTask
);

// Trainee gets their own tasks
// GET /api/trainings/tasks/my
router.get(
  "/tasks/my",
  authorizeRoles("trainee"),
  getEmployeeTasks
);

// Get tasks for a specific employee
// GET /api/trainings/tasks/employee/:employeeId
router.get(
  "/tasks/employee/:employeeId",
  getEmployeeTasks
);

// Update task status
// PATCH /api/trainings/tasks/:taskId/status
router.patch(
  "/tasks/:taskId/status",
  authorizeRoles("trainee"),
  updateTaskStatus
);

// Review employee task
// PATCH /api/trainings/tasks/:taskId/review
router.patch(
  "/tasks/:taskId/review",
  authorizeRoles("super_admin", "admin", "team_lead"),
  reviewTask
);

// ==========================================
// 4. DAILY REPORT ROUTES
// ==========================================

// Submit daily report
// POST /api/trainings/reports
router.post(
  "/reports",
  authorizeRoles("trainee"),
  submitDailyReport
);

// Trainee gets their own reports
// GET /api/trainings/reports/my
router.get(
  "/reports/my",
  authorizeRoles("trainee"),
  getDailyReports
);

// Get reports for a specific employee
// GET /api/trainings/reports/employee/:employeeId
router.get(
  "/reports/employee/:employeeId",
  getDailyReports
);

// Review daily report
// PATCH /api/trainings/reports/:reportId/review
router.patch(
  "/reports/:reportId/review",
  authorizeRoles("super_admin", "admin", "team_lead"),
  reviewDailyReport
);

// ==========================================
// 5. TRAINING EVALUATION ROUTES
// ==========================================

// Create employee training evaluation
// POST /api/trainings/evaluations
router.post(
  "/evaluations",
  authorizeRoles("super_admin", "admin", "team_lead"),
  evaluateEmployee
);

// Trainee gets their own evaluations
// GET /api/trainings/evaluations/my
router.get(
  "/evaluations/my",
  authorizeRoles("trainee"),
  getEmployeeEvaluations
);

// Get evaluations for a specific employee
// GET /api/trainings/evaluations/employee/:employeeId
router.get(
  "/evaluations/employee/:employeeId",
  getEmployeeEvaluations
);

// ==========================================
// ROUTE REGISTRATION COMPLETE
// ==========================================

console.log("ALL TRAINING ROUTES REGISTERED SUCCESSFULLY");

module.exports = router;
