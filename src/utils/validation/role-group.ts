import { z } from "zod";
import { isValidRoleGroupStoredKey } from "../../constants/permissions.js";

export const CreateRoleGroupSchema = z.object({
  name: z.string().min(1, "Name is required").max(120).trim(),
  description: z.string().max(2000).trim().optional().nullable(),
  isActive: z.boolean().optional(),
  permissionKeys: z
    .array(z.string())
    .refine((keys) => keys.every((k) => isValidRoleGroupStoredKey(k)), {
      message: "One or more page keys are invalid",
    }),
});

export const UpdateRoleGroupSchema = z.object({
  name: z.string().min(1).max(120).trim().optional(),
  description: z.string().max(2000).trim().optional().nullable(),
  isActive: z.boolean().optional(),
  permissionKeys: z
    .array(z.string())
    .refine((keys) => keys.every((k) => isValidRoleGroupStoredKey(k)), {
      message: "One or more page keys are invalid",
    })
    .optional(),
});
