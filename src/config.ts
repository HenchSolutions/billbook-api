import { existsSync } from "fs";
import { resolve } from "path";
import dotenv from "dotenv";

dotenv.config({ quiet: true });

// "Today", statement days and the financial year follow Indian time; hosts like Vercel run in UTC.
process.env.TZ = "Asia/Kolkata";

function parseEnvBool(raw: string | undefined, defaultValue: boolean): boolean {
  if (raw === undefined || raw.trim() === "") return defaultValue;
  const v = raw.trim().toLowerCase();
  if (["1", "true", "yes", "on"].includes(v)) return true;
  if (["0", "false", "no", "off"].includes(v)) return false;
  return defaultValue;
}

const isDev = process.env.NODE_ENV !== "production";

const masterOtpEnabled = parseEnvBool(process.env.MASTER_OTP_ENABLED, isDev);

export const config = {
  port: parseInt(process.env.PORT || "8000", 10),
  nodeEnv: process.env.NODE_ENV || "development",
  isDev,

  masterOtpEnabled,

  loginMasterOtp: process.env.LOGIN_MASTER_OTP?.trim() || "888888",

  jwtSecret: process.env.JWT_SECRET || "dev-secret-min-32-characters-long",
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || "dev-refresh-secret-min-32-characters",
  jwtExpiry: process.env.JWT_EXPIRY || "30m",
  jwtRefreshExpiry: process.env.JWT_REFRESH_EXPIRY || "7d",

  bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS || "10", 10),

  databaseUrl: process.env.DATABASE_URL || "",

  supabaseUrl: process.env.SUPABASE_URL || "",
  supabaseServiceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
  supabaseStorageBucket: process.env.SUPABASE_STORAGE_BUCKET || "invoices",
  openAiApiKey: process.env.OPENAI_API_KEY || "",
  /** AI model strategy: fast model first, escalate to powerful only when quality gate fails. */
  openAiModel: "gpt-4.1-mini",
  openAiTemplateModels: ["gpt-4.1-mini", "gpt-5.4"],
  openAiTemplateRepairModel: "gpt-5.4",
  invoiceTemplateMinQualityDraft: 55,
  invoiceTemplateMinQualityPublish: 80,
  invoiceTemplateDebugLogs: parseEnvBool(process.env.INVOICE_TEMPLATE_DEBUG_LOGS, isDev),

  trialRegistrationValidityDays: parseInt(process.env.TRIAL_REGISTRATION_VALIDITY_DAYS || "30", 10),

  registrationNotifyEmail: process.env.REGISTRATION_NOTIFY_EMAIL?.trim() || "it@henchsolutions.com",
};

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
    if (config.masterOtpEnabled && !process.env.LOGIN_MASTER_OTP?.trim()) {
      errors.push(
        "LOGIN_MASTER_OTP must be set when MASTER_OTP_ENABLED is on in production (do not use the default code)"
      );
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
