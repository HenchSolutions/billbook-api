import type { Request, Response } from "express";
import { createApp } from "../src/app.js";

/**
 * Vercel serverless entry (Node.js runtime — not Bun).
 *
 * Vercel’s Bun runtime crashes this app at link time with:
 *   TypeError: Requested module is not instantiated yet
 * due to ESM cycles in Drizzle schema + React PDF imports.
 */
const app = createApp();

export default function handler(req: Request, res: Response) {
  return app(req, res);
}
