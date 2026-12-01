import express, { type NextFunction, type Request, type Response } from "express";
import { requireDesigner } from "../auth.js";
import { pool } from "../db.js";
import { summarizeClimate, type DailyRecords } from "../site-data.js";
import { GARDEN_STYLES, MAX_GARDEN_STYLES } from "../garden-styles.js";
import { recommendStyles } from "../recommend.js";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const KINDS = ["sketch", "cadastral", "other"] as const;
const CLIMATE_FROM = "2015-01-01";
// The archive lags a few days behind real time, so the record ends a week ago.
const climateTo = () => new Date(Date.now() - 7 * 86400000).toISOString().slice(0, 10);

type Handler = (req: Request, res: Response) => Promise<void>;
const route = (handler: Handler) => (req: Request, res: Response, next: NextFunction) => {
  handler(req, res).catch(next);
};

// Every site route belongs to one brief. Check it belongs to the signed-in designer first.
export function ownsBrief(req: Request, res: Response, next: NextFunction) {
  const briefId = String(req.params.briefId);
  if (!UUID.test(briefId)) {
    res.status(404).json({ error: "Brief not found." });
    return;
  }
  pool
    .query("SELECT id FROM briefs WHERE id = $1 AND designer_id = $2", [briefId, res.locals.designerId])
    .then(({ rows }) => {
      if (rows.length === 0) {
        res.status(404).json({ error: "Brief not found." });
        return;
      }
      res.locals.briefId = briefId;
      next();
    })
    .catch(next);
}

// Recognise the file type from its first bytes, not from the name the browser sends.
function sniffMime(bytes: Buffer): string | null {
  if (bytes.subarray(0, 4).toString("latin1") === "%PDF") return "application/pdf";
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "image/jpeg";
  if (bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP") {
    return "image/webp";
  }
  return null;
}

interface SiteRow {
  place_name: string;
  country: string;
  latitude: number | null;
  longitude: number | null;
  elevation_m: number | null;
  soil_texture: number | null;
  vegetation_density: number | null;
  garden_area_m2: number | null;
}

// A slider answer is a whole percentage from 0 to 100, or null for "not sure".
function parsePercent(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 100 ? n : null;
}

interface FileRow {
  id: string;
  kind: string;
  file_name: string;
  mime_type: string;
  size_bytes: number;
  created_at: Date;
}

function toFile(row: FileRow) {
  return {
    id: row.id,
    kind: row.kind,
    fileName: row.file_name,
    mimeType: row.mime_type,
    sizeBytes: row.size_bytes,
    createdAt: row.created_at,
  };
}

async function loadSite(briefId: string) {
  const { rows: siteRows } = await pool.query<SiteRow>(
    "SELECT place_name, country, latitude, longitude, elevation_m, soil_texture, vegetation_density, garden_area_m2 FROM sites WHERE brief_id = $1",
    [briefId],
  );
  const { rows: fileRows } = await pool.query<FileRow>(
    "SELECT id, kind, file_name, mime_type, size_bytes, created_at FROM site_files WHERE brief_id = $1 ORDER BY created_at",
    [briefId],
  );
  const site = siteRows[0];
  return {
    placeName: site?.place_name ?? "",
    country: site?.country ?? "",
    latitude: site?.latitude ?? null,
    longitude: site?.longitude ?? null,
    elevationM: site?.elevation_m ?? null,
    soilTexture: site?.soil_texture ?? null,
    vegetationDensity: site?.vegetation_density ?? null,
    gardenAreaM2: site?.garden_area_m2 ?? null,
    files: fileRows.map(toFile),
  };
}

export const siteRouter = express.Router({ mergeParams: true });
siteRouter.use(requireDesigner);
siteRouter.use(ownsBrief);

siteRouter.get(
  "/",
  route(async (_req, res) => {
    res.json(await loadSite(res.locals.briefId));
  }),
);

// Height above sea level. Open-Meteo (Copernicus 90 m) first, then OpenTopoData (EU-DEM 25 m).
// Returns null if both fail, so saving the location never depends on it.
async function elevationAt(latitude: number, longitude: number): Promise<number | null> {
  try {
    const upstream = await fetch(
      `https://api.open-meteo.com/v1/elevation?latitude=${latitude}&longitude=${longitude}`,
    );
    if (!upstream.ok) throw new Error(`Open-Meteo returned ${upstream.status}`);
    const value = ((await upstream.json()) as { elevation?: unknown[] }).elevation?.[0];
    if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
    throw new Error("Open-Meteo sent no elevation");
  } catch (err) {
    console.warn("Elevation: Open-Meteo failed, trying OpenTopoData.", err);
  }
  try {
    const upstream = await fetch(`https://api.opentopodata.org/v1/eudem25m?locations=${latitude},${longitude}`);
    if (!upstream.ok) throw new Error(`OpenTopoData returned ${upstream.status}`);
    const value = ((await upstream.json()) as { results?: { elevation?: unknown }[] }).results?.[0]?.elevation;
    if (typeof value === "number" && Number.isFinite(value)) return Math.round(value);
    throw new Error("OpenTopoData sent no elevation");
  } catch (err) {
    console.error("Elevation: both sources failed.", err);
    return null;
  }
}

