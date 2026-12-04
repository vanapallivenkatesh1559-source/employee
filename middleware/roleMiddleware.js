
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      // Check authentication
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      // Check allowed roles
      if (!allowedRoles.includes(req.user.role)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission",
          userRole: req.user.role,
          allowedRoles,
        });
      }

      // User has permission
      return next();

    } catch (error) {
      console.error("Role Middleware Error:", error);

      return res.status(500).json({
        success: false,
        message: "Role authorization failed",
      });
    }
  };
};

// Named export
module.exports = { authorizeRoles };
