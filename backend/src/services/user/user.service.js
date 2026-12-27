/** @format */

const bcrypt = require("bcryptjs");
const { prisma } = require("../../config/database");
const {
  NotFoundError,
  ConflictError,
  ValidationError,
} = require("../../utils/errors.util");

const STATUS_MAP = {
  ACTIVE: "ACTIVE",
  INACTIVE: "INACTIVE",
  SUSPENDED: "SUSPENDED",
};

const omitPassword = (user) => {
  if (!user) return user;
  const { password_hash, ...safeUser } = user;
  return safeUser;
};

const normalizeStatus = (value) => {
  if (!value) return undefined;
  const normalized = String(value).trim().toUpperCase();
  return STATUS_MAP[normalized];
};

const resolveRoleId = async (roleInput) => {
  if (!roleInput) {
    const memberRole = await prisma.role.findFirst({
      where: {
        is_active: true,
        code: { in: ["MEMBER", "GUEST"] },
      },
      orderBy: { created_at: "asc" },
    });
    const fallbackRole =
      memberRole ||
      (await prisma.role.findFirst({
        where: { is_active: true },
        orderBy: { created_at: "asc" },
      }));

    if (!fallbackRole) {
      throw new ValidationError(
        "Tidak ada role aktif di database. Jalankan seed database terlebih dahulu.",
      );
    }
    return fallbackRole.id;
  }

  let role = await prisma.role.findUnique({
    where: { id: String(roleInput) },
  });

  if (!role) {
    role = await prisma.role.findFirst({
      where: {
        OR: [
          { code: { equals: String(roleInput), mode: "insensitive" } },
          { name: { equals: String(roleInput), mode: "insensitive" } },
        ],
      },
    });
  }

  if (!role) {
    throw new ValidationError(`Role '${roleInput}' tidak ditemukan.`);
  }

  return role.id;
};

const findAllUsers = async ({
  page = 1,
  limit = 10,
  search = "",
  status,
  pendingOnly = false,
}) => {
  const skip = (page - 1) * limit;
  const normalizedStatus = normalizeStatus(status);

  const where = {
    deleted_at: null,
    ...(pendingOnly
      ? {
          OR: [{ is_verified: false }, { status: "INACTIVE" }],
        }
      : normalizedStatus
        ? { status: normalizedStatus }
        : {}),
    ...(search && {
      AND: [
        {
          OR: [
            { username: { contains: search, mode: "insensitive" } },
            { email: { contains: search, mode: "insensitive" } },
            { full_name: { contains: search, mode: "insensitive" } },
            { nickname: { contains: search, mode: "insensitive" } },
          ],
        },
      ],
    }),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      skip,
      take: limit,
      include: { role: true },
      orderBy: [{ is_verified: "asc" }, { created_at: "desc" }],
    }),
    prisma.user.count({ where }),
  ]);

  return { users: users.map(omitPassword), total };
};

const findUserById = async (id) => {
  const user = await prisma.user.findUnique({
    where: { id: String(id) },
    include: { role: true },
  });

  if (!user || user.deleted_at) {
    throw new NotFoundError("User");
  }

  return omitPassword(user);
};

const createUser = async (data) => {
  const username = String(data.username || "").trim();
  const email = String(data.email || "").trim().toLowerCase();
  const rawPassword = String(data.password || data.password_hash || "").trim();

  if (!username || !email) {
    throw new ValidationError("Username dan email wajib diisi.");
  }

  if (rawPassword.length < 6) {
    throw new ValidationError("Password minimal 6 karakter.");
  }

  const role_id = await resolveRoleId(data.role_id);

  const existing = await prisma.user.findFirst({
    where: {
      OR: [{ email }, { username }],
    },
  });

  if (existing) {
    throw new ConflictError("Email atau username sudah terdaftar.");
  }

  const hashedPassword = await bcrypt.hash(rawPassword, 10);
  const status = normalizeStatus(data.status) || "ACTIVE";
  const is_verified =
    typeof data.is_verified === "boolean"
      ? data.is_verified
      : status === "ACTIVE";

  const created = await prisma.user.create({
    data: {
      username,
      email,
      password_hash: hashedPassword,
      full_name: data.full_name ? String(data.full_name).trim() : null,
      nickname: data.nickname ? String(data.nickname).trim() : null,
      discord_id: data.discord_id ? String(data.discord_id).trim() : null,
      phone_number: data.phone_number ? String(data.phone_number).trim() : null,
      address: data.address ? String(data.address).trim() : null,
      role_id,
      status,
      is_verified,
    },
    include: { role: true },
  });

  return omitPassword(created);
};

