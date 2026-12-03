import express, { type NextFunction, type Request, type Response } from "express";
import { requireDesigner } from "../auth.js";
import { pool } from "../db.js";
import { ownsBrief } from "./sites.js";

const KINDS = ["boundary", "building", "patio", "garage", "tree", "bed", "other", "path", "entrance", "lawn"] as const;
const COLOURS = ["green", "blue", "red", "yellow", "purple"] as const;
const LIGHTS = ["solid", "open", "canopy"] as const;
const TEXTURES = ["none", "grass", "brick", "stone", "gravel"] as const;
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
  radius_m: number | null;
  smooth: boolean;
  circle: boolean;
  colour: string | null;
  height_m: number | null;
  light: string | null;
  width_m: number | null;
  texture: string;
}

interface SiteScaleRow {
  plan_base_file_id: string | null;
  plan_metres_per_pixel: number | null;
  plan_canvas_width: number | null;
  plan_canvas_height: number | null;
  plan_north_deg: number | null;
}

const optionalAngle = (value: unknown): number | null | "invalid" => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n < 360 ? n : "invalid";
};

const optionalPixels = (value: unknown): number | null | "invalid" => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 1 && n <= 20000 ? n : "invalid";
};

async function loadPlan(briefId: string) {
  const { rows: siteRows } = await pool.query<SiteScaleRow>(
    "SELECT plan_base_file_id, plan_metres_per_pixel, plan_canvas_width, plan_canvas_height, plan_north_deg FROM sites WHERE brief_id = $1",
    [briefId],
  );
  const { rows: shapes } = await pool.query<ShapeRow>(
    "SELECT id, kind, label, points, radius_m, smooth, circle, colour, height_m, light, width_m, texture FROM plan_shapes WHERE brief_id = $1 ORDER BY position",
    [briefId],
  );
  return {
    baseFileId: siteRows[0]?.plan_base_file_id ?? null,
    metresPerPixel: siteRows[0]?.plan_metres_per_pixel ?? null,
    canvasWidth: siteRows[0]?.plan_canvas_width ?? null,
    canvasHeight: siteRows[0]?.plan_canvas_height ?? null,
    northDeg: siteRows[0]?.plan_north_deg ?? null,
    shapes: shapes.map((s) => ({
      id: s.id,
      kind: s.kind,
      label: s.label,
      points: s.points,
      radiusM: s.radius_m,
      smooth: s.smooth,
      circle: s.circle,
      colour: s.colour,
      heightM: s.height_m,
      light: s.light,
      widthM: s.width_m,
      texture: s.texture,
    })),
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
    const width = optionalPixels(body.canvasWidth);
    const height = optionalPixels(body.canvasHeight);
    if (width === "invalid" || height === "invalid") {
      res.status(400).json({ error: "The plan size must be a whole number of pixels." });
      return;
    }
    const north = optionalAngle(body.northDeg);
    if (north === "invalid") {
      res.status(400).json({ error: "North must be an angle from 0 to 359 degrees." });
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
      `UPDATE sites SET plan_base_file_id = $2, plan_metres_per_pixel = $3,
         plan_canvas_width = COALESCE($4, plan_canvas_width),
         plan_canvas_height = COALESCE($5, plan_canvas_height),
         plan_north_deg = COALESCE($6, plan_north_deg),
         updated_at = now()
       WHERE brief_id = $1`,
      [res.locals.briefId, baseFileId, metres, width, height, north],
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
      const isTree = kind === "tree";
      const isEntrance = kind === "entrance";
      const isPath = kind === "path";
      // Trees and circles are placed by a centre point and sized by a radius in metres.
      const isRound = isTree || shape.circle === true;
      // Entrances are a single point. Paths are open lines of two or more points. Areas need three.
      const minPoints = isPath ? 2 : 3;
      if (!KINDS.includes(kind as (typeof KINDS)[number])) problems.push(`Shape ${index + 1} has an unknown kind.`);
      if (label.length > 80) problems.push(`Shape ${index + 1} has a label longer than 80 characters.`);
      if (isRound || isEntrance ? points.length !== 1 : points.length < minPoints || points.length > MAX_POINTS) {
        problems.push(
          isRound
            ? `Shape ${index + 1} needs one centre point.`
            : isEntrance
              ? `Shape ${index + 1} needs one point.`
              : `Shape ${index + 1} needs ${minPoints} to ${MAX_POINTS} points.`,
        );
      }
      // Paths have a width in metres. Heights and light settings are optional and entered by hand.
      const widthM = shape.widthM === null || shape.widthM === undefined ? null : Number(shape.widthM);
      if (isPath && (widthM === null || !Number.isFinite(widthM) || widthM <= 0 || widthM > 10)) {
        problems.push(`Shape ${index + 1} needs a width between 0 and 10 m.`);
      }
      if (!isPath && widthM !== null) problems.push(`Shape ${index + 1} cannot have a width.`);
      const heightM = shape.heightM === null || shape.heightM === undefined ? null : Number(shape.heightM);
      if (heightM !== null && (!Number.isFinite(heightM) || heightM <= 0 || heightM > 100)) {
        problems.push(`Shape ${index + 1} needs a height between 0 and 100 m.`);
      }
      if (isEntrance && heightM !== null) problems.push(`Shape ${index + 1} cannot have a height.`);
      const light = shape.light === null || shape.light === undefined ? null : String(shape.light);
      if (light !== null && !LIGHTS.includes(light as (typeof LIGHTS)[number])) {
        problems.push(`Shape ${index + 1} has an unknown light setting.`);
      }
      const texture = shape.texture === null || shape.texture === undefined ? "none" : String(shape.texture);
      if (!TEXTURES.includes(texture as (typeof TEXTURES)[number])) {
        problems.push(`Shape ${index + 1} has an unknown texture.`);
      }
      const radius = shape.radiusM === null || shape.radiusM === undefined ? null : Number(shape.radiusM);
      if (isRound && (radius === null || !Number.isFinite(radius) || radius <= 0 || radius > 100)) {
        problems.push(`Shape ${index + 1} needs a size between 0 and 100 m.`);
      }
      if (!isRound && shape.radiusM !== null && shape.radiusM !== undefined) {
        problems.push(`Shape ${index + 1} cannot have a crown size.`);
      }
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
      const colour = shape.colour === null || shape.colour === undefined ? null : String(shape.colour);
      if (colour !== null && !COLOURS.includes(colour as (typeof COLOURS)[number])) {
        problems.push(`Shape ${index + 1} has an unknown colour.`);
      }
      if (colour !== null && kind !== "other") problems.push(`Shape ${index + 1} cannot have a colour.`);
      return {
        kind: String(kind),
        label,
        points: clean,
        radius: isRound ? radius : null,
        smooth: !isRound && !isEntrance && shape.smooth === true,
        circle: !isTree && shape.circle === true,
        colour: kind === "other" ? colour : null,
        height: isEntrance ? null : heightM,
        light,
        width: isPath ? widthM : null,
        texture,
      };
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
          "INSERT INTO plan_shapes (brief_id, kind, label, points, position, radius_m, smooth, circle, colour, height_m, light, width_m, texture) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)",
          [
            res.locals.briefId,
            shape.kind,
            shape.label,
            JSON.stringify(shape.points),
            position,
            shape.radius,
            shape.smooth,
            shape.circle,
            shape.colour,
            shape.height,
            shape.light,
            shape.width,
            shape.texture,
          ],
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
