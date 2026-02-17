/// <reference types="node" />
import { defineConfig } from "drizzle-kit";

export default defineConfig({
  // IMPORTANT: We point drizzle-kit at compiled JS output so Node resolution
  // can resolve the ".js" import specifiers used in the NodeNext TS sources.
  schema: "./dist/db/schema/index.js",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL || "",
  },
  verbose: true,
  strict: true,
});
