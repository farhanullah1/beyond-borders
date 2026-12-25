/**
 * Adds starter records from prisma/data/*.json that are missing from the database.
 *
 * Runs on every deploy, after the empty-database seed. Rules:
 * - Existing records are never changed, so admin edits always win.
 * - Every record handled is remembered in content_sync, so a record an admin deleted is
 *   never added back by a later deploy.
 * - New records are marked "Needs rechecking" until an admin verifies them.
 */

type Row = Record<string, unknown>;

export interface StarterData {
  countries: Row[];
  universities: Row[];
  scholarships: Row[];
  visaGuides: Row[];
  guides: Row[];
  professors?: Row[];
  /** One-time corrections to starter professors that no admin has edited or verified. */
  professorFixes?: { name: string; university: string; was: Row; set: Row }[];
}

export interface SyncResult {
  added: Record<"countries" | "universities" | "scholarships" | "visa_guides" | "guides" | "professors", number>;
  skipped: number;
}

// Prisma rejects null for optional JSON fields on create; leaving them out stores NULL.
function dropNulls<T extends Row>(row: T): T {
  return Object.fromEntries(Object.entries(row).filter(([, v]) => v !== null && v !== undefined)) as T;
}

function asDate(value: unknown): Date {
  return new Date(`${String(value).slice(0, 10)}T00:00:00Z`);
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function syncContent(db: any, data: StarterData, today: Date = new Date()): Promise<SyncResult> {
  const reviewDate = new Date(today);
  reviewDate.setDate(reviewDate.getDate() + 90);
  const fresh = { verification_status: "Needs rechecking", last_verified_at: null, next_review_date: reviewDate };

  const done = new Set<string>(((await db.contentSync.findMany({ select: { key: true } })) as { key: string }[]).map((r) => r.key));
  const result: SyncResult = { added: { countries: 0, universities: 0, scholarships: 0, visa_guides: 0, guides: 0, professors: 0 }, skipped: 0 };
  const remember = async (key: string) => {
    await db.contentSync.create({ data: { key } });
    done.add(key);
  };

  for (const raw of data.countries) {
    const key = `country:${raw.name}`;
    if (done.has(key)) { result.skipped++; continue; }
    if (!(await db.country.findUnique({ where: { name: raw.name } }))) {
      const { intakes = [], ...fields } = raw as Row & { intakes?: Row[] };
      await db.country.create({
        data: {
          ...dropNulls(fields),
          ...fresh,
          intakes: { create: intakes.map((i, n) => ({ ...dropNulls(i), display_order: n + 1 })) },
        },
      });
      result.added.countries++;
    }
    await remember(key);
  }

  for (const raw of data.universities) {
    const key = `university:${raw.name}|${raw.country}`;
    if (done.has(key)) { result.skipped++; continue; }
    if (!(await db.university.findUnique({ where: { name_country: { name: raw.name, country: raw.country } } }))) {
      await db.university.create({
        data: dropNulls({ name: raw.name, country: raw.country, city: raw.city, official_website: raw.official_website }),
      });
      result.added.universities++;
    }
    await remember(key);
  }

  for (const raw of data.scholarships) {
    const key = `scholarship:${raw.name}|${raw.country}`;
    if (done.has(key)) { result.skipped++; continue; }
    if (!(await db.scholarship.findUnique({ where: { name_country: { name: raw.name, country: raw.country } } }))) {
      const { eligibility, opening_date, closing_date, ...fields } = raw as Row & { eligibility?: Row };
      await db.scholarship.create({
        data: {
          ...dropNulls(fields),
          ...fresh,
          opening_date: asDate(opening_date),
          closing_date: asDate(closing_date),
          ...(eligibility ? { eligibility: { create: dropNulls(eligibility) } } : {}),
        },
      });
      result.added.scholarships++;
    }
    await remember(key);
  }

  for (const raw of data.visaGuides) {
    const key = `visa:${raw.country}`;
    if (done.has(key)) { result.skipped++; continue; }
    if (!(await db.visaGuide.findUnique({ where: { country: raw.country } }))) {
      const { checklist = [], ...fields } = raw as Row & { checklist?: Row[] };
      await db.visaGuide.create({
        data: {
          ...dropNulls(fields),
          ...fresh,
          checklist_items: { create: checklist.map((item, n) => ({ ...dropNulls(item), display_order: n + 1 })) },
        },
      });
      result.added.visa_guides++;
    }
    await remember(key);
  }

  for (const raw of data.guides) {
    const key = `guide:${raw.slug}`;
    if (done.has(key)) { result.skipped++; continue; }
    if (!(await db.applicationGuide.findUnique({ where: { slug: raw.slug } }))) {
      const { country, steps = [], ...fields } = raw as Row & { country?: string | null; steps?: Row[] };
      const countryRow = country ? await db.country.findUnique({ where: { name: country } }) : null;
      // A country guide waits until its country exists (an admin may have removed it).
      if (country && !countryRow) continue;
      await db.applicationGuide.create({
        data: {
          ...dropNulls(fields),
          ...fresh,
          is_active: true,
          ...(countryRow ? { country_id: countryRow.id } : {}),
          steps: {
            create: steps.map((s) => {
              const { documents = [], ...stepFields } = s as Row & { documents?: Row[] };
              return {
                ...dropNulls(stepFields),
                documents: { create: documents.map((d, n) => ({ ...dropNulls(d), display_order: n + 1 })) },
              };
            }),
          },
        },
      });
      result.added.guides++;
    }
    await remember(key);
  }

  // Professors: each tied to a university by name; skipped if that university isn't there.
  // Supervision status stays "check the faculty page": we don't claim anyone is taking students.
  for (const raw of data.professors ?? []) {
    const key = `professor:${raw.name}|${raw.university}`;
    if (done.has(key)) { result.skipped++; continue; }
    const uni = await db.university.findFirst({ where: { name: String(raw.university) } });
    if (!uni) continue;
    if (!(await db.professor.findFirst({ where: { name: String(raw.name), university_id: uni.id } }))) {
      const { university: _u, research_areas = [], ...fields } = raw as Row & { research_areas?: Row[] };
      await db.professor.create({
        data: {
          ...dropNulls(fields),
          ...fresh,
          university_id: uni.id,
          research_areas: { create: research_areas.map((a) => dropNulls(a)) },
        },
      });
      result.added.professors++;
    }
    await remember(key);
  }

  for (const fix of data.professorFixes ?? []) {
    const key = `professor-fix-1:${fix.name}|${fix.university}`;
    if (done.has(key)) continue;
    const prof = await db.professor.findFirst({ where: { name: fix.name, university: { name: fix.university } } });
    const untouched = prof && prof.verification_status === "Needs rechecking" && Object.entries(fix.was).every(([k, v]) => prof[k] === v);
    if (untouched) await db.professor.update({ where: { id: prof.id }, data: fix.set });
    await remember(key);
  }

  return result;
}
