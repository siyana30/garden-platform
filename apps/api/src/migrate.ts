import { readdir, readFile } from "node:fs/promises";
import { pool } from "./db.js";

// Runs every .sql file in db/migrations in name order. Files are idempotent.
const migrationsDir = new URL("../../../db/migrations/", import.meta.url);

async function main() {
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  for (const file of files) {
    const sql = await readFile(new URL(file, migrationsDir), "utf8");
    await pool.query(sql);
    console.log(`Applied ${file}`);
  }
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
