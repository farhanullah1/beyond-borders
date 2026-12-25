// Runs on every deploy (see package.json start:prod): adds starter records from prisma/data that
// the database doesn't have yet, once each. Never edits existing records and never stops the
// site from starting.
import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { syncContent } from "../src/services/contentSync.js";

const here = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => JSON.parse(readFileSync(join(here, "data", name), "utf8"));
const prisma = new PrismaClient();

try {
  const result = await syncContent(prisma, {
    countries: read("countries.json"),
    universities: read("universities.json"),
    scholarships: read("scholarships.json"),
    visaGuides: read("visa_guides.json"),
    guides: read("guides.json"),
    professors: read("professors.json"),
    professorFixes: read("professor_fixes.json"),
  });
  const total = Object.values(result.added).reduce((a, b) => a + b, 0);
  console.log(total ? `Starter data: added ${JSON.stringify(result.added)}.` : "Starter data: nothing new to add.");
} catch (err) {
  console.error("Starter data sync failed (the site will still start):", (err as Error).message);
} finally {
  await prisma.$disconnect();
}
