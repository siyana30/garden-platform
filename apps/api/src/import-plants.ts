import { pool } from "./db.js";
import { PLANT_SEED, type PlantKind, type SeedPlant } from "./plant-seed.js";

// Fills the plant catalogue from Trefle (taxonomy, height) and Perenual (hardiness, sun, water).
// Run it on your own computer, with the keys passed for that one run:
//   TREFLE_API_TOKEN=... PERENUAL_API_KEY=... DATABASE_URL=... npm run import-plants
//   add --dry-run to print what would be stored without writing to the database.
//   add --update to overwrite species already in the catalogue (reviewed flags are kept).

const TREFLE = "https://trefle.io/api/v1";
const PERENUAL = "https://perenual.com/api/v2";
const TREFLE_DELAY_MS = 1100; // Trefle allows about 60 requests a minute
const PERENUAL_DELAY_MS = 3000; // Perenual's free plan allows far fewer requests

const args = new Set(process.argv.slice(2));
const dryRun = args.has("--dry-run");
const update = args.has("--update");

const trefleKey = process.env.TREFLE_API_TOKEN;
const perenualKey = process.env.PERENUAL_API_KEY;
if (!trefleKey || !perenualKey) {
  console.error("Set TREFLE_API_TOKEN and PERENUAL_API_KEY before running the import.");
  process.exit(1);
}

interface PlantRecord {
  scientificName: string;
  commonName: string;
  family: string | null;
  kind: PlantKind;
  hardyZone: number;
  heightM: number | null;
  sun: "full" | "part" | "shade";
  moisture: "dry" | "medium" | "wet";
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

// Perenual: find the species by name, then read hardiness, sun and watering.
async function fromPerenual(name: string) {
  const search = await getJson(`${PERENUAL}/species-list?key=${perenualKey}&q=${encodeURIComponent(name)}`);
  const match = (search.data ?? []).find((s: any) =>
    (Array.isArray(s.scientific_name) ? s.scientific_name : [s.scientific_name]).some((n: string) => sameName(n ?? "", name)),
  );
  if (!match) return null;
  const detail = await getJson(`${PERENUAL}/species/details/${match.id}?key=${perenualKey}`);
  return detail as any;
}

// Perenual's sunlight list may hold several values. The first full, part or shade value wins.
function sunFrom(values: string[]): "full" | "part" | "shade" | null {
  const text = values.map((v) => v.toLowerCase()).join("|");
  if (text.includes("full sun")) return "full";
  if (text.includes("part")) return "part";
  if (text.includes("shade")) return "shade";
  return null;
}

function moistureFrom(watering: string): "dry" | "medium" | "wet" | null {
  const w = watering.toLowerCase();
  if (w === "frequent") return "wet";
  if (w === "average") return "medium";
  if (w === "minimum" || w === "none") return "dry";
  return null;
}

// Returns the record, or the reason it was skipped. Tries the current name, then older synonyms.
async function build(seed: SeedPlant): Promise<PlantRecord | { skip: string }> {
  const names = [seed.scientificName, ...(seed.synonyms ?? [])];
  let trefle: Awaited<ReturnType<typeof fromTrefle>> = null;
  let perenual: any = null;
  let used = seed.scientificName;
  for (const name of names) {
    if (!trefle) {
      trefle = await fromTrefle(name);
      await sleep(TREFLE_DELAY_MS);
    }
    if (!perenual) {
      perenual = await fromPerenual(name);
      await sleep(PERENUAL_DELAY_MS);
    }
    if (trefle || perenual) {
      used = name;
      break;
    }
  }

  if (!trefle && !perenual) return { skip: "not found in Trefle or Perenual" };
  const minZone = Number.parseInt(perenual?.hardiness?.min ?? "", 10);
  if (!Number.isFinite(minZone)) return { skip: "no USDA hardiness zone in Perenual" };
  const sun = sunFrom(perenual?.sunlight ?? []);
  if (!sun) return { skip: "no sun requirement in Perenual" };
  const moisture = moistureFrom(perenual?.watering ?? "");
  if (!moisture) return { skip: "no watering level in Perenual" };

  return {
    scientificName: used,
    commonName: trefle?.commonName || perenual?.common_name || "",
    family: trefle?.family ?? perenual?.family ?? null,
    kind: seed.kind,
    hardyZone: Math.min(13, Math.max(1, minZone)),
    heightM: trefle?.heightM ?? null,
    sun,
    moisture,
    droughtTolerant: (perenual?.watering ?? "").toLowerCase() === "minimum",
    sourceId: `trefle:${trefle?.id ?? "-"};perenual:${perenual?.id ?? "-"}`,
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
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'Trefle; Perenual', $10,
             'Trefle CC-BY-4.0; Perenual terms of use')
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
