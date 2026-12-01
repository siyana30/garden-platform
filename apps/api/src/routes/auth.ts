import { Router } from "express";
import { clearSessionCookie, createSession, deleteSession, readCookie, requireDesigner, SESSION_COOKIE, sessionCookie, verifyPassword } from "../auth.js";
import { pool } from "../db.js";

export const authRouter = Router();

authRouter.post("/login", async (req, res, next) => {
  try {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    const { rows } = await pool.query<{ id: string; email: string; password_hash: string }>(
      "SELECT id, email, password_hash FROM designers WHERE email = $1",
      [email],
    );
    const designer = rows[0];
    const valid = designer ? await verifyPassword(password, designer.password_hash) : false;
    if (!designer || !valid) {
      res.status(401).json({ error: "Invalid email or password." });
      return;
    }

    const token = await createSession(designer.id);
    res.setHeader("Set-Cookie", sessionCookie(token));
    res.json({ email: designer.email });
  } catch (err) {
    next(err);
  }
});

authRouter.post("/logout", async (req, res, next) => {
  try {
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) await deleteSession(token);
    res.setHeader("Set-Cookie", clearSessionCookie());
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

authRouter.get("/me", requireDesigner, async (_req, res, next) => {
  try {
    const { rows } = await pool.query<{ email: string }>("SELECT email FROM designers WHERE id = $1", [
      res.locals.designerId,
    ]);
    res.json({ email: rows[0]?.email ?? null });
  } catch (err) {
    next(err);
  }
});
