import { readdir, readFile } from "node:fs/promises";
import { pool } from "./db.js";

// Runs each .sql file in db/migrations once, in name order, and records it in schema_migrations.
// Some migrations change data (008 rescales the plot values), so they must never run twice.
//
// Databases that existed before this table was added already have 001 to 008 applied. They are
// recorded as applied here, so only the newer files run on them.
const APPLIED_BEFORE_TRACKING = [
  "001_init.sql",
  "002_maintenance_scale.sql",
  "003_zone_names.sql",
  "004_lifestyle_tags.sql",
  "005_site_map.sql",
  "006_garden_styles.sql",
  "007_plot_inputs.sql",
  "008_plot_percent.sql",
];

const migrationsDir = new URL("../../../db/migrations/", import.meta.url);

async function main() {
  const client = await pool.connect();
  try {
    const tracked = (await client.query<{ exists: boolean }>(
      "SELECT to_regclass('schema_migrations') IS NOT NULL AS exists",
    )).rows[0].exists;
    const hasBriefs = (await client.query<{ exists: boolean }>(
      "SELECT to_regclass('briefs') IS NOT NULL AS exists",
    )).rows[0].exists;

    await client.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        filename   text PRIMARY KEY,
        applied_at timestamptz NOT NULL DEFAULT now()
      )`);

    if (!tracked && hasBriefs) {
      for (const file of APPLIED_BEFORE_TRACKING) {
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1) ON CONFLICT DO NOTHING", [file]);
      }
      console.log("Existing database: recorded 001 to 008 as already applied.");
    }

    const done = new Set(
      (await client.query<{ filename: string }>("SELECT filename FROM schema_migrations")).rows.map((r) => r.filename),
    );
    const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();

    let ran = 0;
    for (const file of files) {
      if (done.has(file)) continue;
      const sql = await readFile(new URL(file, migrationsDir), "utf8");
      await client.query("BEGIN");
      try {
        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (filename) VALUES ($1)", [file]);
        await client.query("COMMIT");
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
      console.log(`Applied ${file}`);
      ran += 1;
    }
    if (ran === 0) console.log("No new migrations.");
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
