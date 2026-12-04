
const mongoose = require("mongoose");

const TrainingAttendance = require("../models/TrainingAttendance");
const EmployeeTraining = require("../models/EmployeeTraining");
const Employee = require("../models/Employee");
const User = require("../models/User");

// ==========================================
// 1. COMMON HELPERS
// ==========================================

const isValidId = (id) =>
  mongoose.Types.ObjectId.isValid(id);

const isAdmin = (user) =>
  ["admin", "super_admin"].includes(user?.role);

const isTeamLead = (user) =>
  user?.role === "team_lead";

const isTrainee = (user) =>
  user?.role === "trainee";

const getId = (value) => {
  if (!value) return null;

  return value._id
    ? value._id.toString()
    : value.toString();
};

// Get employee ID from logged-in user.
// If not available in the token, find the linked Employee record.
const getEmployeeId = async (user) => {
  const linkedEmployeeId = getId(user?.employeeId);

  if (linkedEmployeeId && isValidId(linkedEmployeeId)) {
    return linkedEmployeeId;
  }

  const userId = getId(user?._id || user?.id);

  if (!userId || !isValidId(userId)) {
    return null;
  }

  const employee = await Employee.findOne({
    user: userId,
    employmentStatus: "active",
  }).select("_id");

  return employee?._id?.toString() || null;
};

// Normalize date to UTC midnight.
const normalizeDate = (value) => {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  date.setUTCHours(0, 0, 0, 0);

  return date;
};

// ==========================================
// 2. TRAINING ACCESS PERMISSIONS
// ==========================================

const canAccessTraining = async (user, training) => {
  if (isAdmin(user)) {
    return true;
  }

  const employeeId = await getEmployeeId(user);

  if (!employeeId) {
    return false;
  }

  if (isTeamLead(user)) {
    return (
      getId(training.teamLead) === employeeId
    );
  }

  if (isTrainee(user)) {
    return (
      getId(training.employee) === employeeId
    );
  }

  return false;
};

// ==========================================
// 3. ATTENDANCE SUMMARY CALCULATION
// ==========================================

const updateAttendancePercentage = async (trainingId) => {
  const records = await TrainingAttendance.find({
    training: trainingId,
  }).select("status");

  const present = records.filter(
    (record) => record.status === "Present"
  ).length;

  const absent = records.filter(
    (record) => record.status === "Absent"
  ).length;

  const leave = records.filter(
    (record) => record.status === "Leave"
  ).length;

  // Leave days are excluded from percentage.
  const totalCounted = present + absent;

  const percentage =
    totalCounted === 0
      ? 0
      : Math.round((present / totalCounted) * 100);

  const trainingRecord =
    await EmployeeTraining.findByIdAndUpdate(
      trainingId,
      {
        attendance: percentage,
      },
      {
        new: true,
      }
    );

  return {
    attendancePercentage: percentage,
    present,
    absent,
    leave,
    totalRecords: records.length,
    trainingRecord,
  };
};

// ==========================================
// 4. VALIDATE TRAINING ASSIGNMENT
// ==========================================

const getTrainingRecord = async (trainingId) => {
  if (!trainingId || !isValidId(trainingId)) {
    return null;
  }

  return EmployeeTraining.findById(trainingId);
};

// ==========================================
// 5. MARK ATTENDANCE
// POST /api/trainings/attendance/mark
// ==========================================

exports.markAttendance = async (req, res) => {
  try {
    const {
      training,
      attendanceDate,
      status,
      remarks,
    } = req.body;

    // Validate required fields.
    if (!training || !attendanceDate || !status) {
      return res.status(400).json({
        success: false,
        message:
          "Please provide training, attendanceDate and status",
      });
    }

    if (!isValidId(training)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    // Validate status.
    const allowedStatuses = [
      "Present",
      "Absent",
      "Leave",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid attendance status",
      });
    }

    // Validate date.
    const date = normalizeDate(attendanceDate);

    if (!date) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid attendance date",
      });
    }

    // Find employee training assignment.
    const trainingRecord =
      await getTrainingRecord(training);

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee training assignment not found",
      });
    }

    const user = req.user;

    // Verify access.
    const hasAccess = await canAccessTraining(
      user,
      trainingRecord
    );

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to mark attendance",
      });
    }

    // Only authorized roles can mark attendance.
    if (
      !isAdmin(user) &&
      !isTeamLead(user) &&
      !isTrainee(user)
    ) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to mark attendance",
      });
    }

    // Trainees can only mark their own attendance as Present.
    if (isTrainee(user) && status !== "Present") {
      return res.status(403).json({
        success: false,
        message:
          "Trainees can only mark their own attendance as Present",
      });
    }

    // Validate training dates.
    const startDate = normalizeDate(
      trainingRecord.startDate
    );

    const endDate = normalizeDate(
      trainingRecord.endDate
    );

    if (
      !startDate ||
      !endDate ||
      startDate > endDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid training start or end date",
      });
    }

    if (date < startDate || date > endDate) {
      return res.status(400).json({
        success: false,
        message:
          "Attendance date must be within the training period",
      });
    }

    // Check duplicate attendance.
    const existingRecord =
      await TrainingAttendance.findOne({
        employee: trainingRecord.employee,
        training,
        attendanceDate: date,
      });

    if (existingRecord) {
      return res.status(409).json({
        success: false,
        message: "Attendance already marked for this date",
        attendance: existingRecord,
      });
    }

    // Create attendance record.
    const attendance = await TrainingAttendance.create({
      employee: trainingRecord.employee,
      training,
      attendanceDate: date,
      status,
      remarks: remarks || "",
      markedBy: user._id,
    });

    // Update attendance percentage.
    const summary =
      await updateAttendancePercentage(training);

    return res.status(201).json({
      success: true,
      message: "Attendance marked successfully",
      attendance,
      attendancePercentage:
        summary.attendancePercentage,
    });
  } catch (error) {
    console.error("Mark Attendance Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "Attendance already marked for this date",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to mark attendance",
      error: error.message,
    });
  }
};

