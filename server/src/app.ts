import path from "node:path";
import { existsSync } from "node:fs";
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
import { countriesRouter } from "./routes/countries.js";
import { universitiesRouter } from "./routes/universities.js";
import { scholarshipsRouter } from "./routes/scholarships.js";
import { professorsRouter } from "./routes/professors.js";
import { guidesRouter } from "./routes/guides.js";
import { trackerRouter } from "./routes/tracker.js";
import { visaRouter } from "./routes/visa.js";
import { communityRouter } from "./routes/community.js";
import { documentsRouter } from "./routes/documents.js";
import { assistantRouter } from "./routes/assistant.js";
import { adminRouter } from "./routes/admin.js";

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
  app.use("/api", countriesRouter);
  app.use("/api", universitiesRouter);
  app.use("/api", scholarshipsRouter);
  app.use("/api", professorsRouter);
  app.use("/api", guidesRouter);
  app.use("/api", trackerRouter);
  app.use("/api", visaRouter);
  app.use("/api", communityRouter);
  app.use("/api", documentsRouter);
  app.use("/api", assistantRouter);
  app.use("/api", adminRouter);

  // In production the server also serves the built website (client/dist), so the site and the
  // API share one address and login cookies work without cross-site settings.
  const webDist = process.env.WEB_DIST_DIR || path.resolve(process.cwd(), "../client/dist");
  if (env.isProduction && existsSync(path.join(webDist, "index.html"))) {
    app.use(express.static(webDist, { index: false, maxAge: "1h" }));
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.sendFile(path.join(webDist, "index.html"));
    });
  }
  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "Not found." });
  });

  // Central error handler: async route errors land here instead of hanging the request.
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  });

  return app;
}
