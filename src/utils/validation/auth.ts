import { z } from "zod";

export const RequestSignupOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  businessName: z.string().min(1, "Business name is required"),
});

export const VerifySignupOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
  firstName: z.string().min(1).optional(),
  lastName: z.string().min(1).optional(),
  businessName: z.string().min(1, "Business name is required"),
});

export const RequestLoginOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  password: z.string().min(1, "Password is required"),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const VerifyLoginOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const RequestPasswordResetOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  organizationCode: z.string().min(1, "Organization code is required"),
});

export const VerifyPasswordResetOtpSchema = z.object({
  email: z.string().email("Invalid email address").toLowerCase(),
  organizationCode: z.string().min(1, "Organization code is required"),
  otp: z.string().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const ResetPasswordSchema = z.object({
  resetToken: z.string().min(1, "Reset token is required").max(2048, "Reset token too long"),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .regex(/[A-Z]/, "Password must contain uppercase letter")
    .regex(/[a-z]/, "Password must contain lowercase letter")
    .regex(/[0-9]/, "Password must contain digit"),
});

export const RefreshTokenSchema = z.object({
  refreshToken: z.string().min(1, "Refresh token is required").max(2048, "Refresh token too long"),
});
