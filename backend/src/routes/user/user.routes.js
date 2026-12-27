/** @format */

const express = require("express");
const router = express.Router();
const userController = require("../../controllers/user/user.controller");
const { authMiddleware } = require("../../middleware/auth.middleware");
const {
  requireWorkspaceManager,
} = require("../../middleware/requireWorkspaceManager.middleware");

router.get("/", authMiddleware, userController.getUsers);
router.get("/:id", authMiddleware, userController.getUserById);
router.post("/", authMiddleware, requireWorkspaceManager, userController.createUser);
router.put("/:id", authMiddleware, requireWorkspaceManager, userController.updateUser);
router.patch(
  "/:id/approve",
  authMiddleware,
  requireWorkspaceManager,
  userController.approveUser,
);
router.delete(
  "/:id",
  authMiddleware,
  requireWorkspaceManager,
  userController.deleteUser,
);

module.exports = router;
