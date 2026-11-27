import { z, type ZodTypeAny } from "zod";
import { GENERATED_FIELDS } from "./contentFields.generated.js";

// The admin console edits every piece of public content through this one registry. Field lists
// are generated from the Prisma schema, so a new column shows up in the console automatically.

export type FieldKind = "string" | "text" | "url" | "int" | "float" | "bool" | "date" | "json" | "ref";

export interface FieldDef {
  name: string;
  kind: FieldKind | string;
  required: boolean;
  max?: number;
  ref?: string;
  unique?: boolean;
  options?: string[];
}

export interface ContentType {
  key: string;
  label: string;
  singular: string;
  group: string;
  delegate: string; // Prisma client property
  titleField: string;
  subtitleField?: string;
  searchFields: string[];
  orderBy: Record<string, "asc" | "desc">[];
  parent?: { field: string; type: string };
  description: string;
}

export const VERIFICATION_OPTIONS = ["Verified", "Needs rechecking", "Outdated", "Unverified"];

const BASE: Omit<ContentType, "key">[] = [];
const DEFS: Record<string, Omit<ContentType, "key">> = {
  countries: {
    label: "Countries", singular: "Country", group: "Destinations", delegate: "country",
    titleField: "name", subtitleField: "tagline", searchFields: ["name", "code", "tagline"],
    orderBy: [{ display_order: "asc" }, { name: "asc" }],
    description: "Study destinations: costs, requirements, work rights and official links.",
  },
  country_intakes: {
    label: "Country intakes", singular: "Intake", group: "Destinations", delegate: "countryIntake",
    titleField: "name", subtitleField: "application_window", searchFields: ["name", "applies_to"],
    orderBy: [{ display_order: "asc" }, { id: "asc" }], parent: { field: "country_id", type: "countries" },
    description: "Intake seasons for each country.",
  },
  universities: {
    label: "Universities", singular: "University", group: "Destinations", delegate: "university",
    titleField: "name", subtitleField: "country", searchFields: ["name", "country", "city"],
    orderBy: [{ name: "asc" }], description: "Universities that professors, applications and posts link to.",
  },
  scholarships: {
    label: "Scholarships", singular: "Scholarship", group: "Funding", delegate: "scholarship",
    titleField: "name", subtitleField: "country", searchFields: ["name", "country", "funding_organization", "university_name"],
    orderBy: [{ closing_date: "asc" }], description: "Scholarships, deadlines, coverage and how to apply.",
  },
  scholarship_eligibility: {
    label: "Scholarship eligibility", singular: "Eligibility rule", group: "Funding", delegate: "scholarshipEligibility",
    titleField: "english_requirement_type", subtitleField: "cgpa_note", searchFields: ["english_requirement_type", "cgpa_note"],
    orderBy: [{ id: "asc" }], parent: { field: "scholarship_id", type: "scholarships" },
    description: "Eligibility rules used by the scholarship matcher (one per scholarship).",
  },
  professors: {
    label: "Professors", singular: "Professor", group: "Research", delegate: "professor",
    titleField: "name", subtitleField: "department", searchFields: ["name", "department", "designation", "lab_name"],
    orderBy: [{ name: "asc" }], parent: { field: "university_id", type: "universities" },
    description: "Supervisor directory entries. Each must link to an official faculty page.",
  },
  research_areas: {
    label: "Research areas", singular: "Research area", group: "Research", delegate: "researchArea",
    titleField: "field_name", subtitleField: "keywords", searchFields: ["field_name", "keywords"],
    orderBy: [{ field_name: "asc" }], parent: { field: "professor_id", type: "professors" },
    description: "Research fields for each professor (used for matching).",
  },
  professor_publications: {
    label: "Publications", singular: "Publication", group: "Research", delegate: "professorPublication",
    titleField: "title", subtitleField: "venue", searchFields: ["title", "venue"],
    orderBy: [{ year: "desc" }], parent: { field: "professor_id", type: "professors" },
    description: "Selected publications for each professor.",
  },
  guides: {
    label: "Application guides", singular: "Guide", group: "Guides", delegate: "applicationGuide",
    titleField: "title", subtitleField: "estimated_timeline", searchFields: ["title", "slug", "summary"],
    orderBy: [{ display_order: "asc" }, { id: "asc" }], description: "Step-by-step application guides.",
  },
  guide_steps: {
    label: "Guide steps", singular: "Step", group: "Guides", delegate: "guideStep",
    titleField: "title", subtitleField: "estimated_time", searchFields: ["title", "summary"],
    orderBy: [{ guide_id: "asc" }, { step_number: "asc" }], parent: { field: "guide_id", type: "guides" },
    description: "The steps inside each guide.",
  },
  required_documents: {
    label: "Step documents", singular: "Document", group: "Guides", delegate: "requiredDocument",
    titleField: "name", subtitleField: "description", searchFields: ["name", "description"],
    orderBy: [{ step_id: "asc" }, { display_order: "asc" }], parent: { field: "step_id", type: "guide_steps" },
    description: "Documents a student needs for each guide step.",
  },
  visa_guides: {
    label: "Visa guides", singular: "Visa guide", group: "Visa", delegate: "visaGuide",
    titleField: "country", subtitleField: "visa_title", searchFields: ["country", "visa_title", "embassy_name"],
    orderBy: [{ country: "asc" }], description: "Student visa rules, money requirements and embassy links.",
  },
  visa_checklist_items: {
    label: "Visa checklist items", singular: "Checklist item", group: "Visa", delegate: "visaChecklistItem",
    titleField: "title", subtitleField: "stage", searchFields: ["title", "stage", "description"],
    orderBy: [{ visa_guide_id: "asc" }, { display_order: "asc" }], parent: { field: "visa_guide_id", type: "visa_guides" },
    description: "Checklist items students tick off for each visa.",
  },
};
void BASE;

