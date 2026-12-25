const { prisma } = require("../config/database");
const { sendError } = require("../utils/response.util");

const requireWorkspaceManager = async (req, res, next) => {
  try {
    const roleId = req.user?.role;
    const role = roleId
      ? await prisma.role.findUnique({
          where: { id: String(roleId) },
          select: { code: true },
        })
      : null;
    const roleCode = role?.code?.trim().toUpperCase();
    const allowedRoles = new Set(["SUPER_ADMIN", "ADMIN", "LEAD"]);

    if (!roleCode || !allowedRoles.has(roleCode)) {
      return sendError(res, {
        message: "Role Anda tidak diizinkan melakukan aksi ini.",
        statusCode: 403,
      });
    }

    return next();
  } catch (error) {
    return next(error);
  }
};

module.exports = { requireWorkspaceManager };
