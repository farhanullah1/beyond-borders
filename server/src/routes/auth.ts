import { Router, type Request, type Response } from "express";
import argon2 from "argon2";
import { prisma } from "../db/prisma.js";
import { registerSchema, loginSchema } from "../validation/auth.js";
import { requireAuth } from "../middleware/auth.js";
import { authRateLimiter } from "../middleware/rateLimit.js";
import { calculateProfileCompletion } from "../utils/profileCompletion.js";

export const authRouter = Router();

// Issue a fresh session ID on login/register to prevent session fixation.
function startSession(req: Request, userId: number): Promise<void> {
  return new Promise((resolve, reject) => {
    req.session.regenerate((err) => {
      if (err) return reject(err);
      req.session.userId = userId;
      req.session.save((saveErr) => (saveErr ? reject(saveErr) : resolve()));
    });
  });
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

  await startSession(req, user.id);

  res.status(201).json({
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      created_at: user.created_at,
    },
    completion_percent: calculateProfileCompletion(user.profile),
  });
});

authRouter.post("/auth/login", authRateLimiter, async (req: Request, res: Response) => {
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
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  const valid = await argon2.verify(user.password_hash, password);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  await startSession(req, user.id);

  res.json({
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      created_at: user.created_at,
    },
    completion_percent: calculateProfileCompletion(user.profile),
  });
});

authRouter.post("/auth/logout", (req: Request, res: Response) => {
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

  if (!user) {
    res.status(401).json({ error: "Session user no longer exists." });
    return;
  }

  res.json({
    user: {
      id: user.id,
      full_name: user.full_name,
      email: user.email,
      created_at: user.created_at,
    },
    completion_percent: calculateProfileCompletion(user.profile),
  });
});
