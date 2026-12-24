// Installs the Python AI assistant's packages into ai-assistant/.pydeps, so the server can
// start the assistant beside the website (see server/src/services/aiProcess.ts).
// Runs on Render (RENDER is set there) or when AI_INSTALL=1. It never fails the build:
// without these packages the site still works and the assistant stays off.
import { spawnSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";

if (!process.env.RENDER && !process.env.RENDER_SERVICE_ID && process.env.AI_INSTALL !== "1") {
  console.log("AI assistant: skipped package install (local build; start.ps1 runs it on laptops).");
  process.exit(0);
}

const target = "ai-assistant/.pydeps";
const python = process.env.AI_PYTHON || "python3";
rmSync(target, { recursive: true, force: true });

const base = ["-m", "pip", "install", "--disable-pip-version-check", "--no-cache-dir", "--quiet", "--target", target, "-r", "ai-assistant/requirements.txt"];
let result = spawnSync(python, base, { stdio: "inherit" });
if (result.status !== 0) {
  console.warn("AI assistant: first install attempt failed, retrying for a system-managed Python.");
  result = spawnSync(python, [...base, "--break-system-packages"], { stdio: "inherit" });
}
if (result.status === 0 && existsSync(`${target}/uvicorn`)) {
  console.log("AI assistant: packages installed.");
} else {
  console.warn("AI assistant: packages could not be installed; the site will run without the assistant.");
  rmSync(target, { recursive: true, force: true });
}
process.exit(0);
