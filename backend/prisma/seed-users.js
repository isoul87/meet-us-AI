require("dotenv/config");
const bcrypt = require("bcryptjs");
const { PrismaClient } = require("../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");

const ROLES = [
  { code: "ADMIN", name: "Admin" },
  { code: "LEAD", name: "Project Manager" },
  { code: "MEMBER", name: "Employee" },
  { code: "GUEST", name: "Guest" },
];

const getArg = (key) => {
  const index = process.argv.indexOf(`--${key}`);
  return index > -1 ? process.argv[index + 1] : undefined;
};

const password = getArg("password") || process.env.SEED_PASSWORD;
const domain = getArg("domain") || process.env.SEED_EMAIL_DOMAIN || "gmail.com";

if (!password) {
  console.error("Password wajib. Pakai --password atau env SEED_PASSWORD.");
  process.exit(1);
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

async function main() {
  const passwordHash = await bcrypt.hash(password, 10);

  for (const { code, name } of ROLES) {
    const role = await prisma.role.upsert({
      where: { code },
      update: { name, is_active: true },
      create: { code, name, is_active: true },
    });

    const username = code.toLowerCase();
    const email = `${username}@${domain}`;

    await prisma.user.upsert({
      where: { email },
      update: {
        username,
        password_hash: passwordHash,
        role_id: role.id,
        status: "ACTIVE",
        is_verified: true,
        deleted_at: null,
      },
      create: {
        username,
        email,
        password_hash: passwordHash,
        role_id: role.id,
        status: "ACTIVE",
        is_verified: true,
      },
    });

    console.log(`${code}: ${email}`);
  }
}

main()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
