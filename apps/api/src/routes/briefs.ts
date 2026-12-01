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
  created_at: Date;
  updated_at: Date;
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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

briefsRouter.get(
  "/",
  route(async (_req, res) => {
    const { rows } = await pool.query<BriefRow>(
      "SELECT * FROM briefs WHERE designer_id = $1 ORDER BY updated_at DESC",
      [res.locals.designerId],
    );
    res.json(rows.map(toBrief));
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
