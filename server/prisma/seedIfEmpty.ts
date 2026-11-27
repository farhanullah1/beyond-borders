// Runs on every deploy: loads the starting data only if the database is still empty,
// so redeploying never overwrites what admins have edited in the console.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { spawnSync } from "node:child_process";

const prisma = new PrismaClient();
const countries = await prisma.country.count();
await prisma.$disconnect();

if (countries > 0) {
  console.log(`Database already has data (${countries} countries) - not seeding.`);
} else {
  console.log("Empty database - loading starting data...");
  const result = spawnSync("npx", ["tsx", "prisma/seed.ts"], { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
