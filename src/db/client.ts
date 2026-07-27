import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { config } from "../config.js";
import * as schema from "./schema/index.js";

/** Vercel/serverless: keep pool tiny so cold starts don't exhaust Postgres. */
const isServerless = Boolean(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

const pool = new Pool({
  connectionString: config.databaseUrl,
  max: isServerless ? 1 : 20,
  idleTimeoutMillis: isServerless ? 5000 : 30000,
  connectionTimeoutMillis: 5000,
});

pool.on("error", (err) => {
  console.error("Unexpected database pool error:", err);
});

export const db = drizzle(pool, { schema });
export { pool };
