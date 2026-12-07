import { z } from "zod";
import {
  createDecimalStringSchema,
  idStringSchema,
  isoTimestampSchema,
} from "./primitives";

/**
 * Strictly positive currency amount (> 0, max 2 dp) for sales refunds (CHECK amount > 0).
 */
export const positiveCurrencyDecimalSchema = createDecimalStringSchema({
  maxScale: 2,
  allowNegative: false,
  allowZero: false,
});

export const createSalesRefundSchema = z.object({
  amount: positiveCurrencyDecimalSchema,
  reason: z.string().trim().min(3, "Alasan refund minimal 3 karakter").max(500),
});

export type CreateSalesRefundRequest = z.infer<typeof createSalesRefundSchema>;

export const createCorrectionRequestSchema = z.object({
  originalTransactionId: idStringSchema,
  reason: z.string().trim().min(3, "Alasan koreksi wajib diisi (FR-ADJ-002)").max(500),
});

export type CreateCorrectionRequest = z.infer<typeof createCorrectionRequestSchema>;

export const approveCorrectionRequestSchema = z.object({
  effectiveAt: isoTimestampSchema,
  approvalNotes: z.string().trim().max(500).optional(),
});

export type ApproveCorrectionRequest = z.infer<typeof approveCorrectionRequestSchema>;
