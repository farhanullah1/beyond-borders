import "dotenv/config";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const demoPassword = process.env.DEMO_STUDENT_PASSWORD?.trim();
  if (!demoPassword) {
    throw new Error("DEMO_STUDENT_PASSWORD environment variable is required to run the seed script.");
  }

  const email = "ali.khan@example.com";
  const passwordHash = await argon2.hash(demoPassword, { type: argon2.argon2id });

  const user = await prisma.user.upsert({
    where: { email },
    update: {
      full_name: "Ali Khan",
      password_hash: passwordHash,
    },
    create: {
      full_name: "Ali Khan",
      email,
      password_hash: passwordHash,
    },
  });

  await prisma.studentProfile.upsert({
    where: { user_id: user.id },
    update: {
      nationality: "Pakistan",
      current_country: "Pakistan",
      current_degree: "Bachelor's",
      previous_qualification: "BS Computer Science - FAST-NUCES",
      score_type: "cgpa",
      score_scale: 4.0,
      score_value: 3.65,
      field_of_study: "Computer Science",
      graduation_year: 2025,
      english_test: "IELTS",
      english_score: 7.5,
      preferred_destination: "Germany",
      budget_amount: 12000,
      budget_currency: "USD",
    },
    create: {
      user_id: user.id,
      nationality: "Pakistan",
      current_country: "Pakistan",
      current_degree: "Bachelor's",
      previous_qualification: "BS Computer Science - FAST-NUCES",
      score_type: "cgpa",
      score_scale: 4.0,
      score_value: 3.65,
      field_of_study: "Computer Science",
      graduation_year: 2025,
      english_test: "IELTS",
      english_score: 7.5,
      preferred_destination: "Germany",
      budget_amount: 12000,
      budget_currency: "USD",
    },
  });

  console.log("Seeded demo student: ali.khan@example.com");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
