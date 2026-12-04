
require("dotenv").config({
  path: require("path").join(__dirname, ".env"),
});

console.log("================================");
console.log("STEP 1: Starting HRMS backend...");
console.log("================================");

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");

// ==========================================
// DATABASE
// ==========================================

const connectDB = require("./config/db");

// ==========================================
// IMPORT ROUTES
// ==========================================

const authRoutes = require("./routes/authRoutes");
const employeeRoutes = require("./routes/employeeRoutes");
const dashboardRoutes = require("./routes/dashboardRoutes");
const trainingRoutes = require("./routes/trainingRoutes");
const trainingAttendanceRoutes = require("./routes/trainingAttendanceRoutes");

// SETTINGS ROUTES
const settingsRoutes = require("./routes/settingsRoutes");

console.log("STEP 2: All routes imported successfully");

// ==========================================
// INITIALIZE EXPRESS
// ==========================================

const app = express();

// ==========================================
// SECURITY MIDDLEWARE
// ==========================================

app.use(helmet());

// ==========================================
// CORS CONFIGURATION
// ==========================================

const allowedOrigins = [
  process.env.FRONTEND_URL,
  "http://localhost:5173",
  "https://employeeproject1.netlify.app",
].filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: [
      "GET",
      "POST",
      "PUT",
      "PATCH",
      "DELETE",
      "OPTIONS",
    ],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
    ],
  })
);

// ==========================================
// BODY PARSING
// ==========================================

app.use(express.json({ limit: "10mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "10mb",
  })
);

// ==========================================
// REQUEST DEBUGGING
// ==========================================

app.use((req, res, next) => {
  console.log("\n--------------------------------");
  console.log("REQUEST METHOD:", req.method);
  console.log("REQUEST URL:", req.originalUrl);
  console.log("CONTENT TYPE:", req.headers["content-type"]);

  if (["POST", "PUT", "PATCH"].includes(req.method)) {
    console.log("REQUEST BODY:", req.body);
  }

  console.log("--------------------------------\n");

  next();
});

// ==========================================
// HEALTH CHECK
// ==========================================

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "HRMS Backend API is running successfully",
    status: "OK",
  });
});

// ==========================================
// API ROUTES
// ==========================================

// AUTHENTICATION
app.use("/api/auth", authRoutes);

// EMPLOYEES
app.use("/api/employees", employeeRoutes);

// DASHBOARD
app.use("/api/dashboard", dashboardRoutes);

// TRAINING PROGRAMS, ASSIGNMENTS, TASKS,
// DAILY REPORTS AND EVALUATIONS
app.use("/api/trainings", trainingRoutes);

// TRAINING ATTENDANCE
app.use(
  "/api/trainings/attendance",
  trainingAttendanceRoutes
);

// SETTINGS
app.use("/api/settings", settingsRoutes);

// ==========================================
// API MOUNT CONFIRMATION
// ==========================================

console.log("AUTH API MOUNTED: /api/auth");
console.log("EMPLOYEE API MOUNTED: /api/employees");
console.log("DASHBOARD API MOUNTED: /api/dashboard");
console.log("TRAINING API MOUNTED: /api/trainings");

console.log(
  "ATTENDANCE API MOUNTED: /api/trainings/attendance"
);

console.log("SETTINGS API MOUNTED: /api/settings");

// ==========================================
// 404 ROUTE HANDLER
// ==========================================

app.use((req, res) => {
  console.log(
    "404 ROUTE NOT FOUND:",
    req.method,
    req.originalUrl
  );

  res.status(404).json({
    success: false,
    message: "API route not found",
    method: req.method,
    url: req.originalUrl,
  });
});

// ==========================================
// GLOBAL ERROR HANDLER
// ==========================================

app.use((err, req, res, next) => {
  console.error("\n================================");
  console.error("GLOBAL SERVER ERROR");
  console.error("MESSAGE:", err.message);
  console.error("STACK:", err.stack);
  console.error("================================\n");

  if (res.headersSent) {
    return next(err);
  }

  res.status(err.status || 500).json({
    success: false,
    message:
      err.message || "Internal server error",
  });
});

// ==========================================
// SERVER PORT
// ==========================================

const PORT = process.env.PORT || 5000;

// ==========================================
// START SERVER
// ==========================================

const startServer = async () => {
  try {
    console.log("STEP 3: Connecting to MongoDB Atlas...");

    await connectDB();

    const server = app.listen(PORT, () => {
      console.log("\n================================");
      console.log("HRMS BACKEND STARTED SUCCESSFULLY");
      console.log("================================");

      console.log("MongoDB: Connected Successfully");
      console.log(`Server Port: ${PORT}`);
      console.log(`Server URL: http://localhost:${PORT}`);

      console.log("--------------------------------");
      console.log("AVAILABLE API ROUTES");
      console.log("--------------------------------");

      console.log("Auth API: /api/auth");
      console.log("Employee API: /api/employees");
      console.log("Dashboard API: /api/dashboard");

      console.log("\nTRAINING APIs:");
      console.log("Training Programs: /api/trainings");
      console.log(
        "Training Assignments: /api/trainings/assign"
      );
      console.log(
        "Employee Training: /api/trainings/employee/:employeeId"
      );

      console.log("\nTASK APIs:");
      console.log(
        "Assign Task: POST /api/trainings/tasks"
      );
      console.log(
        "Employee Tasks: GET /api/trainings/tasks/employee/:employeeId"
      );
      console.log(
        "Update Task: PATCH /api/trainings/tasks/:taskId/status"
      );
      console.log(
        "Review Task: PATCH /api/trainings/tasks/:taskId/review"
      );

      console.log("\nDAILY REPORT APIs:");
      console.log(
        "Submit Report: POST /api/trainings/reports"
      );
      console.log(
        "Get Reports: GET /api/trainings/reports/employee/:employeeId"
      );
      console.log(
        "Review Report: PATCH /api/trainings/reports/:reportId/review"
      );

      console.log("\nTRAINING EVALUATION APIs:");
      console.log(
        "Create Evaluation: POST /api/trainings/evaluations"
      );
      console.log(
        "Get Evaluations: GET /api/trainings/evaluations/employee/:employeeId"
      );

      console.log("\nATTENDANCE API:");
      console.log(
        "Attendance Base URL: /api/trainings/attendance"
      );

      // ======================================
      // SETTINGS APIs
      // ======================================

      console.log("\nSETTINGS APIs:");
      console.log(
        "Get Profile: GET /api/settings/profile"
      );
      console.log(
        "Update Profile: PUT /api/settings/profile"
      );
      console.log(
        "Get Company: GET /api/settings/company"
      );
      console.log(
        "Update Company: PUT /api/settings/company"
      );
      console.log(
        "Get Notifications: GET /api/settings/notifications"
      );
      console.log(
        "Update Notifications: PUT /api/settings/notifications"
      );
      console.log(
        "Get Preferences: GET /api/settings/preferences"
      );
      console.log(
        "Update Preferences: PUT /api/settings/preferences"
      );
      console.log(
        "Get Roles: GET /api/settings/roles"
      );
      console.log(
        "Change Password: PUT /api/settings/change-password"
      );

      console.log("================================\n");
    });

    server.on("error", (error) => {
      console.error(
        "SERVER STARTUP ERROR:",
        error.message
      );
    });
  } catch (error) {
    console.error("\n================================");
    console.error("DATABASE CONNECTION FAILED");
    console.error("ERROR:", error.message);
    console.error("================================\n");

    process.exit(1);
  }
};

// ==========================================
// RUN SERVER
// ==========================================

startServer();

module.exports = app;
