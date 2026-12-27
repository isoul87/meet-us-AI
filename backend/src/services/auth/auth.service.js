const bcrypt = require("bcryptjs");
const { prisma } = require("../../config/database");
const {
  ValidationError,
  ConflictError,
  UnauthorizedError,
} = require("../../utils/errors.util");

const handleLogin = async (data) => {
  const { username, password } = data;

  if (!username || !password) {
    throw new ValidationError("Username dan password wajib diisi!");
  }

  const user = await prisma.user.findFirst({
    where: {
      OR: [{ username }, { email: username }],
      deleted_at: null,
    },
  });

  if (!user) {
    throw new UnauthorizedError("Username atau password salah!");
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);
  if (!isPasswordValid) {
    throw new UnauthorizedError("Username atau password salah!");
  }

  if (!user.is_verified && user.status === "INACTIVE") {
    throw new UnauthorizedError(
      "Akun Anda menunggu persetujuan Admin sebelum dapat masuk.",
    );
  }

  if (user.status !== "ACTIVE") {
    throw new UnauthorizedError("Akun dinonaktifkan oleh Admin.");
  }

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
};

const handleRegister = async (data) => {
  const {
    username,
    email,
    password,
    password_hash,
    full_name,
    nickname,
    phone_number,
    address,
  } = data;

  const cleanUsername = String(username || "").trim();
  const cleanEmail = String(email || "").trim().toLowerCase();
  const rawPassword = String(password || password_hash || "").trim();

  if (!cleanUsername || !cleanEmail || rawPassword.length < 6) {
    throw new ValidationError(
      "Username, email, dan password minimal 6 karakter wajib diisi.",
    );
  }

  const duplicateConditions = [
    { username: cleanUsername },
    { email: cleanEmail },
  ];
  if (phone_number) {
    duplicateConditions.push({ phone_number });
  }

  const isAlreadyUser = await prisma.user.findFirst({
    where: {
      OR: duplicateConditions,
    },
  });

  if (isAlreadyUser) {
    throw new ConflictError("Akun dengan username atau email tersebut sudah terdaftar.");
  }

  const defaultRole =
    (await prisma.role.findFirst({
      where: { code: "MEMBER", is_active: true },
    })) ||
    (await prisma.role.findFirst({
      where: { code: "GUEST", is_active: true },
    })) ||
    (await prisma.role.findFirst({
      where: { is_active: true },
      orderBy: { created_at: "asc" },
    }));

  if (!defaultRole) {
    throw new ValidationError("Role default belum tersedia di database.");
  }

  const hashedPassword = await bcrypt.hash(rawPassword, 10);

  const createdUser = await prisma.user.create({
    data: {
      username: cleanUsername,
      email: cleanEmail,
      full_name: full_name ? String(full_name).trim() : null,
      nickname: nickname ? String(nickname).trim() : null,
      password_hash: hashedPassword,
      phone_number: phone_number ? String(phone_number).trim() : null,
      address: address ? String(address).trim() : null,
      role_id: defaultRole.id,
      status: "INACTIVE",
      is_verified: false,
    },
  });

  const { password_hash: _, ...userWithoutPassword } = createdUser;
  return userWithoutPassword;
};

const handleDemoLogin = async (requestedRole = "LEAD") => {
  if (process.env.ENABLE_DEMO_LOGIN === "false") {
    throw new UnauthorizedError("Mode demo dinonaktifkan oleh server.");
  }

  const normalized = String(requestedRole || "LEAD").toUpperCase();
  const allowedCodes = new Set(["ADMIN", "LEAD"]);
  const targetCode = allowedCodes.has(normalized) ? normalized : "LEAD";

  const user = await prisma.user.findFirst({
    where: {
      role: { code: targetCode },
      status: "ACTIVE",
      deleted_at: null,
    },
    orderBy: { created_at: "asc" },
  });

  if (!user) {
    throw new UnauthorizedError(
      `Akun demo untuk role ${targetCode} belum tersedia. Jalankan seeder terlebih dahulu.`,
    );
  }

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
};

module.exports = { handleLogin, handleRegister, handleDemoLogin };
