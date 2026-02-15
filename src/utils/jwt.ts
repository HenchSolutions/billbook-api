import jwt, { Secret, SignOptions } from "jsonwebtoken";
import { config } from "../config";
import { ApiError } from "../constants";
import { IJWTPayload, ITokenPair } from "../interfaces";

export const createTokenPair = (payload: IJWTPayload): ITokenPair => {
  const accessToken = jwt.sign(
    payload,
    config.jwtSecret as Secret,
    {
      expiresIn: config.jwtExpiry,
    } as SignOptions
  );
  const refreshToken = jwt.sign(
    payload,
    config.jwtRefreshSecret as Secret,
    {
      expiresIn: config.jwtRefreshExpiry,
    } as SignOptions
  );

  return {
    accessToken,
    refreshToken,
    expiresIn: config.jwtExpiry,
  };
};

export const verifyAccessToken = (token: string): IJWTPayload => {
  try {
    const decoded = jwt.verify(token, config.jwtSecret);
    return decoded as IJWTPayload;
  } catch {
    throw new ApiError(401, "Invalid or expired access token");
  }
};

export const verifyRefreshToken = (token: string): IJWTPayload => {
  try {
    const decoded = jwt.verify(token, config.jwtRefreshSecret);
    return decoded as IJWTPayload;
  } catch {
    throw new ApiError(401, "Invalid or expired refresh token");
  }
};
