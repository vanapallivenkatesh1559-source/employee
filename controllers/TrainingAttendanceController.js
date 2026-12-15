
const mongoose = require("mongoose");

const TrainingAttendance = require("../models/TrainingAttendance");
const EmployeeTraining = require("../models/EmployeeTraining");
const Employee = require("../models/Employee");
const User = require("../models/User");
const LeaveRequest = require("../models/LeaveRequest");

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

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

const toDayNumber = (value) => {
  const date = normalizeDate(value);
  return date ? date.getTime() / DAY_IN_MILLISECONDS : null;
};

const mergeDayRanges = (ranges) => {
  const sortedRanges = [...ranges].sort(
    (left, right) => left.start - right.start
  );

  return sortedRanges.reduce((merged, range) => {
    const previous = merged[merged.length - 1];

    if (!previous || range.start > previous.end + 1) {
      merged.push({ ...range });
    } else {
      previous.end = Math.max(previous.end, range.end);
    }

    return merged;
  }, []);
};

const subtractDayRanges = (ranges, excludedRanges) => {
  let remainingRanges = ranges;

  excludedRanges.forEach((excludedRange) => {
    remainingRanges = remainingRanges.flatMap((range) => {
      if (
        excludedRange.end < range.start ||
        excludedRange.start > range.end
      ) {
        return [range];
      }

      const remaining = [];

      if (excludedRange.start > range.start) {
        remaining.push({
          start: range.start,
          end: excludedRange.start - 1,
        });
      }

      if (excludedRange.end < range.end) {
        remaining.push({
          start: excludedRange.end + 1,
          end: range.end,
        });
      }

      return remaining;
    });
  });

  return remainingRanges;
};

const countDayRanges = (ranges) =>
  ranges.reduce(
    (total, range) => total + range.end - range.start + 1,
    0
  );

const isDayInRanges = (day, ranges) =>
  ranges.some((range) => day >= range.start && day <= range.end);

let legacyLeaveMigrationPromise;

