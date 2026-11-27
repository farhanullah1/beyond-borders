import type { Request, Response, NextFunction } from "express";
import { prisma } from "../db/prisma.js";

export type Role = "student" | "moderator" | "admin";
export const ROLES: Role[] = ["student", "moderator", "admin"];
const RANK: Record<Role, number> = { student: 0, moderator: 1, admin: 2 };

export function asRole(value: unknown): Role {
  return value === "admin" || value === "moderator" ? value : "student";
}

export function hasRole(role: unknown, minimum: Role): boolean {
  return RANK[asRole(role)] >= RANK[minimum];
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.session || typeof req.session.userId !== "number") {
    res.status(401).json({ error: "Authentication required. Please log in." });
    return;
  }
  next();
}

export interface StaffUser {
  id: number;
  email: string;
  full_name: string;
  role: Role;
}

declare module "express-serve-static-core" {
  interface Request {
    staff?: StaffUser;
  }
}

// Role checks always read the role from the database, never from the session or the request,
// so a demotion or suspension takes effect on the very next request.
export function requireRole(minimum: Role) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const userId = req.session?.userId;
    if (typeof userId !== "number") {
      res.status(401).json({ error: "Authentication required. Please log in." });
      return;
    }
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, full_name: true, role: true, is_suspended: true },
    });
    if (!user || user.is_suspended) {
      res.status(401).json({ error: "Your session is no longer valid. Please log in again." });
      return;
    }
    if (!hasRole(user.role, minimum)) {
      res.status(403).json({ error: "You do not have permission to do this." });
      return;
    }
    req.staff = { id: user.id, email: user.email, full_name: user.full_name, role: asRole(user.role) };
    next();
  };
}
