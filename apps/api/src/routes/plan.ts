import express, { type NextFunction, type Request, type Response } from "express";
import { requireDesigner } from "../auth.js";
import { pool } from "../db.js";
import { ownsBrief } from "./sites.js";

const KINDS = ["boundary", "building", "patio", "garage", "tree", "bed", "other"] as const;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_SHAPES = 200;
const MAX_POINTS = 1000;
const MAX_COORD = 100000;

type Handler = (req: Request, res: Response) => Promise<void>;
const route = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
  handler(req, res).catch(next);
};

export const planRouter = express.Router({ mergeParams: true });
planRouter.use(requireDesigner);
planRouter.use(ownsBrief);

interface ShapeRow {
  id: string;
  kind: string;
  label: string;
  points: [number, number][];
}

interface SiteScaleRow {
  plan_base_file_id: string | null;
  plan_metres_per_pixel: number | null;
}

async function loadPlan(briefId: string) {
  const { rows: siteRows } = await pool.query<SiteScaleRow>(
    "SELECT plan_base_file_id, plan_metres_per_pixel FROM sites WHERE brief_id = $1",
    [briefId],
  );
  const { rows: shapes } = await pool.query<ShapeRow>(
    "SELECT id, kind, label, points FROM plan_shapes WHERE brief_id = $1 ORDER BY position",
    [briefId],
  );
  return {
    baseFileId: siteRows[0]?.plan_base_file_id ?? null,
    metresPerPixel: siteRows[0]?.plan_metres_per_pixel ?? null,
    shapes: shapes.map((s) => ({ id: s.id, kind: s.kind, label: s.label, points: s.points })),
  };
}

// The plan so far: base sketch, scale and shapes.
planRouter.get(
  "/",
  route(async (_req, res) => {
    res.json(await loadPlan(res.locals.briefId));
  }),
);

// The base sketch and the scale (metres per pixel of that sketch). Null clears either.
planRouter.put(
  "/scale",
  route(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const baseFileId = body.baseFileId === null || body.baseFileId === undefined || body.baseFileId === "" ? null : body.baseFileId;
    if (baseFileId !== null && (typeof baseFileId !== "string" || !UUID.test(baseFileId))) {
      res.status(400).json({ error: "Choose a sketch to use as the base." });
      return;
    }
    const raw = body.metresPerPixel;
    const metres = raw === null || raw === undefined || raw === "" ? null : Number(raw);
    if (metres !== null && (!Number.isFinite(metres) || metres <= 0 || metres > 1000)) {
      res.status(400).json({ error: "The scale must be a positive distance per pixel." });
      return;
    }
    if (baseFileId !== null) {
      const { rows } = await pool.query("SELECT 1 FROM site_files WHERE id = $1 AND brief_id = $2", [
        baseFileId,
        res.locals.briefId,
      ]);
      if (rows.length === 0) {
        res.status(400).json({ error: "That file is not part of this project." });
        return;
      }
    }
    const result = await pool.query(
      "UPDATE sites SET plan_base_file_id = $2, plan_metres_per_pixel = $3, updated_at = now() WHERE brief_id = $1",
      [res.locals.briefId, baseFileId, metres],
    );
    if (result.rowCount === 0) {
      res.status(400).json({ error: "Choose the location first." });
      return;
    }
    res.json(await loadPlan(res.locals.briefId));
  }),
);

// Replaces all shapes at once. The page sends the whole list each time it saves.
planRouter.put(
  "/shapes",
  route(async (req, res) => {
    const list = (req.body ?? {}).shapes;
    if (!Array.isArray(list) || list.length > MAX_SHAPES) {
      res.status(400).json({ error: `Send up to ${MAX_SHAPES} shapes.` });
      return;
    }
    const problems: string[] = [];
    let boundaries = 0;
    const shapes = list.map((item, index) => {
      const shape = (item ?? {}) as Record<string, unknown>;
      const kind = shape.kind;
      const label = typeof shape.label === "string" ? shape.label.trim() : "";
      const points = Array.isArray(shape.points) ? shape.points : [];
      if (!KINDS.includes(kind as (typeof KINDS)[number])) problems.push(`Shape ${index + 1} has an unknown kind.`);
      if (label.length > 80) problems.push(`Shape ${index + 1} has a label longer than 80 characters.`);
      if (points.length < 2 || points.length > MAX_POINTS) problems.push(`Shape ${index + 1} needs 2 to ${MAX_POINTS} points.`);
      const clean: [number, number][] = [];
      for (const point of points) {
        const pair = Array.isArray(point) ? point : [];
        const [x, y] = [Number(pair[0]), Number(pair[1])];
        if (!Number.isFinite(x) || !Number.isFinite(y) || Math.abs(x) > MAX_COORD || Math.abs(y) > MAX_COORD) {
          problems.push(`Shape ${index + 1} has an invalid point.`);
          break;
        }
        clean.push([x, y]);
      }
      if (kind === "boundary") boundaries += 1;
      return { kind: String(kind), label, points: clean };
    });
    if (boundaries > 1) problems.push("A plan has one boundary.");
    if (problems.length > 0) {
      res.status(400).json({ errors: problems });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM plan_shapes WHERE brief_id = $1", [res.locals.briefId]);
      for (const [position, shape] of shapes.entries()) {
        await client.query(
          "INSERT INTO plan_shapes (brief_id, kind, label, points, position) VALUES ($1, $2, $3, $4, $5)",
          [res.locals.briefId, shape.kind, shape.label, JSON.stringify(shape.points), position],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    res.json(await loadPlan(res.locals.briefId));
  }),
);
