import { existsSync } from "fs";
import { resolve } from "path";
import dotenv from "dotenv";

dotenv.config();

export const config = {
  // Server
  port: parseInt(process.env.PORT || "8000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  isDev: process.env.NODE_ENV !== "production",

  /**
   * Development-only: entering this OTP on login verify skips the emailed OTP check.
   * Ignored when `NODE_ENV=production`.
   */
  devLoginMasterOtp: "888888",

  // JWT
  jwtSecret: process.env.JWT_SECRET || "dev-secret-min-32-characters-long",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "dev-refresh-secret-min-32-characters",
  jwtExpiry: process.env.JWT_EXPIRY || "30m",
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || "7d",

  // Bcrypt
  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "10", 10),

  // Database
  databaseUrl: process.env.DATABASE_URL || "",

  // Supabase Storage
  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || "invoices",

  /**
   * When `true`, creating invoices checks subscription plan invoice limits.
   * Default **false** (limits off) until subscriptions are launched; set `SUBSCRIPTION_ENFORCEMENT=true` to enable.
   */
  subscriptionEnforcementEnabled: process.env.SUBSCRIPTION_ENFORCEMENT === "true",
};

/**
 * Validate all required configuration before server starts.
 * Prints friendly messages and exits on failure.
 */
export function validateConfig() {
  const errors: string[] = [];

  if (!config.databaseUrl) {
    errors.push("DATABASE_URL is not set");
  }

  if (!config.isDev) {
    if (!config.jwtSecret || config.jwtSecret.length < 32) {
      errors.push("JWT_SECRET must be at least 32 characters in production");
    }
    if (!config.jwtRefreshSecret || config.jwtRefreshSecret.length < 32) {
      errors.push("JWT_REFRESH_SECRET must be at least 32 characters in production");
    }
  }

  if (errors.length > 0) {
    const envExists = existsSync(resolve(process.cwd(), ".env"));

    console.error("\n╔══════════════════════════════════════════════════╗");
    console.error("║           ❌  CONFIGURATION ERROR                ║");
    console.error("╚══════════════════════════════════════════════════╝\n");

    errors.forEach((err) => console.error(`  • ${err}`));

    if (!envExists) {
      console.error("\n  No .env file found. Create one:");
      console.error("  cp .env.example .env");
    } else {
      console.error("\n  Check your .env file for missing values.");
    }

    console.error("\n  Example .env:");
    console.error("  DATABASE_URL=postgresql://postgres:postgres@localhost:5432/billbook");
    console.error("  JWT_SECRET=your-secret-key-at-least-32-characters-long");
    console.error("");

    process.exit(1);
  }
}
