import { Router, type Request, type Response } from "express";
import argon2 from "argon2";
import { prisma } from "../db/prisma.js";
import { registerSchema, loginSchema } from "../validation/auth.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter, loginAttemptLimiter, LOGIN_WINDOW_MINUTES } from "../middleware/rateLimit.js";
import { calculateProfileCompletion } from "../utils/profileCompletion.js";
import { env } from "../config/env.js";
import { asRole } from "../middleware/auth.js";
import { audit } from "../services/audit.js";

export const authRouter = Router();

// Issue a fresh session ID on login/register to prevent session fixation.
export function startSession(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
}

function publicUser(user: { id: number; full_name: string; email: string; created_at: Date; role?: unknown }) {
  return {
    id: user.id,
    full_name: user.full_name,
    email: user.email,
    role: asRole(user.role),
    created_at: user.created_at,
  };
}

// Emails in ADMIN_EMAILS are promoted to admin the first time they sign in. This is how the very
// first admin gets created; after that, admins hand out roles from the console.
export async function bootstrapAdmin<T extends { id: number; email: string; role?: unknown }>(req: Request, user: T): Promise<T> {
  if (asRole(user.role) === "admin" || !env.adminEmails.has(user.email.toLowerCase())) return user;
  await prisma.user.update({ where: { id: user.id }, data: { role: "admin" } });
  await audit(req, {
    action: "admin.bootstrap_admin",
    actorId: user.id,
    actorEmail: user.email,
    targetType: "user",
    targetId: user.id,
    details: { reason: "Listed in ADMIN_EMAILS" },
  });
  return { ...user, role: "admin" } as T;
}

// Tells the user how many tries remain before the login pause (see loginAttemptLimiter).
function wrongPassword(req: Request, res: Response) {
  const left = typeof req.rateLimit?.remaining === "number" ? req.rateLimit.remaining : null;
  let error = "Invalid email or password.";
  if (left === 0) error += ` That was your last try. Logins for this account are now paused for ${LOGIN_WINDOW_MINUTES} minutes.`;
  else if (left !== null) error += ` ${left} ${left === 1 ? "try" : "tries"} left before a ${LOGIN_WINDOW_MINUTES}-minute pause.`;
  res.status(401).json({ error, attempts_left: left });
}

// Hash used to equalise login timing when the email is unknown.
const dummyHashPromise = argon2.hash("timing-equaliser-not-a-real-password", { type: argon2.argon2id });

authRouter.post("/auth/register", authRateLimiter, async (req: Request, res: Response) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.errors[0]?.message ?? "Please check your details.",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { full_name, email, password } = parsed.data;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });

  let user;
  try {
    user = await prisma.user.create({
    data: {
      full_name,
      email,
      password_hash: passwordHash,
      profile: {
        create: {},
      },
    },
    include: { profile: true },
  });
  } catch (err: unknown) {
    // Two simultaneous sign-ups with the same email: the unique constraint wins.
    if (typeof err === "object" && err !== null && (err as { code?: string }).code === "P2002") {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    throw err;
  }

  user = await bootstrapAdmin(req, user);
  await startSession(req, user.id);
  await audit(req, { action: "auth.register", actorId: user.id, actorEmail: user.email, targetType: "user", targetId: user.id });

  res.status(201).json({
    user: publicUser(user),
    completion_percent: calculateProfileCompletion(user.profile),
  });
});

authRouter.post("/auth/login", authRateLimiter, loginAttemptLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.errors[0]?.message ?? "Please check your details.",
      details: parsed.error.flatten().fieldErrors,
    });
    return;
  }

  const { email, password } = parsed.data;
  const user = await prisma.user.findUnique({
    where: { email },
    include: { profile: true },
  });

  if (!user) {
    await argon2.verify(await dummyHashPromise, password).catch(() => false);
    await audit(req, { action: "auth.login_failed", actorEmail: email, details: { reason: "unknown_email" } });
    wrongPassword(req, res);
    return;
  }

  const valid = await argon2.verify(user.password_hash, password);
  if (!valid) {
    await audit(req, { action: "auth.login_failed", actorId: user.id, actorEmail: user.email, details: { reason: "wrong_password" } });
    wrongPassword(req, res);
    return;
  }

  // Checked after the password, so a suspended status is only revealed to the real owner.
  if (user.is_suspended) {
    await audit(req, { action: "auth.login_blocked", actorId: user.id, actorEmail: user.email });
    res.status(403).json({ error: "This account has been suspended. Contact the Beyond Borders team if you think this is a mistake." });
    return;
  }

  const signedIn = await bootstrapAdmin(req, user);
  await startSession(req, user.id);
  try {
    await prisma.user.update({ where: { id: user.id }, data: { last_login_at: new Date() } });
  } catch {
    // Not critical: the login itself already succeeded.
  }
  await audit(req, { action: "auth.login", actorId: user.id, actorEmail: user.email });

  res.json({
    user: publicUser(signedIn),
    completion_percent: calculateProfileCompletion(user.profile),
  });
});

authRouter.post("/auth/logout", async (req: Request, res: Response) => {
  const userId = req.session?.userId;
  if (typeof userId === "number") await audit(req, { action: "auth.logout", actorId: userId });
  req.session.destroy((err) => {
    if (err) {
      res.status(500).json({ error: "Failed to log out." });
      return;
    }
    res.clearCookie("beyond_borders.sid");
    res.json({ message: "Logged out successfully." });
  });
});

authRouter.get("/me", requireAuth, async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.session.userId },
    include: { profile: true },
  });

  if (!user || user.is_suspended) {
    res.status(401).json({ error: "Your session is no longer valid. Please log in again." });
    return;
  }

  res.json({
    user: publicUser(user),
    completion_percent: calculateProfileCompletion(user.profile),
  });
});
