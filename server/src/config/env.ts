import "dotenv/config";

const secretKey = process.env.SECRET_KEY?.trim();
if (!secretKey) {
  throw new Error("FATAL: SECRET_KEY environment variable is required to start the server.");
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  isProduction: process.env.NODE_ENV === "production",
  port: Number(process.env.PORT || 4000),
  databaseUrl: process.env.DATABASE_URL || "",
  secretKey,
  clientOrigin: process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || "http://localhost:5173",
  // Python AI service (Module 9). Leave empty to run without AI: features fall back gracefully.
  aiServiceUrl: process.env.AI_SERVICE_URL?.trim() || "",
  aiServiceToken: process.env.AI_SERVICE_TOKEN?.trim() || "",
  // "Continue with Google" (sign-up page). Both must be set to show the button.
  googleClientId: process.env.GOOGLE_CLIENT_ID?.trim() || "",
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || "",
  // The site's public address, used to build the Google redirect URL.
  publicUrl: (process.env.PUBLIC_URL || process.env.RENDER_EXTERNAL_URL || process.env.CLIENT_ORIGIN || "http://localhost:5173").replace(/\/+$/, ""),
  // First admins, by email. Anyone listed becomes an admin when they log in; after that,
  // admins manage roles from the admin console. Comma-separated.
  adminEmails: new Set(
    (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  ),
  // Legacy: emails listed here still count as moderators. Prefer setting roles in the admin console.
  moderatorEmails: new Set(
    (process.env.MODERATOR_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean)
  ),
};
