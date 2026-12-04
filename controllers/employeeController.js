
const Employee = require("../models/Employee");
const User = require("../models/User");

// =====================================
// 1. CREATE NEW EMPLOYEE
// =====================================
exports.createEmployee = async (req, res) => {
  let createdUser = null;

  try {
    const {
      employeeCode,
      name,
      email,
      password,
      phone,
      department,
      designation,
      joiningDate,
      teamLead,
      role,
    } = req.body;

    // Validate required fields
    if (
      !employeeCode ||
      !name ||
      !email ||
      !password ||
      !phone ||
      !department ||
      !designation ||
      !joiningDate
    ) {
      return res.status(400).json({
        success: false,
        message: "Please fill all required fields",
      });
    }

    if (password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must contain at least 8 characters",
      });
    }

    // Check duplicate email
    const existingUser = await User.findOne({
      email: email.toLowerCase().trim(),
    });

    if (existingUser) {
      return res.status(409).json({
        success: false,
        message: "Email already exists",
      });
    }

    // Check duplicate employee code
    const existingEmployee = await Employee.findOne({
      employeeCode: employeeCode.toUpperCase().trim(),
    });

    if (existingEmployee) {
      return res.status(409).json({
        success: false,
        message: "Employee ID already exists",
      });
    }

    // Only allow employee-level roles
    const assignedRole = role || "trainee";

    if (!["trainee", "team_lead"].includes(assignedRole)) {
      return res.status(400).json({
        success: false,
        message: "Invalid employee role",
      });
    }

    // Validate team lead if supplied
    if (teamLead) {
      const lead = await Employee.findById(teamLead);

      if (!lead) {
        return res.status(400).json({
          success: false,
          message: "Team lead not found",
        });
      }
    }

    // Create user login account
    createdUser = await User.create({
      name: name.trim(),
      email: email.toLowerCase().trim(),
      password,
      role: assignedRole,
    });

    // Create employee record
    const employee = await Employee.create({
      employeeCode: employeeCode.toUpperCase().trim(),
      user: createdUser._id,
      phone,
      department,
      designation,
      joiningDate,
      teamLead: teamLead || null,
    });

    // Connect employee record to user
    createdUser.employeeId = employee._id;
    await createdUser.save();

    const result = await Employee.findById(employee._id)
      .populate("user", "name email role isActive")
      .populate({
        path: "teamLead",
        populate: {
          path: "user",
          select: "name email",
        },
      });

    return res.status(201).json({
      success: true,
      message: "Employee created successfully",
      employee: result,
    });

  } catch (error) {
    // Remove user if employee creation failed
    if (createdUser) {
      await User.findByIdAndDelete(createdUser._id);
    }

    console.error("Create Employee Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// =====================================
// 2. GET ALL EMPLOYEES
// =====================================
exports.getEmployees = async (req, res) => {
  try {
    const filter = {};

    // Team lead can view their own team
    if (req.user.role === "team_lead") {
      const leadEmployee = await Employee.findOne({
        user: req.user._id,
      });

      if (!leadEmployee) {
        return res.json({
          success: true,
          count: 0,
          employees: [],
        });
      }

      filter.teamLead = leadEmployee._id;
    }

    const employees = await Employee.find(filter)
      .populate("user", "name email role isActive")
      .populate({
        path: "teamLead",
        populate: {
          path: "user",
          select: "name email",
        },
      })
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: employees.length,
      employees,
    });

  } catch (error) {
    console.error("Get Employees Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// =====================================
// 3. GET EMPLOYEE BY ID
// =====================================
exports.getEmployeeById = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id)
      .populate("user", "name email role isActive")
      .populate({
        path: "teamLead",
        populate: {
          path: "user",
          select: "name email",
        },
      });

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    // Trainee can only view own record
    if (
      req.user.role === "trainee" &&
      String(employee.user?._id) !== String(req.user._id)
    ) {
      return res.status(403).json({
        success: false,
        message: "You cannot view another employee's record",
      });
    }

    // Team lead can only view their team
    if (req.user.role === "team_lead") {
      const leadEmployee = await Employee.findOne({
        user: req.user._id,
      });

      if (
        !leadEmployee ||
        String(employee.teamLead?._id) !== String(leadEmployee._id)
      ) {
        return res.status(403).json({
          success: false,
          message: "You cannot view this employee",
        });
      }
    }

    return res.status(200).json({
      success: true,
      employee,
    });

  } catch (error) {
    console.error("Get Employee Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// =====================================
// 4. UPDATE EMPLOYEE
// =====================================
exports.updateEmployee = async (req, res) => {
  try {
    const {
      employeeCode,
      name,
      email,
      phone,
      department,
      designation,
      joiningDate,
      teamLead,
      employmentStatus,
    } = req.body;

    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    // Update employee code
    if (employeeCode !== undefined) {
      const normalizedCode = employeeCode.toUpperCase().trim();

      const duplicateCode = await Employee.findOne({
        employeeCode: normalizedCode,
        _id: { $ne: employee._id },
      });

      if (duplicateCode) {
        return res.status(409).json({
          success: false,
          message: "Employee ID already exists",
        });
      }

      employee.employeeCode = normalizedCode;
    }

    // Validate new team lead
    if (teamLead !== undefined) {
      if (teamLead) {
        const lead = await Employee.findById(teamLead);

        if (!lead) {
          return res.status(400).json({
            success: false,
            message: "Team lead not found",
          });
        }
      }

      employee.teamLead = teamLead || null;
    }

    // Update employee details
    if (phone !== undefined) employee.phone = phone;
    if (department !== undefined) employee.department = department;
    if (designation !== undefined) employee.designation = designation;
    if (joiningDate !== undefined) employee.joiningDate = joiningDate;

    if (employmentStatus !== undefined) {
      if (!["active", "inactive", "on_leave"].includes(employmentStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid employment status",
        });
      }

      employee.employmentStatus = employmentStatus;
    }

    // Update linked user details
    if (name !== undefined || email !== undefined) {
      const user = await User.findById(employee.user);

      if (!user) {
        return res.status(404).json({
          success: false,
          message: "Linked user account not found",
        });
      }

      if (name !== undefined) {
        user.name = name.trim();
      }

      if (email !== undefined) {
        const normalizedEmail = email.toLowerCase().trim();

        const duplicateEmail = await User.findOne({
          email: normalizedEmail,
          _id: { $ne: user._id },
        });

        if (duplicateEmail) {
          return res.status(409).json({
            success: false,
            message: "Email already exists",
          });
        }

        user.email = normalizedEmail;
      }

      await user.save();
    }

    await employee.save();

    const updatedEmployee = await Employee.findById(employee._id)
      .populate("user", "name email role isActive")
      .populate({
        path: "teamLead",
        populate: {
          path: "user",
          select: "name email",
        },
      });

    return res.status(200).json({
      success: true,
      message: "Employee updated successfully",
      employee: updatedEmployee,
    });

  } catch (error) {
    console.error("Update Employee Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};


// =====================================
// 5. DEACTIVATE EMPLOYEE
// =====================================
exports.deactivateEmployee = async (req, res) => {
  try {
    const employee = await Employee.findById(req.params.id);

    if (!employee) {
      return res.status(404).json({
        success: false,
        message: "Employee not found",
      });
    }

    employee.employmentStatus = "inactive";
    await employee.save();

    await User.findByIdAndUpdate(employee.user, {
      isActive: false,
    });

    return res.status(200).json({
      success: true,
      message: "Employee deactivated successfully",
    });

  } catch (error) {
    console.error("Deactivate Employee Error:", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
};
