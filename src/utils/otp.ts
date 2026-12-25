import { randomInt } from "crypto";

/**
 * OTP utility for generating and validating one-time passwords
 */

export class OtpService {
  /**
   * Generate a random 6-digit OTP
   */
  generateOtp(): string {
    return randomInt(100000, 1000000).toString();
  }

  /**
   * Get OTP expiry time in milliseconds from now
   * Default: 10 minutes
   */
  getOtpExpiry(expiresInMinutes: number = 10): Date {
    const now = new Date();
    return new Date(now.getTime() + expiresInMinutes * 60 * 1000);
  }

  /**
   * Check if OTP is expired
   */
  isExpired(expiresAt: Date): boolean {
    return new Date() > expiresAt;
  }

  /**
   * Validate OTP format (6 digits)
   */
  isValidFormat(otp: string): boolean {
    return /^\d{6}$/.test(otp);
  }
}

export const otpService = new OtpService();
