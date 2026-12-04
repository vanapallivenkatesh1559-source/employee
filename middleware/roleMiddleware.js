
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const userRole = String(req.user.role || "")
        .trim()
        .toLowerCase();

      const normalizedAllowedRoles = allowedRoles.map((role) =>
        String(role).trim().toLowerCase()
      );

      console.log("ROLE AUTHORIZATION CHECK:", {
        userId: req.user._id,
        userRole,
        allowedRoles: normalizedAllowedRoles,
      });

      if (!normalizedAllowedRoles.includes(userRole)) {
        return res.status(403).json({
          success: false,
          message: "You do not have permission",
          userRole,
          allowedRoles: normalizedAllowedRoles,
        });
      }

      next();
    } catch (error) {
      console.error("Role Middleware Error:", error);

      return res.status(500).json({
        success: false,
        message: "Role authorization failed",
      });
    }
  };
};

module.exports = { authorizeRoles };