// ==========================================
// 6. GET EMPLOYEE ATTENDANCE
// GET /api/trainings/attendance/employee/:employeeId
// ==========================================

exports.getEmployeeAttendance = async (req, res) => {
  try {
    const { employeeId } = req.params;

    // Validate employee ID.
    if (!isValidId(employeeId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    // Get logged-in user from database.
    const userId = getId(req.user?._id || req.user?.id);

    if (!userId || !isValidId(userId)) {
      return res.status(401).json({
        success: false,
        message: "Invalid logged-in user",
      });
    }

    const userCheck = await User.findById(userId)
      .select("name email role employeeId");

    if (!userCheck) {
      return res.status(404).json({
        success: false,
        message: "Logged-in user not found",
      });
    }

    // Verify employee exists.
    const employee = await Employee.findById(employeeId);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    // Check access permissions.
    if (!isAdmin(userCheck)) {
      const currentEmployeeId =
        await getEmployeeId(userCheck);

      if (!currentEmployeeId) {
        return res.status(403).json({
          success: false,
          message:
            "Your account is not linked to an employee record",
        });
      }

      if (isTrainee(userCheck)) {
        if (currentEmployeeId !== employeeId) {
          return res.status(403).json({
            success: false,
            message:
              "You can only view your own attendance",
          });
        }
      } else if (isTeamLead(userCheck)) {
        const assignment =
          await EmployeeTraining.findOne({
            employee: employeeId,
            teamLead: currentEmployeeId,
          });

        if (!assignment) {
          return res.status(403).json({
            success: false,
            message:
              "You are not authorized to view this employee's attendance",
          });
        }
      } else {
        return res.status(403).json({
          success: false,
          message:
            "You are not authorized to access this resource",
        });
      }
    }

    // Fetch attendance records.
    const records = await TrainingAttendance.find({
      employee: employeeId,
    })
      .populate("employee", "employeeCode")
      .populate({
        path: "training",
        populate: {
          path: "trainingProgram",
          select: "title category",
        },
      })
      .populate({
        path: "markedBy",
        model: User,
        select: "name email",
      })
      .sort({
        attendanceDate: -1,
      });

    // Calculate summary.
    const present = records.filter(
      (record) => record.status === "Present"
    ).length;

    const absent = records.filter(
      (record) => record.status === "Absent"
    ).length;

    const leave = records.filter(
      (record) => record.status === "Leave"
    ).length;

    const totalCounted = present + absent;

    const attendancePercentage =
      totalCounted === 0
        ? 0
        : Math.round(
            (present / totalCounted) * 100
          );

    return res.status(200).json({
      success: true,
      count: records.length,
      summary: {
        present,
        absent,
        leave,
        attendancePercentage,
      },
      records,
    });
  } catch (error) {
    console.error(
      "Get Employee Attendance Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch employee attendance",
      error: error.message,
    });
  }
};

// ==========================================
// 7. GET TRAINING ATTENDANCE
// GET /api/trainings/attendance/training/:trainingId
// ==========================================

exports.getTrainingAttendance = async (req, res) => {
  try {
    const { trainingId } = req.params;

    if (!isValidId(trainingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    const trainingRecord =
      await EmployeeTraining.findById(trainingId);

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee training assignment not found",
      });
    }

    const hasAccess = await canAccessTraining(
      req.user,
      trainingRecord
    );

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view this attendance",
      });
    }

    const records = await TrainingAttendance.find({
      training: trainingId,
    })
      .populate("employee", "employeeCode")
      .populate({
        path: "training",
        populate: {
          path: "trainingProgram",
          select: "title category",
        },
      })
      .populate({
        path: "markedBy",
        model: User,
        select: "name email",
      })
      .sort({
        attendanceDate: -1,
      });

    const summary =
      await updateAttendancePercentage(trainingId);

    return res.status(200).json({
      success: true,
      count: records.length,
      summary: {
        present: summary.present,
        absent: summary.absent,
        leave: summary.leave,
        attendancePercentage:
          summary.attendancePercentage,
      },
      records,
    });
  } catch (error) {
    console.error(
      "Get Training Attendance Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch training attendance",
      error: error.message,
    });
  }
};

// ==========================================
// 8. GET ATTENDANCE SUMMARY
// GET /api/trainings/attendance/summary/:trainingId
// ==========================================

exports.getAttendanceSummary = async (req, res) => {
  try {
    const { trainingId } = req.params;

    if (!isValidId(trainingId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    const trainingRecord =
      await EmployeeTraining.findById(trainingId);

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee training assignment not found",
      });
    }

    const hasAccess = await canAccessTraining(
      req.user,
      trainingRecord
    );

    if (!hasAccess) {
      return res.status(403).json({
        success: false,
        message:
          "You are not authorized to view this summary",
      });
    }

    const summary =
      await updateAttendancePercentage(trainingId);

    return res.status(200).json({
      success: true,
      message: "Attendance summary fetched successfully",
      summary: {
        training: trainingId,
        employee: trainingRecord.employee,
        present: summary.present,
        absent: summary.absent,
        leave: summary.leave,
        totalRecords: summary.totalRecords,
        attendancePercentage:
          summary.attendancePercentage,
      },
    });
  } catch (error) {
    console.error(
      "Get Attendance Summary Error:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to fetch attendance summary",
      error: error.message,
    });
  }
};