const migrateLegacyEmployeeLeaveApprovals = async () => {
  if (!legacyLeaveMigrationPromise) {
    legacyLeaveMigrationPromise = (async () => {
      const legacyRequests = await LeaveRequest.find({
        requestType: "leave",
        status: "Approved",
        reviewedBy: null,
      }).populate("submittedBy", "role");

      const requestIds = legacyRequests
        .filter((request) => request.submittedBy?.role === "trainee")
        .map((request) => request._id);

      if (requestIds.length === 0) return;

      const result = await LeaveRequest.updateMany(
        {
          _id: { $in: requestIds },
          requestType: "leave",
          status: "Approved",
          reviewedBy: null,
        },
        { $set: { status: "Pending" } }
      );

      console.info(
        `Moved ${result.modifiedCount} legacy employee leave request(s) to Pending`
      );
    })();
  }

  try {
    await legacyLeaveMigrationPromise;
  } catch (error) {
    legacyLeaveMigrationPromise = null;
    throw error;
  }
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

    await migrateLegacyEmployeeLeaveApprovals();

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

    const currentDay = toDayNumber(new Date());
    const currentDate = new Date(
      currentDay * DAY_IN_MILLISECONDS
    );
    const attendanceRequests = await LeaveRequest.find({
      employee: employeeId,
      $or: [
        { requestType: "leave", status: "Approved" },
        {
          requestType: "absence",
          status: "Reported",
          startDate: { $lte: currentDate },
        },
        {
          requestType: "leave",
          status: { $in: ["Pending", "Rejected"] },
          startDate: { $lte: currentDate },
        },
      ],
    }).select("requestType status startDate endDate");

    const approvedLeaveRanges = [];
    const pendingAbsenceRanges = [];

    attendanceRequests.forEach((request) => {
      const start = toDayNumber(request.startDate);
      const end = toDayNumber(request.endDate);

      if (start === null || end === null || start > end) {
        return;
      }

      if (
        request.requestType === "leave" &&
        request.status === "Approved"
      ) {
        approvedLeaveRanges.push({ start, end });
        return;
      }

      const dueEnd = Math.min(end, currentDay);

      if (start <= dueEnd) {
        pendingAbsenceRanges.push({ start, end: dueEnd });
      }
    });

    const approvedRanges = mergeDayRanges(approvedLeaveRanges);
    const approvedPresentRanges = approvedRanges
      .filter((range) => range.start <= currentDay)
      .map((range) => ({
        start: range.start,
        end: Math.min(range.end, currentDay),
      }));
    const upcomingApprovedLeaveRanges = approvedRanges
      .filter((range) => range.end > currentDay)
      .map((range) => ({
        start: Math.max(range.start, currentDay + 1),
        end: range.end,
      }));
    const absenceRanges = subtractDayRanges(
      mergeDayRanges(pendingAbsenceRanges),
      approvedRanges
    );

    const attendanceByDate = new Map();

    records.forEach((record) => {
      const day = toDayNumber(record.attendanceDate);

      if (day === null) return;

      const statuses = attendanceByDate.get(day) || new Set();
      statuses.add(record.status);
      attendanceByDate.set(day, statuses);
    });

    let present = 0;
    let absent = 0;
    let leave = 0;

    attendanceByDate.forEach((statuses, day) => {
      if (
        isDayInRanges(day, approvedRanges) ||
        isDayInRanges(day, absenceRanges)
      ) {
        return;
      }

      if (statuses.has("Absent")) {
        absent += 1;
      } else if (statuses.has("Present")) {
        present += 1;
      } else if (statuses.has("Leave")) {
        leave += 1;
      }
    });

    present += countDayRanges(approvedPresentRanges);
    absent += countDayRanges(absenceRanges);
    leave += countDayRanges(upcomingApprovedLeaveRanges);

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

// ==========================================
// 9. LEAVE AND ABSENCE REQUESTS
// ==========================================

const populateLeaveRequest = (query) =>
  query
    .populate({
      path: "employee",
      select: "employeeCode user",
      populate: {
        path: "user",
        select: "name email",
      },
    })
    .populate("submittedBy", "name role");

exports.getLeaveRequests = async (req, res) => {
  try {
    let employeeIds;

    if (!isAdmin(req.user)) {
      if (!isTeamLead(req.user)) {
        return res.status(403).json({
          success: false,
          message: "You are not authorized to view leave records",
        });
      }

      const teamLeadId = await getEmployeeId(req.user);

      if (!teamLeadId) {
        return res.status(403).json({
          success: false,
          message: "Your account is not linked to an employee record",
        });
      }

      const assignments = await EmployeeTraining.find({
        teamLead: teamLeadId,
      }).select("employee");

      employeeIds = [
        ...new Set(assignments.map((assignment) =>
          getId(assignment.employee)
        )),
      ];
    }

    const filter = employeeIds
      ? { employee: { $in: employeeIds } }
      : {};

    await migrateLegacyEmployeeLeaveApprovals();

    const records = await populateLeaveRequest(
      LeaveRequest.find(filter)
    ).sort({ startDate: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      records,
    });
  } catch (error) {
    console.error("Get Leave Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch leave records",
    });
  }
};

exports.getMyLeaveRequests = async (req, res) => {
  try {
    if (!isTrainee(req.user)) {
      return res.status(403).json({
        success: false,
        message: "This endpoint is only available to employees",
      });
    }

    const employeeId = await getEmployeeId(req.user);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not linked to an employee record",
      });
    }

    await migrateLegacyEmployeeLeaveApprovals();

    const records = await populateLeaveRequest(
      LeaveRequest.find({ employee: employeeId })
    ).sort({ startDate: -1, createdAt: -1 });

    return res.status(200).json({
      success: true,
      employeeId,
      records,
    });
  } catch (error) {
    console.error("Get My Leave Requests Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to fetch your leave records",
    });
  }
};

exports.updateMyLeaveReason = async (req, res) => {
  try {
    if (!isTrainee(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only employees can edit their own leave reason",
      });
    }

    const { requestId } = req.params;

    if (!isValidId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID",
      });
    }

    const reason =
      typeof req.body?.reason === "string"
        ? req.body.reason.trim()
        : "";

    if (!reason || reason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Provide a reason of 1 to 1000 characters",
      });
    }

    const employeeId = await getEmployeeId(req.user);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not linked to an employee record",
      });
    }

    const record = await LeaveRequest.findOneAndUpdate(
      { _id: requestId, employee: employeeId },
      { $set: { reason } },
      { new: true, runValidators: true }
    );

    if (!record) {
      return res.status(404).json({
        success: false,
        message: "Leave request not found",
      });
    }

    const populatedRecord = await populateLeaveRequest(
      LeaveRequest.findById(record._id)
    );

    return res.status(200).json({
      success: true,
      message: "Leave reason updated successfully",
      record: populatedRecord,
    });
  } catch (error) {
    console.error("Update Leave Reason Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update leave reason",
    });
  }
};

