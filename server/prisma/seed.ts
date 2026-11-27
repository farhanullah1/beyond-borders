import "dotenv/config";
import argon2 from "argon2";
import { PrismaClient } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const prisma = new PrismaClient();

async function main() {
  const demoPassword = process.env.DEMO_STUDENT_PASSWORD?.trim();
  let demoUserId: number | null = null;
  if (demoPassword) {
    demoUserId = (await seedDemoStudent(demoPassword)).id;
  } else if (process.env.NODE_ENV === "production") {
    console.log("No DEMO_STUDENT_PASSWORD set: skipping the demo student (normal for a live site).");
  } else {
    throw new Error("DEMO_STUDENT_PASSWORD environment variable is required to run the seed script.");
  }

  await seedCountries();
  await seedUniversities();
  await seedScholarships();
  await seedDemoProfessors();
  await seedGuides();
  if (demoUserId) await seedDemoApplications(demoUserId);
  await seedVisaGuides();
  await seedCommunityStarters();
}

// Module 2: the five launch destinations. Safe to run repeatedly.
// Every country is stored as "Needs rechecking" with no verified date: the figures must be
// confirmed against the official sources before anyone marks them verified.
interface CountrySeed {
  name: string;
  intakes: Array<Record<string, string>>;
  [key: string]: unknown;
}

async function seedDemoStudent(demoPassword: string) {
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

  return user;
}

async function seedCountries() {
  const here = dirname(fileURLToPath(import.meta.url));
  const countries: CountrySeed[] = JSON.parse(
    readFileSync(join(here, "data", "countries.json"), "utf8")
  );
  const reviewDate = new Date();
  reviewDate.setDate(reviewDate.getDate() + 90);

  for (const raw of countries) {
    const { intakes, ...fields } = raw;
    const data = {
      ...fields,
      verification_status: "Needs rechecking",
      last_verified_at: null,
      next_review_date: reviewDate,
    } as never;

    const country = await prisma.country.upsert({
      where: { name: raw.name },
      update: data,
      create: data,
    });
    await prisma.countryIntake.deleteMany({ where: { country_id: country.id } });
    await prisma.countryIntake.createMany({
      data: intakes.map((intake, i) => ({ ...intake, country_id: country.id, display_order: i + 1 })) as never,
    });
  }
  console.log(`Seeded ${countries.length} countries (all marked "Needs rechecking").`);
}

// Module 3: universities. Logos are left empty on purpose: the UI shows initials instead of
// hot-linking third-party logo images.
interface UniversitySeed {
  name: string;
  country: string;
  city: string | null;
  official_website: string | null;
}

async function seedUniversities() {
  const here = dirname(fileURLToPath(import.meta.url));
  const universities: UniversitySeed[] = JSON.parse(
    readFileSync(join(here, "data", "universities.json"), "utf8")
  );
  for (const u of universities) {
    const data = { name: u.name, country: u.country, city: u.city, official_website: u.official_website };
    await prisma.university.upsert({
      where: { name_country: { name: u.name, country: u.country } },
      update: data,
      create: data,
    });
  }
  console.log(`Seeded ${universities.length} universities.`);
}

// Module 4: scholarships. Stored as "Needs rechecking" with no verified date. The old seed stamped
// today's date as "last verified" on every run, which made unchecked data look freshly verified.
interface ScholarshipSeed {
  name: string;
  country: string;
  opening_date: string;
  closing_date: string;
  eligibility: Record<string, unknown>;
  [key: string]: unknown;
}

async function seedScholarships() {
  const here = dirname(fileURLToPath(import.meta.url));
  const scholarships: ScholarshipSeed[] = JSON.parse(
    readFileSync(join(here, "data", "scholarships.json"), "utf8")
  );
  const reviewDate = new Date();
  reviewDate.setDate(reviewDate.getDate() + 90);

  for (const raw of scholarships) {
    const { eligibility, opening_date, closing_date, ...fields } = raw;
    const data = {
      ...fields,
      opening_date: new Date(`${opening_date}T00:00:00Z`),
      closing_date: new Date(`${closing_date}T00:00:00Z`),
      verification_status: "Needs rechecking",
      last_verified_at: null,
      next_review_date: reviewDate,
    } as never;
    const s = await prisma.scholarship.upsert({
      where: { name_country: { name: raw.name, country: raw.country } },
      update: data,
      create: data,
    });
    await prisma.scholarshipEligibility.upsert({
      where: { scholarship_id: s.id },
      update: eligibility as never,
      create: { ...eligibility, scholarship_id: s.id } as never,
    });
  }
  console.log(`Seeded ${scholarships.length} scholarships (all marked "Needs rechecking").`);
}

