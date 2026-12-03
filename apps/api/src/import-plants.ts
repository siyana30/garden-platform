import { pool } from "./db.js";
import { MANUAL_PLANTS, type ManualPlant } from "./plant-manual.js";
import { PLANT_SEED, type PlantKind, type SeedPlant } from "./plant-seed.js";

// Fills the plant catalogue. Names, family and height come from Trefle. Hardiness, sun, moisture and
// drought tolerance come from plant-manual.ts, a provisional draft. Every row is stored with reviewed = false
// until a person has checked it.
//   TREFLE_API_TOKEN=... DATABASE_URL=... npm run import-plants
//   add --dry-run to print what would be stored without writing to the database.
//   add --update to overwrite species already in the catalogue (reviewed flags are kept).

const TREFLE = "https://trefle.io/api/v1";
const TREFLE_DELAY_MS = 1100; // Trefle allows about 60 requests a minute

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const update = args.has("--update");

const trefleKey = process.env.TREFLE_API_TOKEN;
if (!trefleKey) {
  console.error("Set TREFLE_API_TOKEN before running the import.");
  process.exit(1);
}

interface PlantRecord {
  scientificName: string;
  commonName: string;
  family: string | null;
  kind: PlantKind;
  hardyZone: number;
  heightM: number | null;
  sun: ManualPlant["sun"];
  moisture: ManualPlant["moisture"];
  droughtTolerant: boolean;
  sourceId: string;
}

// Fetches a URL and returns its JSON. Waits and retries when rate limited (429).
// Errors name the endpoint, never the key.
async function getJson(url: string, headers: globalThis.Record<string, string> = {}): Promise<any> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers });
    if (res.status === 429 && attempt <= 4) {
      const wait = Number(res.headers.get("retry-after")) * 1000 || 10000 * attempt;
      console.log(`  rate limited by ${new URL(url).host}, waiting ${Math.round(wait / 1000)} s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${new URL(url).pathname}`);
    return res.json();
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

// Trefle: find the species by name, then read its height and family.
async function fromTrefle(name: string) {
  const search = await getJson(`${TREFLE}/species/search?q=${encodeURIComponent(name)}`, {
    Authorization: `Bearer ${trefleKey}`,
  });
  const match = (search.data ?? []).find((s: any) => sameName(s.scientific_name ?? "", name));
  if (!match) return null;
  const detail = await getJson(`${TREFLE}/species/${match.id}`, { Authorization: `Bearer ${trefleKey}` });
  const species = detail.data ?? match;
  // Trefle gives the height in centimetres. The typical (average) height is preferred over the maximum.
  const heightCm = species.specifications?.average_height?.cm ?? species.specifications?.maximum_height?.cm;
  return {
    id: species.id as number,
    commonName: (species.common_name as string | null) ?? "",
    family: (species.family as string | null) ?? null,
    heightM: typeof heightCm === "number" ? Math.round(heightCm) / 100 : null,
  };
}

// Returns the record, or the reason it was skipped. Checks the drafted data first, so no Trefle
// request is spent on a plant that has no drafted data.
async function build(seed: SeedPlant): Promise<PlantRecord | { skip: string }> {
  const manual = MANUAL_PLANTS[seed.scientificName];
  if (!manual) return { skip: "no drafted growing data in plant-manual.ts" };

  const names = [seed.scientificName, ...(seed.synonyms ?? [])];
  let trefle: Awaited<ReturnType<typeof fromTrefle>> = null;
  let used = seed.scientificName;
  for (const name of names) {
    trefle = await fromTrefle(name);
    await sleep(TREFLE_DELAY_MS);
    if (trefle) {
      used = name;
      break;
    }
  }
  if (!trefle) return { skip: "not found in Trefle" };

  return {
    scientificName: used,
    commonName: trefle.commonName,
    family: trefle.family,
    kind: seed.kind,
    hardyZone: manual.hardyZone,
    heightM: manual.heightM ?? trefle.heightM,
    sun: manual.sun,
    moisture: manual.moisture,
    droughtTolerant: manual.droughtTolerant,
    sourceId: `trefle:${trefle.id}`,
  };
}

async function save(r: PlantRecord): Promise<"inserted" | "updated" | "kept"> {
  const conflict = update
    ? `do update set common_name = excluded.common_name, family = excluded.family, kind = excluded.kind,
         hardy_zone = excluded.hardy_zone, height_m = excluded.height_m, sun = excluded.sun,
         moisture = excluded.moisture, drought_tolerant = excluded.drought_tolerant,
         source = excluded.source, source_id = excluded.source_id, licence = excluded.licence,
         updated_at = now()`
    : "do nothing";
  const result = await pool.query(
    `insert into plant_species
       (scientific_name, common_name, family, kind, hardy_zone, height_m, sun, moisture, drought_tolerant,
        source, source_id, licence)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9,
             'Trefle; drafted growing data (plant-manual.ts)', $10,
             'Trefle CC-BY-4.0; drafted values, not yet checked')
     on conflict (scientific_name) ${conflict}
     returning (xmax = 0) as inserted`,
    [r.scientificName, r.commonName, r.family, r.kind, r.hardyZone, r.heightM, r.sun, r.moisture, r.droughtTolerant, r.sourceId],
  );
  if (result.rowCount === 0) return "kept";
  return result.rows[0].inserted ? "inserted" : "updated";
}

async function main() {
  const counts = { inserted: 0, updated: 0, kept: 0, skipped: 0 };
  const skipped: string[] = [];

  for (const seed of PLANT_SEED) {
    try {
      const result = await build(seed);
      if ("skip" in result) {
        counts.skipped++;
        skipped.push(`${seed.scientificName}: ${result.skip}`);
        continue;
      }
      if (dryRun) {
        console.log(JSON.stringify(result));
        counts.inserted++;
        continue;
      }
      counts[await save(result)]++;
    } catch (err) {
      counts.skipped++;
      skipped.push(`${seed.scientificName}: ${err instanceof Error ? err.message : "error"}`);
    }
  }

  console.log(
    `\nDone${dryRun ? " (dry run, nothing written)" : ""}: ${counts.inserted} new, ${counts.updated} updated, ` +
      `${counts.kept} already there, ${counts.skipped} skipped.`,
  );
  for (const line of skipped) console.log(`  skipped ${line}`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
