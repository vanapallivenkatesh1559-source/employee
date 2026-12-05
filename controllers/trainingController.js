
const mongoose = require("mongoose");

const TrainingProgram = require("../models/TrainingProgram");
const EmployeeTraining = require("../models/EmployeeTraining");
const TrainingTask = require("../models/TrainingTask");
const DailyReport = require("../models/DailyReport");
const TrainingEvaluation = require("../models/TrainingEvaluation");
const Employee = require("../models/Employee");

// ==================================================
// COMMON HELPERS
// ==================================================

const isValidId = (id) =>
  Boolean(id) && mongoose.Types.ObjectId.isValid(id);

const isAdmin = (user) =>
  ["super_admin", "admin"].includes(user?.role);

const isTeamLead = (user) =>
  user?.role === "team_lead";

const getUserId = (user) => {
  const id = user?._id || user?.id;
  return id && isValidId(id) ? id : null;
};

// ==================================================
// GET LOGGED-IN EMPLOYEE ID
// ==================================================

const getEmployeeId = async (user) => {
  try {
    const userId = getUserId(user);

    if (!userId) return null;

    const linkedEmployeeId =
      user.employeeId?._id || user.employeeId;

    if (linkedEmployeeId && isValidId(linkedEmployeeId)) {
      const linkedEmployee = await Employee.findOne({
        _id: linkedEmployeeId,
        employmentStatus: "active",
      }).select("_id");

      if (linkedEmployee) return linkedEmployee._id;
    }

    const employee = await Employee.findOne({
      user: userId,
      employmentStatus: "active",
    }).select("_id");

    return employee?._id || null;
  } catch (error) {
    console.error("GET EMPLOYEE ID ERROR:", error);
    throw error;
  }
};

// ==================================================
// CHECK EMPLOYEE ACCESS
// ==================================================

const canAccessEmployee = async (user, employeeId) => {
  if (!user || !isValidId(employeeId)) return false;

  if (isAdmin(user)) return true;

  const currentEmployeeId = await getEmployeeId(user);

  if (!currentEmployeeId) return false;

  if (String(currentEmployeeId) === String(employeeId)) {
    return true;
  }

  if (isTeamLead(user)) {
    const employee = await Employee.findById(employeeId)
      .select("teamLead");

    return (
      employee &&
      String(employee.teamLead) === String(currentEmployeeId)
    );
  }

  return false;
};

// ==================================================
// RESOLVE EMPLOYEE FOR SELF-SERVICE OR ADMIN REQUEST
// ==================================================

const resolveEmployeeForRead = async (req) => {
  // A trainee can only access their own employee records.
  if (req.user?.role === "trainee") {
    return await getEmployeeId(req.user);
  }

  // Admins and team leads must supply an employee ID.
  const employeeId = req.params?.employeeId;

  if (!isValidId(employeeId)) {
    return null;
  }

  const allowed = await canAccessEmployee(
    req.user,
    employeeId
  );

  return allowed ? employeeId : null;
};

// ==================================================
// CHECK TRAINING MANAGEMENT PERMISSION
// ==================================================

const canManageTraining = async (user, training) => {
  if (!training) return false;

  if (isAdmin(user)) return true;

  if (isTeamLead(user)) {
    const currentEmployeeId = await getEmployeeId(user);

    return (
      currentEmployeeId &&
      String(training.teamLead) === String(currentEmployeeId)
    );
  }

  return false;
};

// ==================================================
// AUTOMATIC TRAINING PROGRESS
// ==================================================

