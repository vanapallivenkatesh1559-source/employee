
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Employee = require("../models/Employee");

// ==========================================
// GENERATE JWT TOKEN
// ==========================================

const generateToken = (user, employeeId = null) => {
  if (!process.env.JWT_SECRET) {
    throw new Error("JWT_SECRET is not configured");
  }

  return jwt.sign(
    {
      id: user._id.toString(),
      role: user.role,
      employeeId: employeeId ? employeeId.toString() : null,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: process.env.JWT_EXPIRES_IN || "1d",
      algorithm: "HS256",
    }
  );
};

// ==========================================
// POST /api/auth/login
// ==========================================

exports.login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // Validate input
    if (
      !email ||
      typeof email !== "string" ||
      !password ||
      typeof password !== "string"
    ) {
      return res.status(400).json({
        success: false,
        message: "Valid email and password are required",
      });
    }

    // Find user
    const user = await User.findOne({
      email: email.toLowerCase().trim(),
    }).select("+password");

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Verify password
    const isPasswordValid = await user.comparePassword(password);

    if (!isPasswordValid) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
    }

    // Check account status
    if (!user.isActive) {
      return res.status(403).json({
        success: false,
        message: "Your account is inactive",
      });
    }

    // Find employee profile linked to this user
    const employee = await Employee.findOne({
      user: user._id,
    }).select("_id employeeCode employmentStatus");

    // Generate token with employee ID
    const token = generateToken(
      user,
      employee ? employee._id : null
    );

    return res.status(200).json({
      success: true,
      message: "Login successful",

      token,

      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        employeeId: employee ? employee._id : null,
        employeeCode: employee ? employee.employeeCode : null,
        employmentStatus: employee
          ? employee.employmentStatus
          : null,
      },
    });
  } catch (error) {
    console.error("Login Error:", error);

    return res.status(500).json({
      success: false,
      message: "Login failed",
    });
  }
};

// ==========================================
// GET /api/auth/profile
// ==========================================

exports.getProfile = async (req, res) => {
  try {
    const userId = req.user?._id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Authentication required",
      });
    }

    const user = await User.findById(userId).select("-password");

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found",
      });
    }

    // Find linked employee profile
    const employee = await Employee.findOne({
      user: user._id,
    }).select("_id employeeCode department designation phone joiningDate teamLead employmentStatus");

    return res.status(200).json({
      success: true,
      user: {
        id: user._id,
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        employeeId: employee ? employee._id : null,
      },
      employee: employee || null,
    });
  } catch (error) {
    console.error("Profile Error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to fetch profile",
    });
  }
};
