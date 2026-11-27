import type { Request } from "express";
import { Prisma } from "@prisma/client";
import { prisma } from "../db/prisma.js";

// Actions recorded in the audit log. Keep names stable: the admin console filters on them.
export const AUDIT_ACTIONS = [
  "auth.register",
  "auth.login",
  "auth.login_failed",
  "auth.login_blocked",
  "auth.logout",
  "admin.role_changed",
  "admin.user_suspended",
  "admin.user_restored",
  "admin.bootstrap_admin",
  "content.created",
  "content.updated",
  "content.deleted",
  "content.verified",
  "community.post_moderated",
  "community.reply_moderated",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export interface AuditEntry {
  action: AuditAction;
  actorId?: number | null;
  actorEmail?: string | null;
  targetType?: string;
  targetId?: string | number | null;
  details?: Record<string, unknown>;
}

// Never let sensitive values reach the log, even by accident.
const SECRET_KEYS = /^(.*password.*|.*_hash|.*token.*|.*secret.*|cookie|.*api_key.*)$/i;
export function scrub(value: unknown, depth = 0): unknown {
  if (depth > 4) return "[nested]";
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => scrub(v, depth + 1));
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) out[k] = SECRET_KEYS.test(k) ? "[removed]" : scrub(v, depth + 1);
    return out;
  }
  if (typeof value === "string" && value.length > 500) return value.slice(0, 500) + "…";
  return value;
}

export function clientIp(req: Request): string | null {
  return (req.ip || req.socket?.remoteAddress || "").slice(0, 64) || null;
}

// Writing the log must never break the request that triggered it, so failures are reported
// to the server console instead of thrown.
export async function audit(req: Request | null, entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        action: entry.action,
        actor_id: entry.actorId ?? null,
        actor_email: entry.actorEmail?.slice(0, 255) ?? null,
        target_type: entry.targetType ?? null,
        target_id: entry.targetId == null ? null : String(entry.targetId).slice(0, 60),
        details: entry.details ? (scrub(entry.details) as Prisma.InputJsonValue) : undefined,
        ip: req ? clientIp(req) : null,
      },
    });
  } catch (err) {
    console.error("[audit] could not record", entry.action, err);
  }
}
