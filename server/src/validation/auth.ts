import { z } from "zod";

export const registerSchema = z.object({
  full_name: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters.")
    .max(120, "Full name must be at most 120 characters."),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password is too long.")
    .regex(/[A-Za-z]/, "Password must contain at least one letter.")
    .regex(/[0-9]/, "Password must contain at least one number."),
});

export const loginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please provide a valid email address."),
  password: z.string().min(1, "Password is required."),
});

const optionalTrimmedString = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullable()
    .transform((v) => (v === "" ? null : v));

export const profileUpdateSchema = z
  .object({
  nationality: z.string().trim().min(1).max(100),
  current_country: optionalTrimmedString(100),
  current_degree: optionalTrimmedString(100),
  previous_qualification: optionalTrimmedString(150),
  score_type: z.enum(["cgpa", "percentage", "gpa"]),
  score_scale: z.coerce.number().positive().max(100),
  score_value: z.coerce.number().min(0).max(100).optional().nullable(),
  field_of_study: optionalTrimmedString(150),
  graduation_year: z.coerce.number().int().min(1980).max(2040).optional().nullable(),
  english_test: z.string().trim().max(50),
  english_score: z.coerce.number().min(0).max(160).optional().nullable(),
  preferred_destination: optionalTrimmedString(100),
  budget_amount: z.coerce.number().min(0).optional().nullable(),
  budget_currency: z.string().trim().min(1).max(10),
  })
  // Every field is optional: only fields actually sent are updated.
  .partial()
  .strict();
