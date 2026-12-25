import {
  successEnvelope,
  successEnvelopeData,
  successEnvelopeNullData,
} from "../success-envelope.js";

export const swaggerPathsAuth = {
  "/api/auth/signup/request-otp": {
    post: {
      summary: "Request signup OTP",
      description: "Sends a 6-digit OTP to the provided email for signup verification.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RequestSignupOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP sent successfully",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/OtpRequestResponse"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "409": { description: "User already exists" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/signup/verify-otp": {
    post: {
      summary: "Verify signup OTP and register user",
      description: "Verifies signup OTP, creates user + business, and returns tokens.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/VerifySignupOtpRequest" } },
        },
      },
      responses: {
        "201": {
          description: "User registered successfully",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/VerifyOtpAuthResponse"),
            },
          },
        },
        "400": { description: "Invalid or expired OTP" },
        "409": { description: "User already exists" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/login/request-otp": {
    post: {
      summary: "Request login OTP",
      description: "Sends a 6-digit OTP to the user email after org membership validation.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RequestLoginOtpRequest" } },
        },
      },
      responses: {
        "200": {
          description: "OTP sent successfully",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/OtpRequestResponse"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { description: "Invalid credentials" },
        "403": { description: "User does not have access to this organization" },
        "404": { description: "Organization not found" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/login/verify-otp": {
    post: {
      summary: "Verify login OTP and sign in",
      description: "Verifies login OTP and returns access + refresh tokens.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/VerifyLoginOtpRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Login successful",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/VerifyOtpAuthResponse"),
            },
          },
        },
        "400": { description: "Invalid or expired OTP" },
        "401": { description: "Invalid credentials" },
        "403": { description: "User does not have access to this organization" },
        "404": { description: "Organization not found" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/admin/login": {
    post: {
      summary: "Admin login (password only)",
      description:
        "Signs in the seeded platform admin user using email + password + reserved organization code (`ADMIN0`, or `ADMIN`). No OTP. Regular `/auth/login/*` is rejected for this organization — use this endpoint.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: {
              type: "object" as const,
              required: ["email", "password", "organizationCode"],
              properties: {
                email: { type: "string" as const, format: "email" },
                password: { type: "string" as const },
                organizationCode: { type: "string" as const, example: "ADMIN0" },
              },
            },
          },
        },
      },
      responses: {
        "200": {
          description: "Login successful — same `data` shape as verify-otp login",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/VerifyOtpAuthResponse"),
            },
          },
        },
        "400": { $ref: "#/components/responses/ValidationError" },
        "401": { description: "Invalid credentials" },
        "403": { description: "Not an admin user for this organization" },
        "404": { description: "Organization not found" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/request-otp": {
    post: {
      summary: "Request password reset OTP",
      description:
        "Requests a 6-digit OTP for password reset. **400** with the same error when the organization code is unknown, the email is not registered (or inactive), or the user is not a member of that organization — message: email **or** organization code is incorrect (does not say which). **200** only after an OTP email is successfully sent.",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/RequestPasswordResetOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP emailed; same inner `data` shape as other OTP request endpoints",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/PasswordResetOtpRequestResponse"),
            },
          },
        },
        "400": {
          description:
            "Invalid email/org/membership (unified `PASSWORD_RESET_FAILED`: *The email or organization code is incorrect.*), validation error, or email delivery failed (different message for send failure).",
        },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/verify-otp": {
    post: {
      summary: "Verify password reset OTP",
      description: "Verifies OTP and returns a short-lived resetToken (no auto-login).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": {
            schema: { $ref: "#/components/schemas/VerifyPasswordResetOtpRequest" },
          },
        },
      },
      responses: {
        "200": {
          description: "OTP verified; resetToken issued",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/VerifyPasswordResetOtpResponse"),
            },
          },
        },
        "400": {
          description:
            "Same error for wrong OTP, expired OTP, wrong email, wrong organization code, or user not in org: message states email/organization/verification code may be wrong; `details.code` is `PASSWORD_RESET_FAILED`.",
        },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/password/reset": {
    post: {
      summary: "Reset password",
      description: "Sets new password using resetToken (no auto-login).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/ResetPasswordRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Password reset successfully",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/ResetPasswordResponse"),
            },
          },
        },
        "400": { description: "Invalid or expired reset token" },
        "429": { $ref: "#/components/responses/TooManyRequests" },
      },
    },
  },
  "/api/auth/refresh-token": {
    post: {
      summary: "Refresh JWT tokens (rotation)",
      description:
        "Rotates refresh tokens on every use. The server stores a SHA-256 hash in the database — one per signed-in device, so signing in on a second device leaves the first signed in. If a previously-rotated token is reused, the server signs that device out as a security precaution (token reuse detection).",
      tags: ["Auth"],
      requestBody: {
        required: true,
        content: {
          "application/json": { schema: { $ref: "#/components/schemas/RefreshTokenRequest" } },
        },
      },
      responses: {
        "200": {
          description: "Tokens rotated successfully. Previous refresh token is now invalid.",
          content: {
            "application/json": {
              schema: successEnvelopeData({
                type: "object",
                required: ["tokens"],
                properties: {
                  tokens: { $ref: "#/components/schemas/TokenPair" },
                },
              }),
            },
          },
        },
        "401": {
          description:
            "Invalid or expired refresh token, or token reuse detected (that device is signed out)",
        },
      },
    },
  },
  "/api/auth/logout": {
    post: {
      summary: "Logout (server-side token invalidation)",
      description:
        "Signs out this device only; the user's other devices stay signed in. The access token remains valid until it expires (short-lived). Client should also discard both tokens locally. `data` is JSON `null`.",
      tags: ["Auth"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Logged out — refresh token invalidated server-side",
          content: {
            "application/json": {
              schema: successEnvelopeNullData(),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
      },
    },
  },
  "/api/auth/me": {
    get: {
      summary: "Get current authenticated user",
      description:
        "Requires a valid access token scoped to a business. Membership and role are refreshed from the database (same as other business routes).",
      tags: ["Auth"],
      security: [{ BearerAuth: [] }],
      responses: {
        "200": {
          description: "Current user info",
          content: {
            "application/json": {
              schema: successEnvelope("#/components/schemas/CurrentUser"),
            },
          },
        },
        "401": { $ref: "#/components/responses/Unauthorized" },
        "403": { $ref: "#/components/responses/Forbidden" },
      },
    },
  },
} as const;
