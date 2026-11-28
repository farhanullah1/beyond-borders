import { Router, type Request, type Response } from "express";
import argon2 from "argon2";
import crypto from "node:crypto";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";
import { authRateLimiter } from "../middleware/rateLimit.js";
import { audit } from "../services/audit.js";
import { bootstrapAdmin, startSession } from "./auth.js";

// "Continue with Google" (OAuth 2.0 authorization-code flow).
// 1. /api/auth/google        -> sends the browser to Google with a one-time random "state".
// 2. Google sends it back to /api/auth/google/callback with a code.
// 3. The server swaps the code for tokens (server-to-server, using the client secret), reads the
//    verified email and name, then signs the person in or creates their account.
export const googleAuthRouter = Router();

const AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo";
const STATE_TTL_MS = 10 * 60 * 1000;

export const googleEnabled = () => Boolean(env.googleClientId && env.googleClientSecret);
const redirectUri = () => `${env.publicUrl}/api/auth/google/callback`;

googleAuthRouter.get("/auth/providers", (_req: Request, res: Response) => {
  res.json({ google: googleEnabled() });
});

googleAuthRouter.get("/auth/google", authRateLimiter, (req: Request, res: Response) => {
  if (!googleEnabled()) {
    res.redirect("/register?google_error=unavailable");
    return;
  }
  const state = crypto.randomBytes(24).toString("base64url");
  req.session.oauthState = state;
  req.session.oauthStartedAt = Date.now();
  req.session.save(() => {
    const url = new URL(AUTH_URL);
    url.search = new URLSearchParams({
      client_id: env.googleClientId,
      redirect_uri: redirectUri(),
      response_type: "code",
      scope: "openid email profile",
      state,
      prompt: "select_account",
    }).toString();
    res.redirect(url.toString());
  });
});

function sameState(a: string | undefined, b: unknown): boolean {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
}

interface GoogleProfile {
  sub: string;
  email?: string;
  email_verified?: boolean;
  name?: string;
  given_name?: string;
  family_name?: string;
}

export async function fetchGoogleProfile(code: string): Promise<GoogleProfile> {
  const tokenRes = await fetch(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.googleClientId,
      client_secret: env.googleClientSecret,
      redirect_uri: redirectUri(),
      grant_type: "authorization_code",
    }),
  });
  if (!tokenRes.ok) throw new Error(`token exchange failed (${tokenRes.status})`);
  const tokens = (await tokenRes.json()) as { access_token?: string };
  if (!tokens.access_token) throw new Error("no access token");
  const infoRes = await fetch(USERINFO_URL, { headers: { Authorization: `Bearer ${tokens.access_token}` } });
  if (!infoRes.ok) throw new Error(`userinfo failed (${infoRes.status})`);
  return (await infoRes.json()) as GoogleProfile;
}

googleAuthRouter.get("/auth/google/callback", authRateLimiter, async (req: Request, res: Response) => {
  const fail = (reason: string) => res.redirect(`/register?google_error=${encodeURIComponent(reason)}`);
  const expected = req.session.oauthState;
  const started = req.session.oauthStartedAt ?? 0;
  delete req.session.oauthState;
  delete req.session.oauthStartedAt;

  if (!googleEnabled()) return fail("unavailable");
  if (typeof req.query.error === "string") return fail("cancelled");
  if (!sameState(expected, req.query.state) || Date.now() - started > STATE_TTL_MS) return fail("expired");
  if (typeof req.query.code !== "string" || req.query.code.length > 2000) return fail("failed");

  let profile: GoogleProfile;
  try {
    profile = await fetchGoogleProfile(req.query.code);
  } catch (err) {
    console.error("[google] sign-in failed:", (err as Error).message);
    return fail("failed");
  }
  const email = profile.email?.trim().toLowerCase();
  if (!profile.sub || !email || profile.email_verified !== true) return fail("unverified");

  const fullName = (profile.name || [profile.given_name, profile.family_name].filter(Boolean).join(" ") || email.split("@")[0]).trim().slice(0, 120);

  // Match by Google account first, then by verified email (links an existing password account).
  let user =
    (await prisma.user.findFirst({ where: { google_id: profile.sub } })) ??
    (await prisma.user.findFirst({ where: { email } }));
  let created = false;
  if (user) {
    if (user.is_suspended) {
      await audit(req, { action: "auth.login_blocked", actorId: user.id, actorEmail: user.email, details: { via: "google" } });
      return res.redirect("/login?google_error=suspended");
    }
    if (!user.google_id) user = await prisma.user.update({ where: { id: user.id }, data: { google_id: profile.sub } });
  } else {
    // Google accounts get an unusable random password; they sign in with Google.
    const password_hash = await argon2.hash(crypto.randomBytes(32).toString("base64url"), { type: argon2.argon2id });
    user = await prisma.user.create({
      data: { full_name: fullName, email, password_hash, google_id: profile.sub, profile: { create: {} } },
    });
    created = true;
  }

  const signedIn = await bootstrapAdmin(req, user);
  await startSession(req, signedIn.id);
  try {
    await prisma.user.update({ where: { id: signedIn.id }, data: { last_login_at: new Date() } });
  } catch {
    /* not critical */
  }
  await audit(req, { action: created ? "auth.register" : "auth.login", actorId: signedIn.id, actorEmail: signedIn.email, details: { via: "google" } });
  res.redirect(created ? "/profile?welcome=1" : "/dashboard");
});
