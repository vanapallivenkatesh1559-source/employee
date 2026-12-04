
const mongoose = require("mongoose");

const EmployeeTraining = require("../models/EmployeeTraining");
const TrainingTask = require("../models/TrainingTask");
const DailyReport = require("../models/DailyReport");
const TrainingEvaluation = require("../models/TrainingEvaluation");
const Employee = require("../models/Employee");

// ==========================================
// COMMON HELPERS
// ==========================================

const isValidId = (id) => mongoose.Types.ObjectId.isValid(id);

const isAdmin = (user) =>
  ["super_admin", "admin"].includes(user?.role);

const getUserId = (user) => {
  const id = user?._id || user?.id;
  return id && isValidId(id) ? id : null;
};

const getEmployeeId = async (user) => {
  const userId = getUserId(user);

  if (!userId) return null;

  if (user.employeeId && isValidId(user.employeeId)) {
    const linkedEmployee = await Employee.findOne({
      _id: user.employeeId,
      employmentStatus: "active",
    }).select("_id");

    if (linkedEmployee) return linkedEmployee._id;
  }

  const employee = await Employee.findOne({
    user: userId,
    employmentStatus: "active",
  }).select("_id");

  return employee?._id || null;
};

const getAverage = (values) => {
  if (!values.length) return 0;

  return Math.round(
    values.reduce((total, value) => total + value, 0) /
      values.length
  );
};

// ==========================================
// GET TRAINING REPORT
// GET /api/trainings/reports/summary
// ==========================================