const syncTrainingProgress = async (trainingId) => {
  const trainingRecord =
    await EmployeeTraining.findById(trainingId);

  if (!trainingRecord) {
    throw new Error("Employee training assignment not found");
  }

  const preserveStatus = ["On Hold", "Cancelled"].includes(
    trainingRecord.status
  );

  const tasks = await TrainingTask.find({
    training: trainingId,
  })
    .select("status")
    .lean();

  const totalTasks = tasks.length;

  const completedTasks = tasks.filter(
    (task) => task.status === "Completed"
  ).length;

  const progress =
    totalTasks === 0
      ? 0
      : Math.round((completedTasks / totalTasks) * 100);

  let status = "Assigned";

  if (totalTasks > 0 && completedTasks === totalTasks) {
    status = "Completed";
  } else if (
    completedTasks > 0 ||
    tasks.some((task) =>
      [
        "Accepted",
        "In Progress",
        "Submitted",
        "Under Review",
        "Revision Required",
        "Rejected",
      ].includes(task.status)
    )
  ) {
    status = "In Progress";
  }

  trainingRecord.progress = progress;

  if (!preserveStatus) {
    trainingRecord.status = status;
  }

  await trainingRecord.save();

  return trainingRecord;
};

// ==================================================
// 1. CREATE TRAINING PROGRAM
// POST /api/trainings
// ==================================================