siteRouter.put(
  "/",
  route(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const errors: string[] = [];
    const placeName = typeof body.placeName === "string" ? body.placeName.trim() : "";
    const country = typeof body.country === "string" ? body.country.trim() : "";
    const latitude = Number(body.latitude);
    const longitude = Number(body.longitude);
    const elevation = body.elevationM === null || body.elevationM === undefined ? null : Number(body.elevationM);

    if (!placeName) errors.push("Choose a place from the search results.");
    if (placeName.length > 200) errors.push("Place name must be 200 characters or fewer.");
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) errors.push("Latitude is out of range.");
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) errors.push("Longitude is out of range.");
    if (elevation !== null && !Number.isFinite(elevation)) errors.push("Elevation must be a number.");
    if (errors.length > 0) {
      res.status(400).json({ errors });
      return;
    }

    const storedElevation = elevation ?? (await elevationAt(latitude, longitude));

    await pool.query(
      `INSERT INTO sites (brief_id, place_name, country, latitude, longitude, elevation_m)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (brief_id) DO UPDATE SET place_name = EXCLUDED.place_name, country = EXCLUDED.country,
         latitude = EXCLUDED.latitude, longitude = EXCLUDED.longitude, elevation_m = EXCLUDED.elevation_m,
         updated_at = now()`,
      [res.locals.briefId, placeName, country, latitude, longitude, storedElevation],
    );
    res.json(await loadSite(res.locals.briefId));
  }),
);

// Total garden area in square metres, saved from the site step. Null clears it.
siteRouter.put(
  "/area",
  route(async (req, res) => {
    const raw = (req.body ?? {}).gardenAreaM2;
    const empty = raw === null || raw === undefined || raw === "";
    const area = empty ? null : Number(raw);
    if (!empty && (!Number.isInteger(area) || area! < 1 || area! > 1000000)) {
      res.status(400).json({ error: "Enter the garden area in whole square metres (1 to 1,000,000)." });
      return;
    }
    const result = await pool.query(
      "UPDATE sites SET garden_area_m2 = $2, updated_at = now() WHERE brief_id = $1",
      [res.locals.briefId, area],
    );
    if (result.rowCount === 0) {
      res.status(400).json({ error: "Choose the location first." });
      return;
    }
    res.json(await loadSite(res.locals.briefId));
  }),
);

// Soil and vegetation density for the site, saved from the style step.
siteRouter.put(
  "/plot",
  route(async (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const soil = parsePercent(body.soilTexture);
    const density = parsePercent(body.vegetationDensity);
    const soilGiven = body.soilTexture !== null && body.soilTexture !== undefined && body.soilTexture !== "";
    const densityGiven = body.vegetationDensity !== null && body.vegetationDensity !== undefined && body.vegetationDensity !== "";
    if ((soilGiven && soil === null) || (densityGiven && density === null)) {
      res.status(400).json({ error: "The plot values run from 0 to 100%." });
      return;
    }
    const result = await pool.query(
      "UPDATE sites SET soil_texture = $2, vegetation_density = $3, updated_at = now() WHERE brief_id = $1",
      [res.locals.briefId, soil, density],
    );
    if (result.rowCount === 0) {
      res.status(400).json({ error: "Choose the location first." });
      return;
    }
    res.json(await loadSite(res.locals.briefId));
  }),
);

// What we can already say about the place, from historical weather records (2015 to 2024).
// Weather history is cached for a day, since the record changes slowly.
type ClimateResult = ReturnType<typeof summarizeClimate> & { source: string };
const climateCache = new Map<string, { at: number; result: ClimateResult }>();
const CLIMATE_CACHE_MS = 24 * 60 * 60 * 1000;

