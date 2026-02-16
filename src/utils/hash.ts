import crypto from "crypto";
import bcryptjs from "bcryptjs";
import { config } from "../config.js";

export const hashPassword = async (password: string): Promise<string> => {
  return bcryptjs.hash(password, config.bcryptRounds);
};

export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
  return bcryptjs.compare(password, hash);
};

/**
 * Hash a token with SHA-256 for DB storage.
 * WHY: We store a hash (not the raw JWT) in the DB so a database leak
 * does not expose usable refresh tokens. SHA-256 is sufficient here because
 * refresh tokens have high entropy (signed JWTs) — unlike passwords, they
 * don't need bcrypt's slow hashing.
 */
export const hashToken = (token: string): string => {
  return crypto.createHash("sha256").update(token).digest("hex");
};