export const CONTENT_TYPES: Record<string, ContentType> = Object.fromEntries(
  Object.entries(DEFS).map(([key, def]) => [key, { key, ...def }])
);

export function fieldsFor(type: string): FieldDef[] {
  return (GENERATED_FIELDS[type] ?? []).map((f) =>
    f.name === "verification_status" ? { ...f, options: VERIFICATION_OPTIONS } : f
  );
}

export function getContentType(key: string): ContentType | null {
  return Object.prototype.hasOwnProperty.call(CONTENT_TYPES, key) ? CONTENT_TYPES[key] : null;
}

const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.")
  .refine((s) => {
    const d = new Date(`${s}T00:00:00Z`);
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
  }, "That date does not exist.")
  .transform((s) => new Date(`${s}T00:00:00Z`));

function fieldSchema(f: FieldDef): ZodTypeAny {
  let s: ZodTypeAny;
  switch (f.kind) {
    case "int":
    case "ref":
      s = z.coerce.number().int("Must be a whole number.").min(f.kind === "ref" ? 1 : -1_000_000_000).max(1_000_000_000);
      break;
    case "float":
      s = z.coerce.number().finite().min(-1e12).max(1e12);
      break;
    case "bool":
      s = z.boolean();
      break;
    case "date":
      s = dateOnly;
      break;
    case "json":
      s = z.unknown().refine((v) => v !== undefined, "Required.").refine((v) => JSON.stringify(v).length <= 50_000, "Too large.");
      break;
    case "url":
      s = z.string().trim().max(f.max ?? 2000).refine((v) => v === "" || /^https?:\/\/[^\s]+$/i.test(v), "Must start with http:// or https://");
      break;
    default:
      s = z.string().trim().max(f.max ?? 20_000, `Keep it under ${f.max ?? 20_000} characters.`);
  }
  if (f.options) s = z.enum(f.options as [string, ...string[]]);
  if (f.kind === "string" || f.kind === "text" || f.kind === "url") {
    if (f.required) return (s as z.ZodString).refine((v: string) => v.length > 0, "This field is required.");
    // Empty optional text is stored as NULL.
    return s.nullable().transform((v: unknown) => (v === "" ? null : v));
  }
  return f.required ? s : s.nullable();
}

// Builds a strict validator for a content type. Unknown keys are rejected, so nobody can
// write columns the console doesn't show (ids, timestamps, relations).
export function schemaFor(type: string, mode: "create" | "update") {
  const shape: Record<string, ZodTypeAny> = {};
  for (const f of fieldsFor(type)) {
    const s = fieldSchema(f);
    const requiredOnCreate = f.required && f.kind !== "bool";
    shape[f.name] = mode === "update" || !requiredOnCreate ? s.optional() : s;
  }
  return z.object(shape).strict();
}

export function serializeRecord(type: string, row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = { id: row.id };
  for (const f of fieldsFor(type)) {
    const v = row[f.name];
    out[f.name] = f.kind === "date" && v instanceof Date ? v.toISOString().slice(0, 10) : v ?? null;
  }
  if (row.created_at instanceof Date) out.created_at = row.created_at.toISOString();
  return out;
}
