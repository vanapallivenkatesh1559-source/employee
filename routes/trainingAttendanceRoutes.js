
const express = require("express");
const router = express.Router();

// ==========================================
// MIDDLEWARE
// ==========================================

const { protect } = require("../middleware/authMiddleware");

// ==========================================
// ATTENDANCE CONTROLLER
// ==========================================

const {
  markAttendance,
  getEmployeeAttendance,
  getTrainingAttendance,
  getAttendanceSummary,
  getLeaveRequests,
  getMyLeaveRequests,
  updateMyLeaveReason,
  createLeaveRequest,
  reviewLeaveRequest,
} = require("../controllers/TrainingAttendanceController");

console.log("TRAINING ATTENDANCE ROUTES FILE LOADED");

// ==========================================
// AUTHENTICATION
// All attendance routes require login
// ==========================================

router.use(protect);

// GET /api/trainings/attendance/requests
router.get("/requests", getLeaveRequests);

// GET /api/trainings/attendance/requests/mine
router.get("/requests/mine", getMyLeaveRequests);

// PATCH /api/trainings/attendance/requests/:requestId/reason
router.patch(
  "/requests/:requestId/reason",
  updateMyLeaveReason
);

// POST /api/trainings/attendance/requests
router.post("/requests", createLeaveRequest);

// PATCH /api/trainings/attendance/requests/:requestId/status
router.patch(
  "/requests/:requestId/status",
  reviewLeaveRequest
);

// ==========================================
// 1. MARK ATTENDANCE
// ==========================================

// POST /api/trainings/attendance/mark
router.post(
  "/mark",
  markAttendance
);

// ==========================================
// 2. GET EMPLOYEE ATTENDANCE
// ==========================================

// GET /api/trainings/attendance/employee/:employeeId
router.get(
  "/employee/:employeeId",
  getEmployeeAttendance
);

// ==========================================
// 3. GET TRAINING ATTENDANCE
// ==========================================

// GET /api/trainings/attendance/training/:trainingId
router.get(
  "/training/:trainingId",
  getTrainingAttendance
);

// ==========================================
// 4. GET ATTENDANCE SUMMARY
// ==========================================

// GET /api/trainings/attendance/summary/:trainingId
router.get(
  "/summary/:trainingId",
  getAttendanceSummary
);

// ==========================================
// ROUTES REGISTERED
// ==========================================

console.log("ALL TRAINING ATTENDANCE ROUTES REGISTERED");

module.exports = router;
