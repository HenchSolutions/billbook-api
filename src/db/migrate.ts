import "dotenv/config";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

/** Avoid `./drizzle` resolving to the wrong folder when cwd is not the repo root (IDE tasks, monorepos). */
const migrationsFolder = join(dirname(fileURLToPath(import.meta.url)), "../../drizzle");

function logDatabaseTarget(urlString: string): void {
  try {
    const u = new URL(urlString.replace(/^postgres(ql)?:/i, "http:"));
    const dbName = u.pathname.replace(/^\//, "").split("?")[0] || "(unknown db)";
    const host = u.hostname || "?";
    const port = u.port ? `:${u.port}` : "";
    console.log(`📍 Migrating: ${host}${port} / ${dbName}`);
    const isTxPooler = u.port === "6543" || /\.pooler\.supabase\.com$/i.test(u.hostname);
    if (isTxPooler) {
      console.warn(
        "⚠️  You are using a transaction pooler URL (often :6543). Migrations can report success without applying DDL.\n" +
          "   Use the direct Postgres URL (session mode, usually port 5432) from Supabase → Project Settings → Database, e.g. `DATABASE_URL_MIGRATE`, then:\n" +
          '   DATABASE_URL="$DATABASE_URL_MIGRATE" bun run db:migrate'
      );
    }
  } catch {
    console.log("📍 DATABASE_URL is set (could not parse host/db for logging)");
  }
}

const runMigrations = async () => {
  /** Prefer direct/session URL for DDL; app can keep using the pooler (e.g. Supabase :6543). */
  const databaseUrl = process.env.DATABASE_URL_MIGRATE?.trim() || process.env.DATABASE_URL;

  if (!databaseUrl) {
    console.error("❌ DATABASE_URL (or DATABASE_URL_MIGRATE) is required");
    process.exit(1);
  }

  if (process.env.DATABASE_URL_MIGRATE?.trim()) {
    console.log("ℹ️  Using DATABASE_URL_MIGRATE for migrations");
  }

  logDatabaseTarget(databaseUrl);
  console.log(`📂 Migrations folder: ${migrationsFolder}`);
  console.log("🔄 Running database migrations...");

  const pool = new Pool({ connectionString: databaseUrl });

  try {
    const db = drizzle(pool);
    await migrate(db, { migrationsFolder });
    console.log("✅ Migrations completed successfully");
  } catch (error) {
    console.error("❌ Migration failed:", error);
    process.exit(1);
  } finally {
    await pool.end();
  }
};

runMigrations();
