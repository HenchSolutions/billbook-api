import bcryptjs from "bcryptjs";
import { config } from "../config";

export const hashPassword = async (password: string): Promise<string> => {
  return bcryptjs.hash(password, config.bcryptRounds);
};

export const verifyPassword = async (password: string, hash: string): Promise<boolean> => {
  return bcryptjs.compare(password, hash);
};
