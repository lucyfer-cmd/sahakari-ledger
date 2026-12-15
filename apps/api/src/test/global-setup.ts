import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

/** Rebuild the test database from the real migration files before the tests run. */
export default async function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) return;

  const databaseName = new URL(url).pathname.replace("/", "");
  if (!databaseName.includes("test")) {
    throw new Error(
      `Refusing to reset "${databaseName}": the test database name must contain "test" so a real database is never wiped.`,
    );
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query("DROP SCHEMA public CASCADE; CREATE SCHEMA public;");
    const migrationsDir = join(__dirname, "../../prisma/migrations");
    const folders = readdirSync(migrationsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const folder of folders) {
      await client.query(readFileSync(join(migrationsDir, folder, "migration.sql"), "utf8"));
    }
  } finally {
    await client.end();
  }
}