exports.createLeaveRequest = async (req, res) => {
  try {
    const user = req.user;
    const isEmployee = isTrainee(user);

    if (!isAdmin(user) && !isEmployee) {
      return res.status(403).json({
        success: false,
        message: "You are not authorized to create leave records",
      });
    }

    const {
      employeeId: requestedEmployeeId,
      requestType,
      leaveType,
      startDate,
      endDate,
      reason,
    } = req.body;

    if (!["leave", "absence"].includes(requestType)) {
      return res.status(400).json({
        success: false,
        message: "Select either leave or absence",
      });
    }

    const employeeId = isEmployee
      ? await getEmployeeId(user)
      : requestedEmployeeId;

    if (!employeeId || !isValidId(employeeId)) {
      return res.status(400).json({
        success: false,
        message: "A valid employee is required",
      });
    }

    if (
      requestType === "leave" &&
      !["Annual", "Casual", "Sick", "Unpaid", "Other"].includes(
        leaveType
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Select a valid leave type",
      });
    }

    const firstDay = normalizeDate(startDate);
    const lastDay = normalizeDate(endDate);
    const normalizedReason =
      typeof reason === "string" ? reason.trim() : "";

    if (!firstDay || !lastDay || firstDay > lastDay) {
      return res.status(400).json({
        success: false,
        message: "Provide a valid start date and end date",
      });
    }

    if (!normalizedReason || normalizedReason.length > 1000) {
      return res.status(400).json({
        success: false,
        message: "Provide a reason of 1 to 1000 characters",
      });
    }

    const employee = await Employee.findById(employeeId).select(
      "_id employmentStatus"
    );

    if (!employee || employee.employmentStatus === "inactive") {
      return res.status(404).json({
        success: false,
        message: "Employee not found or inactive",
      });
    }

    const overlappingRequest = await LeaveRequest.exists({
      employee: employeeId,
      startDate: { $lte: lastDay },
      endDate: { $gte: firstDay },
      status: { $in: ["Pending", "Approved", "Reported"] },
    });

    if (overlappingRequest) {
      return res.status(409).json({
        success: false,
        message: "A leave or absence record already covers these dates",
      });
    }

    const record = await LeaveRequest.create({
      employee: employeeId,
      requestType,
      ...(requestType === "leave" ? { leaveType } : {}),
      startDate: firstDay,
      endDate: lastDay,
      reason: normalizedReason,
      status:
        requestType === "absence"
          ? "Reported"
          : isAdmin(user)
          ? "Approved"
          : "Pending",
      submittedBy: user._id,
    });

    const populatedRecord = await populateLeaveRequest(
      LeaveRequest.findById(record._id)
    );

    return res.status(201).json({
      success: true,
      message:
        requestType === "absence"
          ? "Absence reported successfully"
          : isAdmin(user)
          ? "Leave added and approved"
          : "Leave request submitted for admin approval",
      record: populatedRecord,
    });
  } catch (error) {
    console.error("Create Leave Request Error:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "A leave or absence record already exists",
      });
    }

    return res.status(500).json({
      success: false,
      message: "Failed to create leave record",
    });
  }
};

exports.reviewLeaveRequest = async (req, res) => {
  try {
    if (!isAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators can review leave requests",
      });
    }

    const { requestId } = req.params;
    const { status } = req.body;

    if (!isValidId(requestId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid leave request ID",
      });
    }

    if (!["Approved", "Rejected"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Choose Approved or Rejected",
      });
    }

    const record = await LeaveRequest.findOneAndUpdate(
      {
        _id: requestId,
        requestType: "leave",
        status: "Pending",
      },
      {
        status,
        reviewedBy: req.user._id,
        reviewedAt: new Date(),
      },
      {
        new: true,
        runValidators: true,
      }
    );

    if (!record) {
      const existingRecord = await LeaveRequest.findById(requestId)
        .select("requestType status");

      if (!existingRecord) {
        return res.status(404).json({
          success: false,
          message: "Leave request not found",
        });
      }

      if (
        existingRecord.requestType !== "leave" ||
        existingRecord.status !== "Pending"
      ) {
        return res.status(409).json({
          success: false,
          message: "Only pending leave requests can be reviewed",
        });
      }

      return res.status(500).json({
        success: false,
        message: "Unable to update this leave request",
      });
    }

    const populatedRecord = await populateLeaveRequest(
      LeaveRequest.findById(record._id)
    );

    return res.status(200).json({
      success: true,
      message: `Leave request ${status.toLowerCase()}`,
      record: populatedRecord,
    });
  } catch (error) {
    console.error("Review Leave Request Error:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to review leave request",
    });
  }
};
