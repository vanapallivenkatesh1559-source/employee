
const express = require("express");
const router = express.Router();

const {
  createEmployee,
  getEmployees,
  getEmployeeById,
  updateEmployee,
  deactivateEmployee,
} = require("../controllers/employeeController");

const { protect } = require("../middleware/authMiddleware");
const { authorizeRoles } = require("../middleware/roleMiddleware");

console.log("EMPLOYEE ROUTES LOADED");

// All employee routes require authentication
router.use(protect);

// GET all employees
// Used by Training, Reports and Evaluations dropdowns
router.get(
  "/",
  authorizeRoles("super_admin", "admin", "team_lead"),
  getEmployees
);

// GET employee by ID
router.get(
  "/:id",
  authorizeRoles("super_admin", "admin", "team_lead", "trainee"),
  getEmployeeById
);

// CREATE employee
router.post(
  "/",
  authorizeRoles("super_admin", "admin"),
  createEmployee
);

// UPDATE employee
router.put(
  "/:id",
  authorizeRoles("super_admin", "admin"),
  updateEmployee
);

// DEACTIVATE employee
router.patch(
  "/:id/deactivate",
  authorizeRoles("super_admin", "admin"),
  deactivateEmployee
);

module.exports = router;