exports.createTraining = async (req, res) => {
  try {
    const {
      title,
      description,
      category,
      duration,
      startDate,
      endDate,
      status,
    } = req.body || {};

    if (
      !title?.trim() ||
      !description?.trim() ||
      !category?.trim() ||
      duration === undefined ||
      duration === null ||
      !startDate ||
      !endDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required training details",
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        success: false,
        message: "End date must be after start date",
      });
    }

    const numericDuration = Number(duration);

    if (!Number.isFinite(numericDuration) || numericDuration < 1) {
      return res.status(400).json({
        success: false,
        message: "Duration must be at least 1",
      });
    }

    const userId = getUserId(req.user);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Unable to identify logged-in user",
      });
    }

    const training = await TrainingProgram.create({
      title: title.trim(),
      description: description.trim(),
      category: category.trim(),
      duration: numericDuration,
      startDate: start,
      endDate: end,
      status: status || "draft",
      createdBy: userId,
    });

    return res.status(201).json({
      success: true,
      message: "Training program created successfully",
      training,
    });
  } catch (error) {
    console.error("CREATE TRAINING ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 2. GET ALL TRAINING PROGRAMS
// GET /api/trainings
// ==================================================

exports.getTrainings = async (req, res) => {
  try {
    const trainings = await TrainingProgram.find()
      .populate("createdBy", "name email role")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: trainings.length,
      trainings,
    });
  } catch (error) {
    console.error("GET TRAININGS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 3. UPDATE TRAINING PROGRAM
// PUT /api/trainings/:id
// ==================================================

exports.updateTraining = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    const existingTraining = await TrainingProgram.findById(id);

    if (!existingTraining) {
      return res.status(404).json({
        success: false,
        message: "Training program not found",
      });
    }

    const allowedFields = [
      "title",
      "description",
      "category",
      "duration",
      "startDate",
      "endDate",
      "status",
    ];

    const updates = {};

    allowedFields.forEach((field) => {
      if (req.body?.[field] !== undefined) {
        updates[field] = req.body[field];
      }
    });

    if (!Object.keys(updates).length) {
      return res.status(400).json({
        success: false,
        message: "No valid fields provided for update",
      });
    }

    ["title", "description", "category"].forEach((field) => {
      if (updates[field] !== undefined) {
        updates[field] = String(updates[field]).trim();

        if (!updates[field]) {
          throw new Error(`${field} is required`);
        }
      }
    });

    if (updates.duration !== undefined) {
      updates.duration = Number(updates.duration);

      if (
        !Number.isFinite(updates.duration) ||
        updates.duration < 1
      ) {
        return res.status(400).json({
          success: false,
          message: "Duration must be at least 1",
        });
      }
    }

    const startDate =
      updates.startDate !== undefined
        ? new Date(updates.startDate)
        : existingTraining.startDate;

    const endDate =
      updates.endDate !== undefined
        ? new Date(updates.endDate)
        : existingTraining.endDate;

    if (
      Number.isNaN(startDate.getTime()) ||
      Number.isNaN(endDate.getTime()) ||
      endDate <= startDate
    ) {
      return res.status(400).json({
        success: false,
        message: "End date must be after start date",
      });
    }

    if (updates.startDate !== undefined) {
      updates.startDate = startDate;
    }

    if (updates.endDate !== undefined) {
      updates.endDate = endDate;
    }

    const updatedTraining = await TrainingProgram.findByIdAndUpdate(
      id,
      updates,
      {
        new: true,
        runValidators: true,
      }
    ).populate("createdBy", "name email role");

    return res.status(200).json({
      success: true,
      message: "Training program updated successfully",
      training: updatedTraining,
    });
  } catch (error) {
    console.error("UPDATE TRAINING ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 4. DELETE TRAINING PROGRAM
// DELETE /api/trainings/:id
// ==================================================

exports.deleteTraining = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    const training = await TrainingProgram.findById(id);

    if (!training) {
      return res.status(404).json({
        success: false,
        message: "Training program not found",
      });
    }

    const assignedEmployees = await EmployeeTraining.exists({
      trainingProgram: id,
    });

    if (assignedEmployees) {
      return res.status(409).json({
        success: false,
        message:
          "This training is assigned to employees. Cancel the training instead of deleting it.",
      });
    }

    await TrainingProgram.findByIdAndDelete(id);

    return res.status(200).json({
      success: true,
      message: "Training program deleted successfully",
    });
  } catch (error) {
    console.error("DELETE TRAINING ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 5. ASSIGN TRAINING TO EMPLOYEE
// POST /api/trainings/assign
// ==================================================

exports.assignTraining = async (req, res) => {
  try {
    const {
      employee,
      trainingProgram,
      mentor,
      teamLead,
      startDate,
      endDate,
    } = req.body || {};

    if (!employee || !trainingProgram || !startDate || !endDate) {
      return res.status(400).json({
        success: false,
        message: "Employee, training program and dates are required",
      });
    }

    if (!isValidId(employee) || !isValidId(trainingProgram)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or training program ID",
      });
    }

    if (mentor && !isValidId(mentor)) {
      return res.status(400).json({
        success: false,
        message: "Invalid mentor ID",
      });
    }

    if (teamLead && !isValidId(teamLead)) {
      return res.status(400).json({
        success: false,
        message: "Invalid team lead ID",
      });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    if (
      Number.isNaN(start.getTime()) ||
      Number.isNaN(end.getTime()) ||
      end <= start
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide valid training dates",
      });
    }

    const employeeExists = await Employee.findById(employee);

    if (!employeeExists) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (employeeExists.employmentStatus !== "active") {
      return res.status(400).json({
        success: false,
        message: "Training can only be assigned to active employees",
      });
    }

    const programExists = await TrainingProgram.findById(trainingProgram);

    if (!programExists) {
      return res.status(404).json({
        success: false,
        message: "Training program not found",
      });
    }

    let assignedTeamLead = null;

    if (isTeamLead(req.user)) {
      const currentEmployeeId = await getEmployeeId(req.user);

      if (!currentEmployeeId) {
        return res.status(403).json({
          success: false,
          message: "Team Lead employee profile not found",
        });
      }

      if (
        !employeeExists.teamLead ||
        String(employeeExists.teamLead) !== String(currentEmployeeId)
      ) {
        return res.status(403).json({
          success: false,
          message: "You can only assign training to employees in your team",
        });
      }

      assignedTeamLead = currentEmployeeId;
    } else if (isAdmin(req.user)) {
      const selectedTeamLead = teamLead || employeeExists.teamLead;

      if (selectedTeamLead) {
        const teamLeadExists = await Employee.findById(selectedTeamLead);

        if (!teamLeadExists) {
          return res.status(404).json({
            success: false,
            message: "Selected Team Lead not found",
          });
        }

        assignedTeamLead = teamLeadExists._id;
      }
    } else {
      return res.status(403).json({
        success: false,
        message: "You are not allowed to assign training",
      });
    }

    let assignedMentor = null;

    if (mentor) {
      const mentorExists = await Employee.findById(mentor);

      if (!mentorExists) {
        return res.status(404).json({
          success: false,
          message: "Selected mentor not found",
        });
      }

      assignedMentor = mentorExists._id;
    }

    const existingAssignment = await EmployeeTraining.findOne({
      employee,
      trainingProgram,
    });

    if (existingAssignment) {
      return res.status(409).json({
        success: false,
        message: "This training is already assigned to this employee",
      });
    }

    const assignment = await EmployeeTraining.create({
      employee,
      trainingProgram,
      mentor: assignedMentor,
      teamLead: assignedTeamLead,
      startDate: start,
      endDate: end,
      progress: 0,
      status: "Assigned",
    });

    const populatedAssignment = await EmployeeTraining.findById(
      assignment._id
    )
      .populate("employee")
      .populate("trainingProgram")
      .populate("mentor")
      .populate("teamLead");

    return res.status(201).json({
      success: true,
      message: "Training assigned successfully",
      assignment: populatedAssignment,
    });
  } catch (error) {
    console.error("ASSIGN TRAINING ERROR:", error);

    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: "This training is already assigned to this employee",
      });
    }

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 6. GET EMPLOYEE TRAINING
// GET /api/trainings/my
// GET /api/trainings/employee/:employeeId
// ==================================================

exports.getEmployeeTraining = async (req, res) => {
  try {
    const employeeId = await resolveEmployeeForRead(req);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message:
          req.user?.role === "trainee"
            ? "Your account is not linked to an active employee record"
            : "You cannot view this employee's training",
      });
    }

    const records = await EmployeeTraining.find({
      employee: employeeId,
    })
      .populate("trainingProgram")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email role",
        },
      })
      .populate({
        path: "mentor",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .populate({
        path: "teamLead",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .sort({ createdAt: -1 });

    for (const record of records) {
      const updated = await syncTrainingProgress(record._id);
      record.progress = updated.progress;
      record.status = updated.status;
    }

    return res.status(200).json({
      success: true,
      count: records.length,
      records,
    });
  } catch (error) {
    console.error("GET EMPLOYEE TRAINING ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 7. ASSIGN TASK
// POST /api/trainings/tasks
// ==================================================

exports.assignTask = async (req, res) => {
  try {
    const {
      training,
      title,
      description,
      employee,
      deadline,
      priority,
      taskType,
      expectedOutcome,
      evaluationCriteria,
    } = req.body || {};

    if (
      !title ||
      !description ||
      !employee ||
      !deadline ||
      !expectedOutcome ||
      !evaluationCriteria
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all required task details",
      });
    }

    if (
      (training && !isValidId(training)) ||
      !isValidId(employee)
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid training or employee ID",
      });
    }

    const employeeRecord = await Employee.findById(employee)
      .select("_id");

    if (!employeeRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    if (
      !String(title).trim() ||
      !String(description).trim() ||
      !String(expectedOutcome).trim() ||
      !String(evaluationCriteria).trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Task text fields cannot be empty",
      });
    }

    const deadlineDate = new Date(deadline);

    if (
      Number.isNaN(deadlineDate.getTime()) ||
      deadlineDate <= new Date()
    ) {
      return res.status(400).json({
        success: false,
        message: "Deadline must be in the future",
      });
    }

    const assignedByUserId = getUserId(req.user);

    if (!assignedByUserId) {
      return res.status(401).json({
        success: false,
        message: "Unable to identify the logged-in user",
      });
    }

    let trainingRecord = null;

    if (training) {
      trainingRecord = await EmployeeTraining.findById(training);

      if (!trainingRecord) {
        return res.status(404).json({
          success: false,
          message: "Employee training assignment not found",
        });
      }

      if (String(trainingRecord.employee) !== String(employee)) {
        return res.status(400).json({
          success: false,
          message: "Task employee does not match training assignment",
        });
      }

      if (!(await canManageTraining(req.user, trainingRecord))) {
        return res.status(403).json({
          success: false,
          message: "You cannot assign tasks to this training",
        });
      }
    } else if (!(await canAccessEmployee(req.user, employee))) {
      return res.status(403).json({
        success: false,
        message: "You cannot assign tasks to this employee",
      });
    }

    const task = await TrainingTask.create({
      ...(training ? { training } : {}),
      title: String(title).trim(),
      description: String(description).trim(),
      employee,
      assignedBy: assignedByUserId,
      deadline: deadlineDate,
      priority: priority || "Medium",
      taskType: taskType || "Daily",
      expectedOutcome: String(expectedOutcome).trim(),
      evaluationCriteria: String(evaluationCriteria).trim(),
    });

    const updatedTraining = training
      ? await syncTrainingProgress(training)
      : null;

    const populatedTask = await TrainingTask.findById(task._id)
      .populate("assignedBy", "name email role")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email",
        },
      });

    return res.status(201).json({
      success: true,
      message: "Task assigned successfully",
      task: populatedTask,
      trainingProgress: updatedTraining?.progress,
      trainingStatus: updatedTraining?.status,
    });
  } catch (error) {
    console.error("ASSIGN TASK ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 8. GET EMPLOYEE TASKS
// GET /api/trainings/tasks/my
// GET /api/trainings/tasks/employee/:employeeId
// ==================================================

exports.getEmployeeTasks = async (req, res) => {
  try {
    const employeeId = await resolveEmployeeForRead(req);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message:
          req.user?.role === "trainee"
            ? "Your account is not linked to an active employee record"
            : "You cannot view this employee's tasks",
      });
    }

    const tasks = await TrainingTask.find({
      employee: employeeId,
    })
      .populate("training")
      .populate("assignedBy", "name email role")
      .populate("reviewedBy", "name email role")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .sort({ deadline: 1 });

    return res.status(200).json({
      success: true,
      count: tasks.length,
      tasks,
    });
  } catch (error) {
    console.error("GET EMPLOYEE TASKS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 9. UPDATE TASK STATUS
// PATCH /api/trainings/tasks/:taskId/status
// ==================================================

exports.updateTaskStatus = async (req, res) => {
  try {
    const { taskId } = req.params;
    const { submittedWork } = req.body || {};

    const status =
      typeof req.body?.status === "string"
        ? req.body.status.trim()
        : req.body?.status;

    if (!isValidId(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const allowedStatuses = [
      "Accepted",
      "In Progress",
      "Submitted",
    ];

    if (!allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task status",
        allowedStatuses,
      });
    }

    const employeeId = await getEmployeeId(req.user);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not linked to an active employee record",
      });
    }

    if (
      status === "Submitted" &&
      !String(submittedWork || "").trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide your completed work before submitting",
      });
    }

    const task = await TrainingTask.findOne({
      _id: taskId,
      employee: employeeId,
    });

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found for this employee",
      });
    }

    const transitions = {
      Assigned: ["Accepted"],
      Accepted: ["In Progress"],
      "In Progress": ["Submitted"],
      "Revision Required": ["In Progress", "Submitted"],
    };

    const allowedNextStatuses = transitions[task.status] || [];

    if (!allowedNextStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Cannot change task from ${task.status} to ${status}`,
        currentStatus: task.status,
        allowedNextStatuses,
      });
    }

    task.status = status;

    if (status === "Submitted") {
      task.submittedWork = String(submittedWork).trim();
      task.submittedAt = new Date();
    }

    await task.save();

    const updatedTraining = task.training
      ? await syncTrainingProgress(task.training)
      : null;

    return res.status(200).json({
      success: true,
      message: "Task status updated successfully",
      task,
      trainingProgress: updatedTraining?.progress,
      trainingStatus: updatedTraining?.status,
    });
  } catch (error) {
    console.error("UPDATE TASK STATUS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to update task status",
      error: error.message,
    });
  }
};

// ==================================================
// 10. REVIEW TASK
// PATCH /api/trainings/tasks/:taskId/review
// ==================================================

exports.reviewTask = async (req, res) => {
  try {
    const { taskId } = req.params;

    const status =
      typeof req.body?.status === "string"
        ? req.body.status.trim()
        : req.body?.status;

    const feedback =
      typeof req.body?.feedback === "string"
        ? req.body.feedback.trim()
        : "";

    const score = req.body?.score;

    if (!isValidId(taskId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid task ID",
      });
    }

    const reviewStatuses = [
      "Completed",
      "Revision Required",
      "Rejected",
    ];

    if (!reviewStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid review status",
        reviewStatuses,
      });
    }

    if (
      score !== undefined &&
      (
        typeof score !== "number" ||
        !Number.isFinite(score) ||
        score < 0 ||
        score > 100
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Score must be a number between 0 and 100",
      });
    }

    const reviewerUserId = getUserId(req.user);

    if (!reviewerUserId) {
      return res.status(401).json({
        success: false,
        message: "Unable to identify the logged-in reviewer",
      });
    }

    const task = await TrainingTask.findById(taskId);

    if (!task) {
      return res.status(404).json({
        success: false,
        message: "Task not found",
      });
    }

    const trainingRecord = task.training
      ? await EmployeeTraining.findById(task.training)
      : null;

    if (task.training && !trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Training assignment not found",
      });
    }

    const canReview = trainingRecord
      ? await canManageTraining(req.user, trainingRecord)
      : await canAccessEmployee(req.user, task.employee);

    if (!canReview) {
      return res.status(403).json({
        success: false,
        message: "You cannot review this task",
      });
    }

    if (!["Submitted", "Under Review"].includes(task.status)) {
      return res.status(400).json({
        success: false,
        message: "Only submitted tasks can be reviewed",
        currentStatus: task.status,
      });
    }

    if (status === "Completed" && score === undefined) {
      return res.status(400).json({
        success: false,
        message: "Please provide a score for completed work",
      });
    }

    task.status = status;
    task.feedback = feedback;
    task.reviewedBy = reviewerUserId;
    task.reviewedAt = new Date();

    if (score !== undefined) {
      task.score = score;
    }

    await task.save();

    const updatedTraining = task.training
      ? await syncTrainingProgress(task.training)
      : null;

    const populatedTask = await TrainingTask.findById(task._id)
      .populate("assignedBy", "name email role")
      .populate("reviewedBy", "name email role");

    return res.status(200).json({
      success: true,
      message: "Task reviewed successfully",
      task: populatedTask,
      trainingProgress: updatedTraining?.progress,
      trainingStatus: updatedTraining?.status,
    });
  } catch (error) {
    console.error("REVIEW TASK ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to review task",
      error: error.message,
    });
  }
};

// ==================================================
// 11. SUBMIT DAILY REPORT
// POST /api/trainings/reports
// ==================================================

exports.submitDailyReport = async (req, res) => {
  try {
    const {
      training,
      reportDate,
      completedTasks,
      pendingTasks,
      description,
      challenges,
      workProgress,
    } = req.body || {};

    const employeeId = await getEmployeeId(req.user);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message: "Your account is not linked to an active employee record",
      });
    }

    if (!training || !description?.trim()) {
      return res.status(400).json({
        success: false,
        message: "Training and report description are required",
      });
    }

    if (!isValidId(training)) {
      return res.status(400).json({
        success: false,
        message: "Invalid training ID",
      });
    }

    if (
      workProgress !== undefined &&
      (
        typeof workProgress !== "number" ||
        !Number.isFinite(workProgress) ||
        workProgress < 0 ||
        workProgress > 100
      )
    ) {
      return res.status(400).json({
        success: false,
        message: "Work progress must be between 0 and 100",
      });
    }

    const trainingRecord = await EmployeeTraining.findOne({
      _id: training,
      employee: employeeId,
    });

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Your training assignment was not found",
      });
    }

    const completed = completedTasks || [];
    const pending = pendingTasks || [];

    if (!Array.isArray(completed) || !Array.isArray(pending)) {
      return res.status(400).json({
        success: false,
        message: "Completed tasks and pending tasks must be arrays",
      });
    }

    const allTaskIds = [...completed, ...pending];

    if (!allTaskIds.every(isValidId)) {
      return res.status(400).json({
        success: false,
        message: "One or more task IDs are invalid",
      });
    }

    const uniqueTaskIds = new Set(allTaskIds.map(String));

    if (uniqueTaskIds.size !== allTaskIds.length) {
      return res.status(400).json({
        success: false,
        message: "Duplicate task IDs are not allowed in a report",
      });
    }

    const ownedTasks = await TrainingTask.countDocuments({
      _id: { $in: allTaskIds },
      employee: employeeId,
      training,
    });

    if (ownedTasks !== uniqueTaskIds.size) {
      return res.status(400).json({
        success: false,
        message: "Reports can only include your own tasks from this training",
      });
    }

    const normalizedReportDate = new Date(reportDate || new Date());

    if (Number.isNaN(normalizedReportDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid report date",
      });
    }

    normalizedReportDate.setUTCHours(0, 0, 0, 0);

    const report = await DailyReport.create({
      employee: employeeId,
      training,
      reportDate: normalizedReportDate,
      completedTasks: completed,
      pendingTasks: pending,
      description: description.trim(),
      challenges: challenges || "",
      workProgress: workProgress ?? 0,
    });

    return res.status(201).json({
      success: true,
      message: "Daily report submitted successfully",
      report,
    });
  } catch (error) {
    console.error("SUBMIT DAILY REPORT ERROR:", error);

    return res.status(400).json({
      success: false,
      message:
        error.code === 11000
          ? "A report already exists for this employee, training and date"
          : error.message,
    });
  }
};

// ==================================================
// 12. GET DAILY REPORTS
// GET /api/trainings/reports/my
// GET /api/trainings/reports/employee/:employeeId
// ==================================================

exports.getDailyReports = async (req, res) => {
  try {
    const employeeId = await resolveEmployeeForRead(req);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message:
          req.user?.role === "trainee"
            ? "Your account is not linked to an active employee record"
            : "You cannot view this employee's reports",
      });
    }

    const reports = await DailyReport.find({
      employee: employeeId,
    })
      .populate("training")
      .populate("completedTasks")
      .populate("pendingTasks")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .populate({
        path: "reviewedBy",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .sort({ reportDate: -1 });

    return res.status(200).json({
      success: true,
      count: reports.length,
      reports,
    });
  } catch (error) {
    console.error("GET DAILY REPORTS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 13. REVIEW DAILY REPORT
// PATCH /api/trainings/reports/:reportId/review
// ==================================================

exports.reviewDailyReport = async (req, res) => {
  try {
    const { reportId } = req.params;
    const { status, reviewFeedback } = req.body || {};

    if (!isValidId(reportId)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report ID",
      });
    }

    if (!["Reviewed", "Revision Required"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid report review status",
      });
    }

    const reviewerEmployeeId = await getEmployeeId(req.user);

    if (!reviewerEmployeeId && !isAdmin(req.user)) {
      return res.status(403).json({
        success: false,
        message: "Your account is not linked to an active employee record",
      });
    }

    const report = await DailyReport.findById(reportId);

    if (!report) {
      return res.status(404).json({
        success: false,
        message: "Daily report not found",
      });
    }

    const trainingRecord = await EmployeeTraining.findById(
      report.training
    );

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Training assignment not found",
      });
    }

    if (!(await canManageTraining(req.user, trainingRecord))) {
      return res.status(403).json({
        success: false,
        message: "You cannot review this report",
      });
    }

    report.status = status;
    report.reviewFeedback = reviewFeedback || "";
    report.reviewedBy = reviewerEmployeeId || null;
    report.reviewedAt = new Date();

    await report.save();

    return res.status(200).json({
      success: true,
      message: "Daily report reviewed successfully",
      report,
    });
  } catch (error) {
    console.error("REVIEW DAILY REPORT ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 14. EVALUATE EMPLOYEE
// POST /api/trainings/evaluations
// ==================================================

exports.evaluateEmployee = async (req, res) => {
  try {
    const {
      employee,
      training,
      technicalScore,
      communicationScore,
      performanceScore,
      strengths,
      weaknesses,
      feedback,
      recommendation,
      evaluationDate,
    } = req.body || {};

    if (!employee || !training) {
      return res.status(400).json({
        success: false,
        message: "Employee and training are required",
      });
    }

    if (!isValidId(employee) || !isValidId(training)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee or training ID",
      });
    }

    const scores = {
      technicalScore,
      communicationScore,
      performanceScore,
    };

    for (const [field, value] of Object.entries(scores)) {
      if (
        value === undefined ||
        value === null ||
        value === "" ||
        !Number.isFinite(Number(value)) ||
        Number(value) < 0 ||
        Number(value) > 100
      ) {
        return res.status(400).json({
          success: false,
          message: `${field} must be a number between 0 and 100`,
        });
      }
    }

    const numericTechnicalScore = Number(technicalScore);
    const numericCommunicationScore = Number(communicationScore);
    const numericPerformanceScore = Number(performanceScore);

    const allowedRecommendations = [
      "Pass",
      "Fail",
      "Needs Improvement",
      "Eligible for Next Level",
    ];

    if (!allowedRecommendations.includes(recommendation)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid evaluation recommendation",
        allowedRecommendations,
      });
    }

    const trainingRecord = await EmployeeTraining.findOne({
      _id: training,
      employee,
    });

    if (!trainingRecord) {
      return res.status(404).json({
        success: false,
        message: "Employee training assignment not found",
      });
    }

    if (!(await canManageTraining(req.user, trainingRecord))) {
      return res.status(403).json({
        success: false,
        message: "You cannot evaluate this employee",
      });
    }

    const evaluatorUserId = getUserId(req.user);

    if (!evaluatorUserId) {
      return res.status(401).json({
        success: false,
        message: "Unable to identify logged-in evaluator",
      });
    }

    const overallScore = Math.round(
      (
        numericTechnicalScore +
        numericCommunicationScore +
        numericPerformanceScore
      ) / 3
    );

    const parsedEvaluationDate = evaluationDate
      ? new Date(evaluationDate)
      : new Date();

    if (Number.isNaN(parsedEvaluationDate.getTime())) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid evaluation date",
      });
    }

    const evaluation = await TrainingEvaluation.create({
      employee,
      training,
      evaluatedBy: evaluatorUserId,
      technicalScore: numericTechnicalScore,
      communicationScore: numericCommunicationScore,
      performanceScore: numericPerformanceScore,
      overallScore,
      strengths: String(strengths || "").trim(),
      weaknesses: String(weaknesses || "").trim(),
      feedback: String(feedback || "").trim(),
      recommendation,
      evaluationDate: parsedEvaluationDate,
    });

    const populatedEvaluation = await TrainingEvaluation.findById(
      evaluation._id
    )
      .populate("training")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .populate("evaluatedBy", "name email role");

    return res.status(201).json({
      success: true,
      message: "Employee evaluation submitted successfully",
      evaluation: populatedEvaluation,
    });
  } catch (error) {
    console.error("EVALUATE EMPLOYEE ERROR:", error);

    return res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// ==================================================
// 15. GET EMPLOYEE EVALUATIONS
// GET /api/trainings/evaluations/my
// GET /api/trainings/evaluations/employee/:employeeId
// ==================================================

exports.getEmployeeEvaluations = async (req, res) => {
  try {
    const employeeId = await resolveEmployeeForRead(req);

    if (!employeeId) {
      return res.status(403).json({
        success: false,
        message:
          req.user?.role === "trainee"
            ? "Your account is not linked to an active employee record"
            : "You cannot view this employee's evaluations",
      });
    }

    const evaluations = await TrainingEvaluation.find({
      employee: employeeId,
    })
      .populate("training")
      .populate({
        path: "employee",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .populate("evaluatedBy", "name email role")
      .sort({ evaluationDate: -1 });

    return res.status(200).json({
      success: true,
      count: evaluations.length,
      evaluations,
    });
  } catch (error) {
    console.error("GET EMPLOYEE EVALUATIONS ERROR:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
