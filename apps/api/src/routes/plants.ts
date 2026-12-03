import express, { type NextFunction, type Request, type Response } from "express";
import { requireDesigner } from "../auth.js";
import { pool } from "../db.js";
import { ownsBrief } from "./sites.js";

type Handler = (req: Request, res: Response) => Promise<void>;
const route = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
  handler(req, res).catch(next);
};

// Which plant light needs fit each amount of sun on an area. A full-sun plant also copes with part sun,
// and a part-sun plant also copes with shade. A shade plant is only planted where it is shaded.
const SUN_FOR_AREA: Record<string, string[]> = {
  full: ["full", "part"],
  part: ["part", "shade"],
  shade: ["shade"],
};

export const plantsRouter = express.Router({ mergeParams: true });
plantsRouter.use(requireDesigner);
plantsRouter.use(ownsBrief);

// Plants that survive the site's USDA zone and suit the sun on an area.
// Query: zone (for example "7b" or "7"), area (full, part or shade).
plantsRouter.get(
  "/",
  route(async (req, res) => {
    const zone = Number.parseInt(String(req.query.zone ?? ""), 10);
    const area = String(req.query.area ?? "");
    if (!(zone >= 1 && zone <= 13)) {
      res.status(400).json({ error: "zone must be a USDA zone from 1 to 13" });
      return;
    }
    const sunLevels = SUN_FOR_AREA[area];
    if (!sunLevels) {
      res.status(400).json({ error: "area must be full, part or shade" });
      return;
    }
    const { rows } = await pool.query(
      `SELECT scientific_name, common_name, family, kind, hardy_zone, height_m, spread_m, sun, moisture,
              drought_tolerant, flower_colour, foliage_colour, reviewed
         FROM plant_species
        WHERE hardy_zone <= $1 AND sun = ANY($2)
        ORDER BY kind, common_name, scientific_name`,
      [zone, sunLevels],
    );
    res.json({
      plants: rows.map((row) => ({
        scientificName: row.scientific_name,
        commonName: row.common_name,
        family: row.family,
        kind: row.kind,
        hardyZone: row.hardy_zone,
        heightM: row.height_m === null ? null : Number(row.height_m),
        spreadM: row.spread_m === null ? null : Number(row.spread_m),
        sun: row.sun,
        moisture: row.moisture,
        droughtTolerant: row.drought_tolerant,
        flowerColour: row.flower_colour,
        foliageColour: row.foliage_colour,
        reviewed: row.reviewed,
      })),
    });
  }),
);
