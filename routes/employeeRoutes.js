
const express = require("express");
const router = express.Router();

// Employee controller functions
const {
  createEmployee,
  getEmployees,
  getEmployeeById,
  updateEmployee,
  deactivateEmployee,
} = require("../controllers/employeeController");

// Middleware imports (only once)
const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

// All employee routes require authentication
router.use(protect);

// Get all employees
router.get(
  "/",
  authorizeRoles("super_admin", "admin", "team_lead"),
  getEmployees
);

// Get employee by ID
router.get(
  "/:id",
  authorizeRoles("super_admin", "admin", "team_lead", "trainee"),
  getEmployeeById
);

// Create employee
router.post(
  "/",
  authorizeRoles("super_admin", "admin"),
  createEmployee
);

// Update employee
router.put(
  "/:id",
  authorizeRoles("super_admin", "admin"),
  updateEmployee
);

// Deactivate employee
router.patch(
  "/:id/deactivate",
  authorizeRoles("super_admin", "admin"),
  deactivateEmployee
);

module.exports = router;