const updateUser = async (id, data) => {
  const current = await findUserById(id);
  const updateData = {};

  if (data.username !== undefined) {
    const username = String(data.username).trim();
    if (!username) {
      throw new ValidationError("Username tidak boleh kosong.");
    }
    if (username !== current.username) {
      const dup = await prisma.user.findFirst({
        where: { username, id: { not: String(id) } },
      });
      if (dup) throw new ConflictError("Username sudah digunakan.");
    }
    updateData.username = username;
  }

  if (data.email !== undefined) {
    const email = String(data.email).trim().toLowerCase();
    if (!email) {
      throw new ValidationError("Email tidak boleh kosong.");
    }
    if (email !== current.email) {
      const dup = await prisma.user.findFirst({
        where: { email, id: { not: String(id) } },
      });
      if (dup) throw new ConflictError("Email sudah digunakan.");
    }
    updateData.email = email;
  }

  if (data.full_name !== undefined) {
    updateData.full_name = data.full_name ? String(data.full_name).trim() : null;
  }

  if (data.nickname !== undefined) {
    updateData.nickname = data.nickname ? String(data.nickname).trim() : null;
  }

  if (data.discord_id !== undefined) {
    updateData.discord_id = data.discord_id
      ? String(data.discord_id).trim()
      : null;
  }

  if (data.phone_number !== undefined) {
    updateData.phone_number = data.phone_number
      ? String(data.phone_number).trim()
      : null;
  }

  if (data.address !== undefined) {
    updateData.address = data.address ? String(data.address).trim() : null;
  }

  if (data.role_id !== undefined && data.role_id !== "") {
    updateData.role_id = await resolveRoleId(data.role_id);
  }

  if (data.status !== undefined) {
    const normalizedStatus = normalizeStatus(data.status);
    if (!normalizedStatus) {
      throw new ValidationError("Status akun tidak valid.");
    }
    updateData.status = normalizedStatus;
  }

  if (typeof data.is_verified === "boolean") {
    updateData.is_verified = data.is_verified;
  }

  const rawPassword = String(data.password || "").trim();
  if (rawPassword) {
    if (rawPassword.length < 6) {
      throw new ValidationError("Password baru minimal 6 karakter.");
    }
    updateData.password_hash = await bcrypt.hash(rawPassword, 10);
  }

  const updated = await prisma.user.update({
    where: { id: String(id) },
    data: updateData,
    include: { role: true },
  });

  return omitPassword(updated);
};

const approveUser = async (id, { role_id } = {}) => {
  await findUserById(id);

  const updateData = {
    status: "ACTIVE",
    is_verified: true,
  };

  if (role_id) {
    updateData.role_id = await resolveRoleId(role_id);
  }

  const updated = await prisma.user.update({
    where: { id: String(id) },
    data: updateData,
    include: { role: true },
  });

  return omitPassword(updated);
};

const softDeleteUser = async (id, actorUserId) => {
  if (actorUserId && String(id) === String(actorUserId)) {
    throw new ValidationError("Akun yang sedang digunakan tidak dapat dihapus.");
  }

  await findUserById(id);

  return prisma.user.update({
    where: { id: String(id) },
    data: { deleted_at: new Date(), status: "INACTIVE" },
  });
};

module.exports = {
  findAllUsers,
  findUserById,
  createUser,
  updateUser,
  approveUser,
  softDeleteUser,
};
