/** @format */

require("dotenv/config");
const { PrismaClient } = require("../src/generated/prisma");
const { PrismaPg } = require("@prisma/adapter-pg");

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});

const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("🌱 Starting database seeding...");

  // 1. Seed Roles
  const adminRole = await prisma.role.upsert({
    where: { code: "ADMIN" },
    update: {
      name: "Administrator",
      is_active: true,
    },
    create: {
      name: "Administrator",
      code: "ADMIN",
      is_active: true,
    },
  });

  const memberRole = await prisma.role.upsert({
    where: { code: "MEMBER" },
    update: {
      name: "Team Member",
      is_active: true,
    },
    create: {
      name: "Team Member",
      code: "MEMBER",
      is_active: true,
    },
  });

  const leadRole = await prisma.role.upsert({
    where: { code: "LEAD" },
    update: {
      name: "Project Lead",
      is_active: true,
    },
    create: {
      name: "Project Lead",
      code: "LEAD",
      is_active: true,
    },
  });

  const guestRole = await prisma.role.upsert({
    where: { code: "GUEST" },
    update: {
      name: "Guest",
      is_active: true,
    },
    create: {
      name: "Guest",
      code: "GUEST",
      is_active: true,
    },
  });

  console.log("✅ Roles seeded:", {
    admin: adminRole.name,
    member: memberRole.name,
    lead: leadRole.name,
    guest: guestRole.name,
  });

  // 2. Seed Default User
  const defaultUser = await prisma.user.upsert({
    where: { email: "admin@junai.local" },
    update: {
      role_id: adminRole.id,
      status: "ACTIVE",
      is_verified: true,
      deleted_at: null,
    },
    create: {
      username: "admin_junai",
      email: "admin@junai.local",
      password_hash: "$2b$10$e8w.dummyhashforinitializationpurposeonly",
      role_id: adminRole.id,
      status: "ACTIVE",
      is_verified: true,
    },
  });

  console.log("✅ Default user seeded:", defaultUser.username, "(ID:", defaultUser.id, ")");

  const demoPmUser = await prisma.user.upsert({
    where: { email: "lead@junai.local" },
    update: {
      username: "lead_junai",
      full_name: "Demo Project Manager",
      role_id: adminRole.id,
      status: "ACTIVE",
      is_verified: true,
      deleted_at: null,
    },
    create: {
      username: "lead_junai",
      full_name: "Demo Project Manager",
      email: "lead@junai.local",
      password_hash: "$2b$10$e8w.dummyhashforinitializationpurposeonly",
      role_id: adminRole.id,
      status: "ACTIVE",
      is_verified: true,
    },
  });

  console.log("✅ Demo PM seeded:", demoPmUser.username);

  // 3. Seed Sample Reminder
  let sampleReminder = await prisma.reminder.findFirst({
    where: {
      title: "Weekly Sprint Kick Off",
      type: "KICK_OFF",
      user_id: defaultUser.id,
      is_deleted: false,
    },
  });

  if (!sampleReminder) {
    sampleReminder = await prisma.reminder.create({
      data: {
        title: "Weekly Sprint Kick Off",
        timeline_activity: new Date(Date.now() + 60 * 60 * 1000),
        type: "KICK_OFF",
        user_id: defaultUser.id,
      },
    });
  }

  console.log("✅ Sample reminder seeded:", sampleReminder.title);

  console.log("🎉 Seeding completed successfully!");
}

main()
  .catch((e) => {
    console.error("❌ Error seeding database:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
