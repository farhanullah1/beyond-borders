import { env } from "../config/env.js";

/**
 * Talks to the Python AI service (Module 9). If it isn't configured or doesn't answer in time,
 * callers fall back to a non-AI result, so the site keeps working without it.
 */
export async function callAiService<T>(path: string, body: unknown, timeoutMs = 45_000): Promise<T | null> {
  if (!env.aiServiceUrl) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${env.aiServiceUrl.replace(/\/$/, "")}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // Shared secret, so only this server can use the AI service.
        "X-Service-Token": env.aiServiceToken,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`AI service ${path} returned ${res.status}`);
      return null;
    }
    return (await res.json()) as T;
  } catch (err) {
    console.error(`AI service ${path} unavailable:`, (err as Error).message);
    return null;
  } finally {
    clearTimeout(timer);
  }
}