async function climateFor(latitude: number, longitude: number): Promise<ClimateResult> {
  const key = `${latitude},${longitude}`;
  const cached = climateCache.get(key);
  if (cached && Date.now() - cached.at < CLIMATE_CACHE_MS) return cached.result;

  const url =
    "https://archive-api.open-meteo.com/v1/archive" +
    `?latitude=${latitude}&longitude=${longitude}` +
    `&start_date=${CLIMATE_FROM}&end_date=${climateTo()}` +
    "&daily=temperature_2m_min,temperature_2m_mean,temperature_2m_max,precipitation_sum," +
    "sunshine_duration,et0_fao_evapotranspiration&timezone=auto";
  const upstream = await fetch(url);
  if (!upstream.ok) throw new Error(`Open-Meteo returned ${upstream.status}`);
  const daily = ((await upstream.json()) as { daily?: DailyRecords }).daily;
  if (!daily) throw new Error("Open-Meteo sent no data");

  const result: ClimateResult = {
    ...summarizeClimate(daily),
    source: "Weather history: Open-Meteo (ERA5 reanalysis). Estimates, not a survey.",
  };
  climateCache.set(key, { at: Date.now(), result });
  return result;
}

async function siteCoordinates(briefId: string) {
  const { rows } = await pool.query<SiteRow>(
    "SELECT latitude, longitude, soil_texture, vegetation_density FROM sites WHERE brief_id = $1",
    [briefId],
  );
  const site = rows[0];
  return site && site.latitude !== null && site.longitude !== null ? site : null;
}

siteRouter.get(
  "/climate",
  route(async (_req, res) => {
    const site = await siteCoordinates(res.locals.briefId);
    if (!site) {
      res.status(400).json({ error: "Choose the location first." });
      return;
    }
    try {
      res.json(await climateFor(site.latitude!, site.longitude!));
    } catch (err) {
      console.error("Climate lookup failed:", err);
      res.status(502).json({ error: "The weather service is not available right now. Try again later." });
    }
  }),
);

// Style recommendations: the site's climate, the plot inputs (from the query, so the page can
// update as the scales move) and the brief's lifestyle tags.
siteRouter.get(
  "/recommendations",
  route(async (req, res) => {
    const site = await siteCoordinates(res.locals.briefId);
    if (!site) {
      res.status(400).json({ error: "Choose the location first." });
      return;
    }
    let climate: ClimateResult;
    try {
      climate = await climateFor(site.latitude!, site.longitude!);
    } catch (err) {
      console.error("Climate lookup failed:", err);
      res.status(502).json({ error: "The weather service is not available right now. Try again later." });
      return;
    }
    const { rows } = await pool.query<{ lifestyle_tags: string[] }>(
      "SELECT lifestyle_tags FROM briefs WHERE id = $1",
      [res.locals.briefId],
    );
    const plot = {
      soilPercent: parsePercent(req.query.soilTexture),
      densityPercent: parsePercent(req.query.vegetationDensity),
    };
    res.json({ styles: recommendStyles(climate, plot, rows[0]?.lifestyle_tags ?? []) });
  }),
);

// Uploads go in as the raw file body. The name and kind come in headers.
siteRouter.post(
  "/files",
  express.raw({ type: () => true, limit: MAX_FILE_BYTES }),
  route(async (req, res) => {
    const bytes = req.body;
    if (!Buffer.isBuffer(bytes) || bytes.length === 0) {
      res.status(400).json({ error: "The file is empty." });
      return;
    }
    const mime = sniffMime(bytes);
    if (!mime) {
      res.status(400).json({ error: "Upload a PDF, PNG, JPEG or WebP file." });
      return;
    }
    const kind = String(req.headers["x-file-kind"] ?? "");
    if (!(KINDS as readonly string[]).includes(kind)) {
      res.status(400).json({ error: "Choose what the file is: sketch, cadastral map or other." });
      return;
    }
    let rawName = String(req.headers["x-file-name"] ?? "upload");
    try {
      rawName = decodeURIComponent(rawName);
    } catch {
      // Keep the name as sent if it is not valid percent-encoding.
    }
    const fileName = rawName.replace(/[\\/\r\n]/g, "_").trim().slice(0, 200) || "upload";

    const { rows } = await pool.query<FileRow>(
      `INSERT INTO site_files (brief_id, kind, file_name, mime_type, size_bytes, content)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, kind, file_name, mime_type, size_bytes, created_at`,
      [res.locals.briefId, kind, fileName, mime, bytes.length, bytes],
    );
    res.status(201).json(toFile(rows[0]));
  }),
);

