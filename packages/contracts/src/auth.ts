import { z } from "zod";
import { idStringSchema, isoTimestampSchema } from "./primitives";

/**
 * Normalized email address: trimmed and lowercased to align with
 * PostgreSQL unique index `users_email_lower_uq` on `lower(email)`.
 */
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email("Format email tidak valid")
  .max(254, "Email terlalu panjang");

/**
 * Password policy baseline: minimum 10 chars, maximum 128 chars (prevents
 * CPU DoS during key derivation on excessively long passwords).
 */
export const passwordSchema = z
  .string()
  .min(10, "Password minimal 10 karakter")
  .max(128, "Password maksimal 128 karakter");

export const registerRequestSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
});

export type RegisterRequest = z.infer<typeof registerRequestSchema>;

export const loginRequestSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Password wajib diisi").max(128),
});

export type LoginRequest = z.infer<typeof loginRequestSchema>;

export const recoveryRequestSchema = z.object({
  email: emailSchema,
});

export type RecoveryRequest = z.infer<typeof recoveryRequestSchema>;

export const resetPasswordRequestSchema = z.object({
  token: z.string().min(16, "Token tidak valid").max(256),
  password: passwordSchema,
});

export type ResetPasswordRequest = z.infer<typeof resetPasswordRequestSchema>;

export const authUserSchema = z.object({
  id: idStringSchema,
  email: emailSchema,
  status: z.string(),
  createdAt: isoTimestampSchema,
});

export type AuthUser = z.infer<typeof authUserSchema>;
