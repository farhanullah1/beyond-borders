// Makes an existing account an admin, straight in the database.
// Usage (in the server folder):  npx tsx scripts/make-admin.ts someone@example.com
// The person must log out and log in again afterwards. The change is written to the audit log.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const email = (process.argv[2] || "").trim().toLowerCase();
if (!email.includes("@")) {
  console.error("Give the account's email, for example:\n  npx tsx scripts/make-admin.ts someone@example.com");
  process.exit(1);
}

const prisma = new PrismaClient();
try {
  const user = await prisma.user.findUnique({ where: { email }, select: { id: true, role: true } });
  if (!user) {
    console.error(`No account with the email ${email}. Sign up with it first.`);
    process.exit(1);
  }
  if (user.role === "admin") {
    console.log(`${email} is already an admin. Log out and log in again on the website.`);
  } else {
    await prisma.user.update({ where: { id: user.id }, data: { role: "admin", is_suspended: false } });
    await prisma.auditLog.create({
      data: {
        action: "admin.role_changed",
        actor_email: "make-admin script",
        target_type: "user",
        target_id: String(user.id),
        details: { email, from: user.role, to: "admin", via: "scripts/make-admin.ts" },
      },
    });
    console.log(`Done: ${email} is now an admin. Log out and log in again on the website.`);
  }
} finally {
  await prisma.$disconnect();
}