siteRouter.get(
  "/files/:fileId",
  route(async (req, res) => {
    const fileId = String(req.params.fileId);
    if (!UUID.test(fileId)) {
      res.status(404).json({ error: "File not found." });
      return;
    }
    const { rows } = await pool.query<{ file_name: string; mime_type: string; content: Buffer }>(
      "SELECT file_name, mime_type, content FROM site_files WHERE id = $1 AND brief_id = $2",
      [fileId, res.locals.briefId],
    );
    if (rows.length === 0) {
      res.status(404).json({ error: "File not found." });
      return;
    }
    res.setHeader("Content-Type", rows[0].mime_type);
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(rows[0].file_name)}`);
    res.send(rows[0].content);
  }),
);

siteRouter.delete(
  "/files/:fileId",
  route(async (req, res) => {
    const fileId = String(req.params.fileId);
    if (!UUID.test(fileId)) {
      res.status(404).json({ error: "File not found." });
      return;
    }
    const { rowCount } = await pool.query("DELETE FROM site_files WHERE id = $1 AND brief_id = $2", [
      fileId,
      res.locals.briefId,
    ]);
    if (!rowCount) {
      res.status(404).json({ error: "File not found." });
      return;
    }
    res.json({ ok: true });
  }),
);

// Step 3, garden styles: the styles chosen for a brief, up to MAX_GARDEN_STYLES.
export const stylesRouter = express.Router({ mergeParams: true });
stylesRouter.use(requireDesigner);
stylesRouter.use(ownsBrief);

stylesRouter.get(
  "/",
  route(async (_req, res) => {
    const { rows } = await pool.query<{ style: string }>(
      "SELECT style FROM brief_styles WHERE brief_id = $1 ORDER BY style",
      [res.locals.briefId],
    );
    res.json({ styles: rows.map((row) => row.style) });
  }),
);

stylesRouter.put(
  "/",
  route(async (req, res) => {
    const input = req.body?.styles;
    if (!Array.isArray(input) || !input.every((item) => typeof item === "string")) {
      res.status(400).json({ error: "Styles must be a list of style names." });
      return;
    }
    const styles = [...new Set(input as string[])];
    if (styles.length > MAX_GARDEN_STYLES) {
      res.status(400).json({ error: `Choose up to ${MAX_GARDEN_STYLES} styles.` });
      return;
    }
    const unknown = styles.filter((style) => !GARDEN_STYLES.includes(style));
    if (unknown.length > 0) {
      res.status(400).json({ error: "One or more styles are not on the list." });
      return;
    }

    // Replace the whole set in one transaction, so a failed save leaves the old set intact.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("DELETE FROM brief_styles WHERE brief_id = $1", [res.locals.briefId]);
      if (styles.length > 0) {
        await client.query(
          "INSERT INTO brief_styles (brief_id, style) SELECT $1, unnest($2::text[])",
          [res.locals.briefId, styles],
        );
      }
      await client.query("COMMIT");
    } catch (err) {
      await client.query("ROLLBACK");
      throw err;
    } finally {
      client.release();
    }
    res.json({ styles });
  }),
);

// Place search, for the location step. Uses OpenStreetMap Nominatim, limited to Bulgaria,
// so small villages are found as well as towns. Nominatim asks for an identifying User-Agent
// and at most one request per second; a single designer's searches stay well inside that.
export const geoRouter = express.Router();
geoRouter.use(requireDesigner);

geoRouter.get(
  "/search",
  route(async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim() : "";
    if (q.length < 2 || q.length > 100) {
      res.status(400).json({ error: "Type at least 2 characters." });
      return;
    }
    const url =
      "https://nominatim.openstreetmap.org/search" +
      `?q=${encodeURIComponent(q)}&format=jsonv2&addressdetails=1&limit=8` +
      "&countrycodes=bg&accept-language=en,bg";
    type NominatimHit = {
      name?: string;
      display_name?: string;
      lat?: string;
      lon?: string;
      address?: Record<string, string>;
    };
    let hits: NominatimHit[] = [];
    try {
      const upstream = await fetch(url, {
        headers: { "User-Agent": "GardenPlatform/0.1 (site map search)", Accept: "application/json" },
      });
      if (!upstream.ok) throw new Error(`Nominatim returned ${upstream.status}`);
      hits = (await upstream.json()) as NominatimHit[];
    } catch (err) {
      console.error("Place search failed:", err);
      res.status(502).json({ error: "The place search is not available right now. Try again later." });
      return;
    }
    res.json(
      hits
        .filter((h) => h.lat && h.lon)
        .map((h) => {
          const a = h.address ?? {};
          const settlement = a.village ?? a.hamlet ?? a.town ?? a.city ?? a.municipality ?? h.name ?? "";
          return {
            name: settlement || (h.display_name ?? "").split(",")[0],
            admin1: a.municipality ?? a.county ?? a.state ?? null,
            country: a.country ?? "Bulgaria",
            latitude: Number(h.lat),
            longitude: Number(h.lon),
            // Nominatim does not give elevation; the site step shows it only when known.
            elevation: null,
          };
        }),
    );
  }),
);
