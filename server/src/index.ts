import { env } from "./config/env.js";
import { createApp } from "./app.js";
import { startAiAssistant } from "./services/aiProcess.js";
import { startScholarshipUpdates } from "./services/scholarshipUpdates.js";

const app = createApp();

// In a single-service deploy (Render), the Python AI assistant runs beside the API.
startAiAssistant();
// Finds new scholarships and next rounds on a schedule (needs a Claude API key).
startScholarshipUpdates();

app.listen(env.port, () => {
  console.log(`Beyond Borders API server listening on http://localhost:${env.port} (${env.nodeEnv})`);
});
