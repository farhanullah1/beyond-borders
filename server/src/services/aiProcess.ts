import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { env } from "../config/env.js";

/**
 * Runs the Python AI assistant next to this server when it is deployed as one service
 * (for example on Render). The build installs the assistant's packages into
 * ai-assistant/.pydeps; if that folder exists and AI_SERVICE_URL isn't set, the server
 * starts the assistant on a private local port with a fresh shared secret.
 *
 * On a laptop, start.ps1 runs the assistant in its own window instead, so nothing here
 * runs unless .pydeps exists.
 */

const here = dirname(fileURLToPath(import.meta.url));
export const AI_DIR = join(here, "..", "..", "..", "ai-assistant");
const DEPS_DIR = join(AI_DIR, ".pydeps");

// Only what the assistant needs is passed on: never the session secret or OAuth secrets.
const PASS_THROUGH = [
  "PATH", "HOME", "LANG", "LC_ALL", "TZ", "DATABASE_URL",
  "AI_PROVIDER", "AI_MODEL", "AI_BASE_URL", "AI_MAX_CONTEXT_DOCS", "AI_RESEARCH_MODEL",
  "AI_WEB_SEARCH", "AI_WEB_SEARCH_MAX", "AI_WEB_MODEL", "AI_WEB_SEARCH_TOOL", "AI_WEB_FETCH_TOOL", "AI_WEB_COUNTRY", "AI_WEB_TIMEZONE",
  "ANTHROPIC_API_KEY", "CLAUDE_API_KEY", "XAI_API_KEY", "GROK_API_KEY", "XAI_MODEL", "XAI_BASE_URL",
  "GROQ_API_KEY", "GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY",
];

let child: ChildProcess | null = null;
let stopping = false;
let restarting = false;
let launchChild: (() => void) | null = null;
const restarts: number[] = [];

/** A key saved in the admin console. It wins over keys in the hosting environment. */
let keyOverride: { provider: string; envVar: string; key: string } | null = null;

export function setAiKeyOverride(value: { provider: string; envVar: string; key: string } | null): void {
  keyOverride = value;
}

/** True when this server runs the assistant itself, so it can restart it with a new key. */
export function aiManagedHere(): boolean {
  return launchChild !== null;
}

/** Restarts the assistant so it picks up a new or removed key. Returns false if it isn't run from here. */
export function restartAiAssistant(): boolean {
  if (!launchChild) return false;
  resetAiHealthCache();
  if (child) {
    restarting = true;
    child.kill("SIGTERM");
  } else {
    launchChild();
  }
  return true;
}

export function shouldAutostart(): boolean {
  return !env.aiServiceUrl && process.env.AI_AUTOSTART !== "false" && existsSync(join(DEPS_DIR, "uvicorn"));
}

export function startAiAssistant(): void {
  if (!shouldAutostart()) return;
  const port = Number(process.env.AI_INTERNAL_PORT || 8001);
  const token = randomBytes(24).toString("hex");
  env.aiServiceUrl = `http://127.0.0.1:${port}`;
  env.aiServiceToken = token;

  // Built at every launch, so a restart picks up a key saved in the admin console.
  const childEnv = (): NodeJS.ProcessEnv => {
    const out: NodeJS.ProcessEnv = {};
    for (const key of PASS_THROUGH) if (process.env[key]) out[key] = process.env[key];
    if (keyOverride) {
      out.AI_PROVIDER = keyOverride.provider;
      out[keyOverride.envVar] = keyOverride.key;
    }
    return Object.assign(out, {
      PYTHONPATH: DEPS_DIR,
      PYTHONUNBUFFERED: "1",
      PYTHONDONTWRITEBYTECODE: "1",
      AI_SERVICE_TOKEN: token,
    });
  };

  const python = process.env.AI_PYTHON || "python3";
  const launch = () => {
    child = spawn(python, ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(port), "--no-access-log"], {
      cwd: AI_DIR,
      env: childEnv(),
      stdio: ["ignore", "inherit", "inherit"],
    });
    child.on("error", (err) => console.error("AI assistant could not start:", err.message));
    child.on("exit", (code, signal) => {
      child = null;
      if (stopping) return;
      if (restarting) {
        // Stopped on purpose to use a new key: start again straight away.
        restarting = false;
        launch();
        return;
      }
      const now = Date.now();
      while (restarts.length && now - restarts[0] > 10 * 60_000) restarts.shift();
      if (restarts.length >= 5) {
        console.error("AI assistant keeps stopping; leaving it off until the next deploy.");
        return;
      }
      restarts.push(now);
      console.error(`AI assistant stopped (${signal ?? code}); restarting in ${3 * restarts.length}s.`);
      setTimeout(launch, 3000 * restarts.length).unref();
    });
  };
  launchChild = launch;
  launch();
  console.log(`AI assistant starting on ${env.aiServiceUrl}`);

  const stop = () => {
    stopping = true;
    child?.kill("SIGTERM");
  };
  process.once("SIGTERM", stop);
  process.once("SIGINT", stop);
  process.once("exit", stop);
}

export interface AiHealth {
  running: boolean;
  ai_enabled: boolean;
  provider: string | null;
  model: string | null;
  last_error: string | null;
  /** Claude can search the web for answers and automatic updates. */
  web_search: boolean;
  /** True once the AI service accepted the key, false if it refused it, null if not checked yet. */
  key_ok: boolean | null;
}

let cached: { at: number; value: AiHealth } | null = null;

/** The assistant's status, cached for 30 seconds so pages never wait on it. */
export async function aiHealth(): Promise<AiHealth> {
  if (cached && Date.now() - cached.at < 30_000) return cached.value;
  const off: AiHealth = { running: false, ai_enabled: false, provider: null, model: null, last_error: null, web_search: false, key_ok: null };
  if (!env.aiServiceUrl) return off;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 1500);
  let value = off;
  try {
    const res = await fetch(`${env.aiServiceUrl.replace(/\/$/, "")}/health`, { signal: controller.signal });
    if (res.ok) {
      const body = (await res.json()) as {
        llm?: boolean; provider?: string | null; model?: string | null; last_error?: string | null; web_search?: boolean;
        key_ok?: boolean | null;
      };
      value = {
        running: true,
        ai_enabled: Boolean(body.llm),
        provider: body.provider ?? null,
        model: body.model ?? null,
        last_error: body.last_error ?? null,
        web_search: Boolean(body.web_search),
        key_ok: typeof body.key_ok === "boolean" ? body.key_ok : null,
      };
    }
  } catch {
    // Not up yet (or stopped): report it as off.
  } finally {
    clearTimeout(timer);
  }
  cached = { at: Date.now(), value };
  return value;
}

export function resetAiHealthCache(): void {
  cached = null;
}
