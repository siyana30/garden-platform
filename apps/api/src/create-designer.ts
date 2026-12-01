import { hashPassword } from "./auth.js";
import { pool } from "./db.js";

// Usage: DESIGNER_PASSWORD='...' npm run create-designer -- you@example.com
// The password comes from the environment so it does not end up in shell history.
async function main() {
  const email = process.argv[2]?.trim().toLowerCase();
  const password = process.env.DESIGNER_PASSWORD;

  if (!email || !password) {
    console.error("Usage: DESIGNER_PASSWORD='...' npm run create-designer -- <email>");
    process.exit(1);
  }
  if (password.length < 12) {
    console.error("The password must be at least 12 characters.");
    process.exit(1);
  }

  const hash = await hashPassword(password);
  await pool.query(
    `INSERT INTO designers (email, password_hash) VALUES ($1, $2)
     ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash`,
    [email, hash],
  );
  console.log(`Designer ${email} is ready.`);
  await pool.end();
}

main().catch(async (err) => {
  console.error(err);
  await pool.end();
  process.exit(1);
});