exports.getTrainingReport = async (req, res) => {
  try {
    const {
      employeeId,
      trainingProgramId,
      fromDate,
      toDate,
    } = req.query;

    // --------------------------------------
    // Validate filters
    // --------------------------------------

    if (employeeId && !isValidId(employeeId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee ID",
      });
    }

    if (trainingProgramId && !isValidId(trainingProgramId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training program ID",
      });
    }

    const dateFilter = {};

    if (fromDate) {
      const from = new Date(fromDate);

      if (Number.isNaN(from.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid fromDate",
        });
      }

      dateFilter.$gte = from;
    }

    if (toDate) {
      const to = new Date(toDate);

      if (Number.isNaN(to.getTime())) {
        return res.status(400).json({
          success: false,
          message: "Invalid toDate",
        });
      }

      to.setHours(23, 59, 59, 999);
      dateFilter.$lte = to;
    }

    if (
      dateFilter.$gte &&
      dateFilter.$lte &&
      dateFilter.$gte > dateFilter.$lte
    ) {
      return res.status(400).json({
        success: false,
        message: "fromDate cannot be after toDate",
      });
    }

    // --------------------------------------
    // Employee access restrictions
    // --------------------------------------

    const assignmentFilter = {};

    if (isAdmin(req.user)) {
      // Admin can view all training reports.
      if (employeeId) {
        assignmentFilter.employee = employeeId;
      }
    } else {
      const currentEmployeeId = await getEmployeeId(req.user);

      if (!currentEmployeeId) {
        return res.status(403).json({
          success: false,
          message:
            "Your account is not linked to an active employee record",
        });
      }

      if (req.user.role === "team_lead") {
        assignmentFilter.teamLead = currentEmployeeId;

        if (employeeId) {
          assignmentFilter.employee = employeeId;
        }
      } else {
        // Employees and trainees can only see their own reports.
        if (
          employeeId &&
          String(employeeId) !== String(currentEmployeeId)
        ) {
          return res.status(403).json({
            success: false,
            message: "You cannot view another employee's reports",
          });
        }

        assignmentFilter.employee = currentEmployeeId;
      }
    }

    if (trainingProgramId) {
      assignmentFilter.trainingProgram = trainingProgramId;
    }

    if (Object.keys(dateFilter).length) {
      assignmentFilter.startDate = dateFilter;
    }

    // --------------------------------------
    // Get training assignments
    // --------------------------------------

    const assignments = await EmployeeTraining.find(
      assignmentFilter
    )
      .populate({
        path: "employee",
        select: "employeeCode employmentStatus department designation",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .populate(
        "trainingProgram",
        "title category duration startDate endDate"
      )
      .sort({ createdAt: -1 })
      .lean();

    const assignmentIds = assignments.map(
      (assignment) => assignment._id
    );

    const employeeMap = new Map();

    assignments.forEach((assignment) => {
      const employee = assignment.employee;

      if (!employee) return;

      const id = String(employee._id);

      if (!employeeMap.has(id)) {
        employeeMap.set(id, {
          employeeId: employee._id,
          employeeCode: employee.employeeCode,
          name: employee.user?.name || "Unknown",
          email: employee.user?.email || "",
          department: employee.department || "",
          designation: employee.designation || "",
          totalTraining: 0,
          completedTraining: 0,
          averageProgress: 0,
          totalTasks: 0,
          completedTasks: 0,
          totalDailyReports: 0,
          averageEvaluationScore: 0,
          _progressValues: [],
          _evaluationValues: [],
        });
      }

      const item = employeeMap.get(id);

      item.totalTraining += 1;
      item._progressValues.push(assignment.progress || 0);

      if (assignment.status === "Completed") {
        item.completedTraining += 1;
      }
    });

    // --------------------------------------
    // Get related tasks, reports, evaluations
    // --------------------------------------

    const [tasks, dailyReports, evaluations] =
      assignmentIds.length
        ? await Promise.all([
            TrainingTask.find({
              training: { $in: assignmentIds },
            }).lean(),

            DailyReport.find({
              training: { $in: assignmentIds },
            }).lean(),

            TrainingEvaluation.find({
              training: { $in: assignmentIds },
            }).lean(),
          ])
        : [[], [], []];

    // --------------------------------------
    // Training summary
    // --------------------------------------

    const trainingSummary = {
      totalAssignments: assignments.length,
      completed: assignments.filter(
        (item) => item.status === "Completed"
      ).length,
      inProgress: assignments.filter(
        (item) => item.status === "In Progress"
      ).length,
      assigned: assignments.filter(
        (item) => item.status === "Assigned"
      ).length,
      onHold: assignments.filter(
        (item) => item.status === "On Hold"
      ).length,
      cancelled: assignments.filter(
        (item) => item.status === "Cancelled"
      ).length,
      averageProgress: getAverage(
        assignments.map((item) => item.progress || 0)
      ),
    };

    // --------------------------------------
    // Task summary
    // --------------------------------------

    const taskStatuses = [
      "Assigned",
      "Accepted",
      "In Progress",
      "Submitted",
      "Under Review",
      "Revision Required",
      "Completed",
      "Rejected",
    ];

    const taskStatusSummary = {};

    taskStatuses.forEach((status) => {
      taskStatusSummary[status] = tasks.filter(
        (task) => task.status === status
      ).length;
    });

    const now = new Date();

    const overdueTasks = tasks.filter(
      (task) =>
        new Date(task.deadline) < now &&
        !["Completed", "Rejected"].includes(task.status)
    ).length;

    const taskSummary = {
      total: tasks.length,
      completed: taskStatusSummary.Completed,
      pending: tasks.filter(
        (task) =>
          !["Completed", "Rejected"].includes(task.status)
      ).length,
      overdue: overdueTasks,
      statusBreakdown: taskStatusSummary,
      averageScore: getAverage(
        tasks
          .filter((task) => task.score !== null && task.score !== undefined)
          .map((task) => task.score)
      ),
    };

    // --------------------------------------
    // Daily report summary
    // --------------------------------------

    const dailyReportSummary = {
      total: dailyReports.length,
      submitted: dailyReports.filter(
        (report) => report.status === "Submitted"
      ).length,
      reviewed: dailyReports.filter(
        (report) => report.status === "Reviewed"
      ).length,
      revisionRequired: dailyReports.filter(
        (report) => report.status === "Revision Required"
      ).length,
      averageWorkProgress: getAverage(
        dailyReports.map((report) => report.workProgress || 0)
      ),
    };

    // --------------------------------------
    // Evaluation summary
    // --------------------------------------

    const evaluationSummary = {
      total: evaluations.length,
      averageOverallScore: getAverage(
        evaluations.map((evaluation) => evaluation.overallScore || 0)
      ),
      excellent: evaluations.filter(
        (evaluation) => evaluation.recommendation === "Excellent"
      ).length,
      good: evaluations.filter(
        (evaluation) => evaluation.recommendation === "Good"
      ).length,
      needsImprovement: evaluations.filter(
        (evaluation) =>
          evaluation.recommendation === "Needs Improvement"
      ).length,
      notRecommended: evaluations.filter(
        (evaluation) =>
          evaluation.recommendation === "Not Recommended"
      ).length,
    };

    // --------------------------------------
    // Employee-wise report
    // --------------------------------------

    tasks.forEach((task) => {
      const assignment = assignments.find(
        (item) => String(item._id) === String(task.training)
      );

      const employeeIdForTask = assignment?.employee?._id;

      if (!employeeIdForTask) return;

      const item = employeeMap.get(String(employeeIdForTask));

      if (item) {
        item.totalTasks += 1;

        if (task.status === "Completed") {
          item.completedTasks += 1;
        }
      }
    });

    dailyReports.forEach((report) => {
      const assignment = assignments.find(
        (item) => String(item._id) === String(report.training)
      );

      const employeeIdForReport = assignment?.employee?._id;

      if (!employeeIdForReport) return;

      const item = employeeMap.get(String(employeeIdForReport));

      if (item) {
        item.totalDailyReports += 1;
      }
    });

    evaluations.forEach((evaluation) => {
      const item = employeeMap.get(String(evaluation.employee));

      if (item) {
        item._evaluationValues.push(
          evaluation.overallScore || 0
        );
      }
    });

    const employeeReports = Array.from(employeeMap.values()).map(
      (item) => {
        const {
          _progressValues,
          _evaluationValues,
          ...employee
        } = item;

        return {
          ...employee,
          averageProgress: getAverage(_progressValues),
          averageEvaluationScore: getAverage(_evaluationValues),
        };
      }
    );

    // --------------------------------------
    // Response
    // --------------------------------------

    return res.status(200).json({
      success: true,
      message: "Training report generated successfully",

      filters: {
        employeeId: employeeId || null,
        trainingProgramId: trainingProgramId || null,
        fromDate: fromDate || null,
        toDate: toDate || null,
      },

      summary: {
        totalEmployees: employeeMap.size,
        training: trainingSummary,
        tasks: taskSummary,
        dailyReports: dailyReportSummary,
        evaluations: evaluationSummary,
      },

      employeeReports,
    });
  } catch (error) {
    console.error("GET TRAINING REPORT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to generate training report",
      error: error.message,
    });
  }
};
