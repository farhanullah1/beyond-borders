import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { prisma } from "../db/prisma.js";
import { env } from "../config/env.js";

/**
 * An AI key saved from the admin console, so the team can switch the assistant on without
 * opening Render's settings. The key is stored encrypted (AES-256-GCM, with a key derived from
 * SECRET_KEY), is never sent back to the browser (only its last four characters are shown),
 * and is handed to the assistant process when it starts.
 */

export const AI_PROVIDERS = {
  gemini: { label: "Gemini (Google)", envVars: ["GEMINI_API_KEY", "GOOGLE_API_KEY"], hint: "starts with AQ. (older keys: AIza)", free: true },
  anthropic: { label: "Claude (Anthropic)", envVars: ["ANTHROPIC_API_KEY", "CLAUDE_API_KEY"], hint: "starts with sk-ant-", free: false },
  xai: { label: "Grok (xAI)", envVars: ["XAI_API_KEY", "GROK_API_KEY"], hint: "starts with xai-", free: false },
  groq: { label: "Groq", envVars: ["GROQ_API_KEY"], hint: "starts with gsk_", free: true },
  openai: { label: "OpenAI", envVars: ["OPENAI_API_KEY"], hint: "starts with sk-", free: false },
} as const;
export type AiProvider = keyof typeof AI_PROVIDERS;
const PROVIDER_KEYS = Object.keys(AI_PROVIDERS) as [AiProvider, ...AiProvider[]];

export const aiKeySchema = z
  .object({
    provider: z.enum(PROVIDER_KEYS, { errorMap: () => ({ message: "Choose which AI service the key is for." }) }),
    api_key: z
      .string()
      .trim()
      .min(20, "That key looks too short. Copy the whole key.")
      .max(300, "That key looks too long. Copy just the key.")
      .regex(/^[\x21-\x7e]+$/, "A key has no spaces or line breaks. Copy just the key."),
  })
  .strict();

const SETTING_KEY = "ai_key";

interface SealedKey {
  provider: AiProvider;
  iv: string;
  tag: string;
  data: string;
  last4: string;
  saved_at: string;
  saved_by: string | null;
}

export interface SavedKeyInfo {
  provider: AiProvider;
  label: string;
  last4: string;
  saved_at: string;
  saved_by: string | null;
}

function cipherKey(): Buffer {
  return createHash("sha256").update(`beyond-borders:ai-key:${env.secretKey}`).digest();
}

export function sealSecret(plain: string): { iv: string; tag: string; data: string } {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", cipherKey(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return { iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") };
}

export function openSecret(box: { iv: string; tag: string; data: string }): string {
  const decipher = createDecipheriv("aes-256-gcm", cipherKey(), Buffer.from(box.iv, "base64"));
  decipher.setAuthTag(Buffer.from(box.tag, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(box.data, "base64")), decipher.final()]).toString("utf8");
}

function isSealed(value: unknown): value is SealedKey {
  const v = value as Partial<SealedKey> | null;
  return Boolean(v && typeof v === "object" && v.provider && v.provider in AI_PROVIDERS && v.iv && v.tag && v.data);
}

/** The saved key, decrypted. Null if none is saved or it can't be read (for example SECRET_KEY changed). */
export async function getSavedAiKey(): Promise<(SavedKeyInfo & { key: string }) | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } });
  if (!isSealed(row?.value)) return null;
  try {
    const sealed = row!.value as unknown as SealedKey;
    return { ...describeSaved(sealed), key: openSecret(sealed) };
  } catch {
    console.error("The saved AI key can't be read (was SECRET_KEY changed?). Save it again in the admin console.");
    return null;
  }
}

function describeSaved(s: SealedKey): SavedKeyInfo {
  return { provider: s.provider, label: AI_PROVIDERS[s.provider].label, last4: s.last4, saved_at: s.saved_at, saved_by: s.saved_by };
}

export async function savedAiKeyInfo(): Promise<SavedKeyInfo | null> {
  const row = await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } });
  return isSealed(row?.value) ? describeSaved(row!.value as unknown as SealedKey) : null;
}

export async function saveAiKey(provider: AiProvider, key: string, savedBy: string | null): Promise<SavedKeyInfo> {
  const sealed: SealedKey = {
    provider,
    ...sealSecret(key),
    last4: key.slice(-4),
    saved_at: new Date().toISOString(),
    saved_by: savedBy,
  };
  const value = sealed as unknown as object;
  await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });
  return describeSaved(sealed);
}

export async function removeAiKey(): Promise<void> {
  await prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } });
}

/** A key set in the hosting environment (Render), described without revealing it. */
export function environmentAiKey(): { provider: AiProvider; label: string; last4: string } | null {
  for (const provider of PROVIDER_KEYS) {
    for (const name of AI_PROVIDERS[provider].envVars) {
      const value = process.env[name]?.trim();
      if (value) return { provider, label: AI_PROVIDERS[provider].label, last4: value.slice(-4) };
    }
  }
  return null;
}

/** Where to check a key: an endpoint that lists models and needs nothing but the key. */
function testRequest(provider: AiProvider, key: string): { url: string; headers: Record<string, string> } {
  switch (provider) {
    case "gemini":
      return { url: "https://generativelanguage.googleapis.com/v1beta/models?pageSize=1", headers: { "x-goog-api-key": key } };
    case "anthropic":
      return { url: "https://api.anthropic.com/v1/models?limit=1", headers: { "x-api-key": key, "anthropic-version": "2023-06-01" } };
    case "xai":
      return { url: "https://api.x.ai/v1/models", headers: { Authorization: `Bearer ${key}` } };
    case "groq":
      return { url: "https://api.groq.com/openai/v1/models", headers: { Authorization: `Bearer ${key}` } };
    case "openai":
      return { url: "https://api.openai.com/v1/models", headers: { Authorization: `Bearer ${key}` } };
  }
}

export interface KeyTest {
  ok: boolean;
  /** "valid", "rejected", "limited" (valid but out of quota right now) or "unknown" (couldn't reach the service). */
  result: "valid" | "rejected" | "limited" | "unknown";
  message: string;
}

/** Asks the AI service whether it accepts the key. Only a clear "no" stops the key being saved. */
export async function testAiKey(provider: AiProvider, key: string, fetcher: typeof fetch = fetch): Promise<KeyTest> {
  const { url, headers } = testRequest(provider, key);
  const label = AI_PROVIDERS[provider].label;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetcher(url, { headers, signal: controller.signal });
    if (res.ok) return { ok: true, result: "valid", message: `${label} accepted the key.` };
    if (res.status === 429) {
      return { ok: true, result: "limited", message: `${label} accepted the key but says it has reached its limit for now. It will work again when the limit resets.` };
    }
    if ([400, 401, 403, 404].includes(res.status)) {
      return { ok: false, result: "rejected", message: `${label} didn't accept this key. Check you copied the whole key and chose the right service.` };
    }
    return { ok: true, result: "unknown", message: `${label} couldn't check the key just now (error ${res.status}). It was saved anyway.` };
  } catch {
    return { ok: true, result: "unknown", message: `Couldn't reach ${label} to check the key. It was saved anyway.` };
  } finally {
    clearTimeout(timer);
  }
}

export function providerList() {
  return PROVIDER_KEYS.map((key) => ({ key, label: AI_PROVIDERS[key].label, hint: AI_PROVIDERS[key].hint, free: AI_PROVIDERS[key].free }));
}

/** The environment variable the assistant reads for this provider. */
export function envVarFor(provider: AiProvider): string {
  return AI_PROVIDERS[provider].envVars[0];
}
