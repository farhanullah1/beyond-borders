import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { setAiKeyOverride, startAiAssistant } from "./services/aiProcess.js";
import { envVarFor, getSavedAiKey } from "./services/aiKeys.js";
import { startScholarshipUpdates } from "./services/scholarshipUpdates.js";

const app = createApp();

// In a single-service deploy (Render), the Python AI assistant runs beside the API. A key saved
// in the admin console is read first (giving up after 5 seconds if the database is slow).
void (async () => {
  try {
    const saved = await Promise.race([getSavedAiKey(), new Promise<null>((r) => setTimeout(() => r(null), 5000).unref())]);
    if (saved) setAiKeyOverride({ provider: saved.provider, envVar: envVarFor(saved.provider), key: saved.key });
  } catch (err) {
    console.error("Could not read the saved AI key:", (err as Error).message);
  }
  startAiAssistant();
})();
// Finds new scholarships and next rounds on a schedule (needs a Claude API key).
startScholarshipUpdates();

app.listen(env.port, () => {
  console.log(`Beyond Borders API server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
