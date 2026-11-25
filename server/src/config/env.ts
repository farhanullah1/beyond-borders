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
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:5173",
};
