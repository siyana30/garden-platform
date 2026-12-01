import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import type { NextFunction, Request, Response } from "express";
import { pool } from "./db.js";

const scrypt = promisify(scryptCallback) as (
  password: string,
  salt: Buffer,
  keylen: number,
) => Promise<Buffer>;

export const SESSION_COOKIE = "gp_session";
const SESSION_DAYS = 30;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await scrypt(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, saltHex, keyHex] = stored.split("$");
  if (scheme !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scrypt(password, Buffer.from(saltHex, "hex"), expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export async function createSession(designerId: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await pool.query(
    "INSERT INTO sessions (token_hash, designer_id, expires_at) VALUES ($1, $2, now() + make_interval(days => $3::int))",
    [sha256(token), designerId, SESSION_DAYS],
  );
  return token;
}

export async function deleteSession(token: string): Promise<void> {
  await pool.query("DELETE FROM sessions WHERE token_hash = $1", [sha256(token)]);
}

export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return decodeURIComponent(rest.join("="));
  }
  return undefined;
}

export function sessionCookie(token: string): string {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_DAYS * 86400}${secure}`;
}

export function clearSessionCookie(): string {
  return `${SESSION_COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`;
}

// Single-user mode: while SKIP_AUTH=true, every request is the owner account.
// The owner row is created on first use with a placeholder hash that can never
// verify, so the password login stays unusable until SKIP_AUTH is turned off.
const SKIP_AUTH = process.env.SKIP_AUTH === "true";
const OWNER_EMAIL = process.env.OWNER_EMAIL?.trim().toLowerCase() || "owner@localhost";
let ownerId: string | null = null;

async function getOwnerId(): Promise<string> {
  if (ownerId) return ownerId;
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO designers (email, password_hash) VALUES ($1, 'disabled')
     ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email
     RETURNING id`,
    [OWNER_EMAIL],
  );
  ownerId = rows[0].id;
  return ownerId;
}

// Protects the designer routes. Sets res.locals.designerId for the handler.
export async function requireDesigner(req: Request, res: Response, next: NextFunction) {
  try {
    if (SKIP_AUTH) {
      res.locals.designerId = await getOwnerId();
      next();
      return;
    }
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (!token) {
      res.status(401).json({ error: "Not signed in." });
      return;
    }
    const { rows } = await pool.query<{ designer_id: string }>(
      "SELECT designer_id FROM sessions WHERE token_hash = $1 AND expires_at > now()",
      [sha256(token)],
    );
    if (rows.length === 0) {
      res.status(401).json({ error: "Your session has expired. Please sign in again." });
      return;
    }
    res.locals.designerId = rows[0].designer_id;
    next();
  } catch (err) {
    next(err);
  }
}