// Module 5: professors are real people, so the platform ships with NO real professor records.
// Real ones are added after checking the university's faculty page. For development we seed
// three clearly fictional demo profiles (is_demo = true), which the API hides in production.
interface DemoProfessor {
  name: string;
  university: string;
  research_areas: Array<{ field_name: string; keywords?: string }>;
  publications: Array<{ title: string; year: number; venue?: string }>;
  [key: string]: unknown;
}

async function seedDemoProfessors() {
  if (process.env.NODE_ENV === "production" || process.env.SEED_DEMO_DATA === "false") {
    console.log("Skipped demo professors.");
    return;
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const demos: DemoProfessor[] = JSON.parse(readFileSync(join(here, "data", "demo_professors.json"), "utf8"));
  let count = 0;
  for (const d of demos) {
    const uni = await prisma.university.findFirst({ where: { name: d.university } });
    if (!uni) continue;
    const { university: _u, research_areas, publications, ...fields } = d;
    const data = { ...fields, university_id: uni.id, is_demo: true } as never;
    const prof = await prisma.professor.upsert({
      where: { name_university_id: { name: d.name, university_id: uni.id } },
      update: data,
      create: data,
    });
    await prisma.researchArea.deleteMany({ where: { professor_id: prof.id } });
    await prisma.professorPublication.deleteMany({ where: { professor_id: prof.id } });
    await prisma.researchArea.createMany({ data: research_areas.map((a) => ({ ...a, professor_id: prof.id })) });
    await prisma.professorPublication.createMany({ data: publications.map((p) => ({ ...p, professor_id: prof.id })) });
    count++;
  }
  console.log(`Seeded ${count} fictional demo professors (development only).`);
}

// Module 6: six guides (general + one per country), 14 steps each. Steps are updated in place
// by step number, so re-running the seed keeps every student's ticked-off progress.
interface GuideSeed {
  country: string | null;
  slug: string;
  steps: Array<{ step_number: number; documents: Array<Record<string, unknown>>; [k: string]: unknown }>;
  [key: string]: unknown;
}

async function seedGuides() {
  const here = dirname(fileURLToPath(import.meta.url));
  const guides: GuideSeed[] = JSON.parse(readFileSync(join(here, "data", "guides.json"), "utf8"));
  const reviewDate = new Date();
  reviewDate.setDate(reviewDate.getDate() + 90);

  for (const g of guides) {
    const country = g.country ? await prisma.country.findUnique({ where: { name: g.country } }) : null;
    if (g.country && !country) continue;
    const { country: _c, steps, ...fields } = g;
    const data = {
      ...fields,
      country_id: country?.id ?? null,
      verification_status: "Needs rechecking",
      last_verified_at: null,
      next_review_date: reviewDate,
      is_active: true,
    } as never;
    const guide = await prisma.applicationGuide.upsert({ where: { slug: g.slug }, update: data, create: data });

    for (const step of steps) {
      const { documents, ...stepFields } = step;
      const row = await prisma.guideStep.upsert({
        where: { guide_id_step_number: { guide_id: guide.id, step_number: step.step_number } },
        update: stepFields as never,
        create: { ...stepFields, guide_id: guide.id } as never,
      });
      await prisma.requiredDocument.deleteMany({ where: { step_id: row.id } });
      await prisma.requiredDocument.createMany({
        data: documents.map((d, i) => ({ ...d, step_id: row.id, display_order: i + 1 })) as never,
      });
    }
    await prisma.guideStep.deleteMany({
      where: { guide_id: guide.id, step_number: { notIn: steps.map((s) => s.step_number) } },
    });
  }
  console.log(`Seeded ${guides.length} application guides (all marked "Needs rechecking").`);
}

// Module 8: a few sample applications for the demo student, so the tracker isn't empty
// in development. Only added if the demo student has none, so real edits are never overwritten.
async function seedDemoApplications(userId: number) {
  if (process.env.NODE_ENV === "production" || process.env.SEED_DEMO_DATA === "false") return;
  if ((await prisma.studentApplication.count({ where: { user_id: userId } })) > 0) return;
  const day = (n: number) => {
    const d = new Date();
    d.setUTCHours(0, 0, 0, 0);
    d.setUTCDate(d.getUTCDate() + n);
    return d;
  };
  const uni = async (name: string) => (await prisma.university.findFirst({ where: { name } }))?.id ?? null;
  const list = (names: string[], done: number) => names.map((name, i) => ({ name, done: i < done }));
  const docs = ["Transcripts", "Degree certificate", "CV", "Statement of purpose", "Letters of recommendation", "IELTS score"];

  await prisma.studentApplication.createMany({
    data: [
      {
        user_id: userId, university_id: await uni("Technical University of Munich (TUM)"),
        program_name: "M.Sc. Informatics", degree_level: "Master's", status: "Documents Pending",
        application_deadline: day(6), checklist: list([...docs, "APS certificate"], 4),
        notes: "Waiting for the second recommendation letter.",
      },
      {
        user_id: userId, university_id: await uni("Politecnico di Milano"),
        program_name: "M.Sc. Computer Science and Engineering", degree_level: "Master's", status: "Ready to Apply",
        application_deadline: day(25), checklist: list(docs, 6),
      },
      {
        user_id: userId, university_id: await uni("Eötvös Loránd University (ELTE)"),
        program_name: "M.Sc. Computer Science", degree_level: "Master's", status: "Submitted",
        application_deadline: day(-10), submission_date: day(-14), checklist: list(docs, 6),
        interview_status: "Scheduled",
      },
      {
        user_id: userId, university_id: await uni("Heidelberg University"),
        program_name: "M.Sc. Scientific Computing", degree_level: "Master's", status: "Planning",
        application_deadline: day(70), checklist: list(docs, 0),
      },
    ],
  });
  console.log("Added 4 sample applications for the demo student (development only).");
}

// Module 10: visa guides. Marked "Needs rechecking": the old seed claimed each was verified
// by a government body, without any record of the check. Items are matched by title, so
// re-running keeps students' ticked items.
interface VisaSeed {
  country: string;
  checklist: Array<{ title: string; [k: string]: unknown }>;
  [key: string]: unknown;
}

async function seedVisaGuides() {
  const here = dirname(fileURLToPath(import.meta.url));
  const guides: VisaSeed[] = JSON.parse(readFileSync(join(here, "data", "visa_guides.json"), "utf8"));
  const reviewDate = new Date();
  reviewDate.setDate(reviewDate.getDate() + 90);
  for (const g of guides) {
    const { checklist, ...fields } = g;
    const data = { ...fields, verification_status: "Needs rechecking", last_verified_at: null, next_review_date: reviewDate } as never;
    const guide = await prisma.visaGuide.upsert({ where: { country: g.country }, update: data, create: data });
    for (const item of checklist) {
      await prisma.visaChecklistItem.upsert({
        where: { visa_guide_id_title: { visa_guide_id: guide.id, title: item.title } },
        update: item as never,
        create: { ...item, visa_guide_id: guide.id } as never,
      });
    }
    await prisma.visaChecklistItem.deleteMany({
      where: { visa_guide_id: guide.id, title: { notIn: checklist.map((i) => i.title) } },
    });
  }
  console.log(`Seeded ${guides.length} visa guides (all marked "Needs rechecking").`);
}

// Module 11: a "Beyond Borders Team" account (random password, so nobody can log in) and a
// few clearly labelled starter discussions. No fake student accounts or testimonials.
async function seedCommunityStarters() {
  const here = dirname(fileURLToPath(import.meta.url));
  const posts: Array<{ title: string; body: string; category: string }> = JSON.parse(
    readFileSync(join(here, "data", "community_starter_posts.json"), "utf8")
  );
  const team = await prisma.user.upsert({
    where: { email: "community@beyondborders.local" },
    update: {},
    create: {
      full_name: "Beyond Borders Team",
      email: "community@beyondborders.local",
      password_hash: await argon2.hash(randomBytes(32).toString("hex"), { type: argon2.argon2id }),
    },
  });
  for (const p of posts) {
    const existing = await prisma.communityPost.findFirst({ where: { user_id: team.id, title: p.title } });
    if (existing) await prisma.communityPost.update({ where: { id: existing.id }, data: { body: p.body, category: p.category } });
    else await prisma.communityPost.create({ data: { ...p, user_id: team.id, status: "approved" } });
  }
  console.log(`Seeded ${posts.length} community starter posts from the Beyond Borders Team.`);
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
