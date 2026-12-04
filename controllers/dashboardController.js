
const Employee = require("../models/Employee");
const User = require("../models/User");

const getDashboardStats = async (req, res) => {
  try {
    const [
      totalEmployees,
      activeEmployees,
      teamLeads
    ] = await Promise.all([
      Employee.countDocuments(),
      Employee.countDocuments({ employmentStatus: "active" }),
      User.countDocuments({
        role: "team_lead",
        isActive: true
      })
    ]);

    return res.status(200).json({
      success: true,
      stats: {
        totalEmployees,
        activeEmployees,
        teamLeads
      }
    });
  } catch (error) {
    console.error("Dashboard stats error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to load dashboard statistics"
    });
  }
};

module.exports = { getDashboardStats };
