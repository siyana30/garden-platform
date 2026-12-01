import { Router, type NextFunction, type Request, type Response } from "express";
import { requireDesigner } from "../auth.js";
import { pool } from "../db.js";
import { parseBrief } from "../validation.js";

export const briefsRouter = Router();
briefsRouter.use(requireDesigner);

// Express 4 does not catch errors from async handlers, so pass them to next().
type Handler = (req: Request, res: Response) => Promise<void>;
const route = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
  handler(req, res).catch(next);
};

interface BriefRow {
  id: string;
  client_name: string;
  household_size: number;
  lifestyle: string;
  lifestyle_tags: string[];
  zones_wanted: string[];
  budget_min: number | null;
  budget_max: number | null;
  currency: string;
  maintenance_tolerance: string;
  status: string;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

// The overview list also carries where the project is and how far it has got.
interface ProjectRow extends BriefRow {
  place_name: string | null;
  country: string | null;
  has_location: boolean;
  style_count: number;
}

function toBrief(row: BriefRow) {
  return {
    id: row.id,
    clientName: row.client_name,
    householdSize: row.household_size,
    lifestyle: row.lifestyle,
    lifestyleTags: row.lifestyle_tags,
    zonesWanted: row.zones_wanted,
    budgetMin: row.budget_min,
    budgetMax: row.budget_max,
    currency: row.currency,
    maintenanceTolerance: row.maintenance_tolerance,
    status: row.status,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

briefsRouter.get(
  "/",
  route(async (_req, res) => {
    const { rows } = await pool.query<ProjectRow>(
      `SELECT b.*, s.place_name, s.country,
         COALESCE(s.latitude IS NOT NULL, false) AS has_location,
         (SELECT count(*)::int FROM brief_styles bs WHERE bs.brief_id = b.id) AS style_count
       FROM briefs b
       LEFT JOIN sites s ON s.brief_id = b.id
       WHERE b.designer_id = $1
       ORDER BY b.updated_at DESC`,
      [res.locals.designerId],
    );
    res.json(
      rows.map((row) => ({
        ...toBrief(row),
        placeName: row.place_name,
        country: row.country,
        hasLocation: row.has_location,
        styleCount: row.style_count,
      })),
    );
  }),
);

briefsRouter.post(
  "/",
  route(async (req, res) => {
    const parsed = parseBrief(req.body);
    if (!parsed.ok) {
      res.status(400).json({ errors: parsed.errors });
      return;
    }
    const b = parsed.value;
    const { rows } = await pool.query<BriefRow>(
      `INSERT INTO briefs (designer_id, client_name, household_size, lifestyle, zones_wanted,
         budget_min, budget_max, currency, maintenance_tolerance, lifestyle_tags)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        res.locals.designerId,
        b.clientName,
        b.householdSize,
        b.lifestyle,
        b.zonesWanted,
        b.budgetMin,
        b.budgetMax,
        b.currency,
        b.maintenanceTolerance,
        b.lifestyleTags,
      ],
    );
    res.status(201).json(toBrief(rows[0]));
  }),
);

briefsRouter.get(
  "/:id",
  route(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) {
      res.status(404).json({ error: "Brief not found." });
      return;
    }
    const { rows } = await pool.query<BriefRow>(
      "SELECT * FROM briefs WHERE id = $1 AND designer_id = $2",
      [id, res.locals.designerId],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Brief not found." });
      return;
    }
    res.json(toBrief(rows[0]));
  }),
);

briefsRouter.put(
  "/:id",
  route(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) {
      res.status(404).json({ error: "Brief not found." });
      return;
    }
    const parsed = parseBrief(req.body);
    if (!parsed.ok) {
      res.status(400).json({ errors: parsed.errors });
      return;
    }
    const b = parsed.value;
    const { rows } = await pool.query<BriefRow>(
      `UPDATE briefs SET client_name = $3, household_size = $4, lifestyle = $5, zones_wanted = $6,
         budget_min = $7, budget_max = $8, currency = $9, maintenance_tolerance = $10,
         lifestyle_tags = $11, updated_at = now()
       WHERE id = $1 AND designer_id = $2
       RETURNING *`,
      [
        id,
        res.locals.designerId,
        b.clientName,
        b.householdSize,
        b.lifestyle,
        b.zonesWanted,
        b.budgetMin,
        b.budgetMax,
        b.currency,
        b.maintenanceTolerance,
        b.lifestyleTags,
      ],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Brief not found." });
      return;
    }
    res.json(toBrief(rows[0]));
  }),
);

// Completing a project needs everything the four steps collect: a name, a location and a style.
briefsRouter.post(
  "/:id/complete",
  route(async (req, res) => {
    const id = String(req.params.id);
    if (!UUID.test(id)) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    const { rows } = await pool.query<{ client_name: string; has_location: boolean; style_count: number }>(
      `SELECT b.client_name,
         COALESCE(s.latitude IS NOT NULL, false) AS has_location,
         (SELECT count(*)::int FROM brief_styles bs WHERE bs.brief_id = b.id) AS style_count
       FROM briefs b
       LEFT JOIN sites s ON s.brief_id = b.id
       WHERE b.id = $1 AND b.designer_id = $2`,
      [id, res.locals.designerId],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "Project not found." });
      return;
    }
    const problems: string[] = [];
    if (!rows[0].client_name.trim()) problems.push("Add a client name in the brief first.");
    if (!rows[0].has_location) problems.push("Choose the location on the site map first.");
    if (rows[0].style_count === 0) problems.push("Choose at least one garden style first.");
    if (problems.length > 0) {
      res.status(400).json({ errors: problems });
      return;
    }
    const updated = await pool.query<BriefRow>(
      `UPDATE briefs SET status = 'complete', completed_at = now(), updated_at = now()
       WHERE id = $1 AND designer_id = $2
       RETURNING *`,
      [id, res.locals.designerId],
    );
    res.json(toBrief(updated.rows[0]));
  }),
);
