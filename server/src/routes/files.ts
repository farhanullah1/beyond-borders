import express, { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { prisma } from "../db/prisma.js";
import { requireAuth } from "../middleware/auth.js";

// Student file uploads: "Documents" section of the Profile page.
// The file is sent as the raw request body; its name and category travel in headers.
export const filesRouter = Router();

export const FILE_CATEGORIES = ["Transcript", "Degree", "Passport", "English test", "CV", "SOP", "Recommendation", "Other"] as const;
export const MAX_FILE_BYTES = 5 * 1024 * 1024;
export const MAX_FILES_PER_USER = 25;

const uploadLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many uploads. Please wait a few minutes." },
});

// The real type is decided from the file's first bytes, never from its name or the browser's
// claim, so a renamed program can't be stored as a "PDF".
export function detectType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return { mime: "application/pdf", ext: "pdf" };
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { mime: "image/png", ext: "png" };
  return null;
}

export function cleanFileName(raw: string, ext: string): string {
  let name = raw;
  try {
    name = decodeURIComponent(raw);
  } catch {
    /* keep as sent */
  }
  name = name.replace(/[\\/]/g, " ").replace(/[^\p{L}\p{N} ._()-]/gu, "").replace(/\s+/g, " ").trim();
  name = name.replace(/\.[A-Za-z0-9]{1,5}$/, "").slice(0, 150) || "document";
  return `${name}.${ext}`;
}

const listSelect = { id: true, category: true, original_name: true, mime_type: true, size_bytes: true, created_at: true } as const;

filesRouter.get("/files", requireAuth, async (req: Request, res: Response) => {
  const files = await prisma.studentFile.findMany({ where: { user_id: req.session.userId! }, select: listSelect, orderBy: { created_at: "desc" } });
  const used = files.reduce((n, f) => n + f.size_bytes, 0);
  res.json({ data: files, categories: FILE_CATEGORIES, limits: { max_file_bytes: MAX_FILE_BYTES, max_files: MAX_FILES_PER_USER, used_files: files.length, used_bytes: used } });
});

filesRouter.post(
  "/files",
  requireAuth,
  uploadLimiter,
  express.raw({ type: () => true, limit: MAX_FILE_BYTES }),
  async (req: Request, res: Response) => {
    const body = req.body as unknown;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      res.status(400).json({ error: "Choose a file to upload." });
      return;
    }
    const category = String(req.get("x-file-category") ?? "");
    if (!(FILE_CATEGORIES as readonly string[]).includes(category)) {
      res.status(400).json({ error: "Choose what kind of document this is." });
      return;
    }
    const type = detectType(body);
    if (!type) {
      res.status(415).json({ error: "Only PDF, JPG and PNG files can be uploaded." });
      return;
    }
    const userId = req.session.userId!;
    const count = await prisma.studentFile.count({ where: { user_id: userId } });
    if (count >= MAX_FILES_PER_USER) {
      res.status(409).json({ error: `You can keep up to ${MAX_FILES_PER_USER} files. Delete one to upload another.` });
      return;
    }
    const file = await prisma.studentFile.create({
      data: {
        user_id: userId,
        category,
        original_name: cleanFileName(String(req.get("x-file-name") ?? "document"), type.ext),
        mime_type: type.mime,
        size_bytes: body.length,
        data: body,
      },
      select: listSelect,
    });
    res.status(201).json({ data: file });
  }
);

async function ownFile(req: Request, res: Response, withData: boolean) {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(404).json({ error: "File not found." });
    return null;
  }
  // Scoped to the logged-in user: someone else's file id simply doesn't exist for you.
  const file = await prisma.studentFile.findFirst({
    where: { id, user_id: req.session.userId! },
    select: withData ? { ...listSelect, data: true } : listSelect,
  });
  if (!file) res.status(404).json({ error: "File not found." });
  return file;
}

filesRouter.get("/files/:id/download", requireAuth, async (req: Request, res: Response) => {
  const file = (await ownFile(req, res, true)) as ({ data: Buffer | Uint8Array; mime_type: string; original_name: string } | null);
  if (!file) return;
  const inline = req.query.view === "1";
  res.setHeader("Content-Type", file.mime_type);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox");
  res.setHeader(
    "Content-Disposition",
    `${inline ? "inline" : "attachment"}; filename="${file.original_name.replace(/[^\x20-\x7e]/g, "_").replace(/"/g, "")}"; filename*=UTF-8''${encodeURIComponent(file.original_name)}`
  );
  res.send(Buffer.from(file.data));
});

filesRouter.delete("/files/:id", requireAuth, async (req: Request, res: Response) => {
  const file = await ownFile(req, res, false);
  if (!file) return;
  await prisma.studentFile.delete({ where: { id: file.id } });
  res.json({ deleted: true, id: file.id });
});
