import "express-async-errors";
import express, { type Express, type NextFunction, type Request, type Response } from "express";
import cors from "cors";
import helmet from "helmet";
import session from "express-session";
import connectPgSimple from "connect-pg-simple";
import pg from "pg";
import { env } from "./config/env.js";
import { authRouter } from "./routes/auth.js";
import { profileRouter } from "./routes/profile.js";

export interface AppOptions {
  sessionStore?: session.Store;
}

export function createApp(options: AppOptions = {}): Express {
  const app = express();

  app.set("trust proxy", 1);
  app.use(helmet());
  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    })
  );
  app.use(express.json({ limit: "1mb" }));

  let store = options.sessionStore;
  if (!store) {
    const PgSession = connectPgSimple(session);
    const pool = new pg.Pool({ connectionString: env.databaseUrl });
    store = new PgSession({
      pool,
      tableName: "session",
      createTableIfMissing: false,
    });
  }

  app.use(
    session({
      name: "beyond_borders.sid",
      store,
      secret: env.secretKey,
      resave: false,
      saveUninitialized: false,
      cookie: {
        httpOnly: true,
        secure: env.isProduction,
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000,
      },
    })
  );

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", module: "auth-profile" });
  });

  app.use("/api", authRouter);
  app.use("/api", profileRouter);

  // Central error handler: async route errors land here instead of hanging the request.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}
