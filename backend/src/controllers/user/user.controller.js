/** @format */

const userService = require("../../services/user/user.service");
const { sendSuccess, sendPaginated } = require("../../utils/response.util");
const { asyncHandler } = require("../../middleware/asyncHandler.middleware");

const getUsers = asyncHandler(async (req, res) => {
  const page = parseInt(req.query.page, 10) || 1;
  const limit = parseInt(req.query.limit, 10) || 10;
  const search = req.query.search || "";
  const status = req.query.status || undefined;
  const pendingOnly = req.query.pendingOnly === "true";

  const { users, total } = await userService.findAllUsers({
    page,
    limit,
    search,
    status,
    pendingOnly,
  });

  return sendPaginated(res, {
    data: users,
    total,
    page,
    limit,
    message: "Daftar pegawai berhasil diambil",
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.findUserById(req.params.id);

  return sendSuccess(res, {
    data: user,
    message: "Detail pegawai berhasil diambil",
  });
});

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser(req.body);

  return sendSuccess(res, {
    data: user,
    message: "Akun pegawai berhasil dibuat",
    statusCode: 201,
  });
});

const updateUser = asyncHandler(async (req, res) => {
  const user = await userService.updateUser(req.params.id, req.body);

  return sendSuccess(res, {
    data: user,
    message: "Data pegawai berhasil diperbarui",
  });
});

const approveUser = asyncHandler(async (req, res) => {
  const user = await userService.approveUser(req.params.id, {
    role_id: req.body?.role_id,
  });

  return sendSuccess(res, {
    data: user,
    message: "Akun pegawai disetujui dan sudah aktif",
  });
});

const deleteUser = asyncHandler(async (req, res) => {
  await userService.softDeleteUser(req.params.id, req.user?.id);

  return sendSuccess(res, {
    message: "Akun pegawai berhasil dihapus",
  });
});

module.exports = {
  getUsers,
  getUserById,
  createUser,
  updateUser,
  approveUser,
  deleteUser,
};
