import { z } from "zod";
import {
  idStringSchema,
  isoTimestampSchema,
  nonNegativeQuantityDecimalSchema,
  quantityDecimalSchema,
  unitCostDecimalSchema,
} from "./primitives";

export const WASTE_REASONS = [
  "SPOILED",
  "SPILL",
  "EXPIRED",
  "PREPARATION_ERROR",
  "INTERNAL_USE",
  "OTHER",
] as const;
export type WasteReason = (typeof WASTE_REASONS)[number];

export const createWasteRecordSchema = z.object({
  itemId: idStringSchema,
  qty: quantityDecimalSchema,
  reason: z.enum(WASTE_REASONS),
  notes: z.string().trim().max(500).optional(),
  effectiveAt: isoTimestampSchema,
});

export type CreateWasteRecordRequest = z.infer<typeof createWasteRecordSchema>;

export const createStockCountSchema = z.object({
  itemIds: z
    .array(idStringSchema)
    .min(1, "Minimal 1 item STOCKED harus dipilih untuk sesi opname")
    .max(500),
});

export type CreateStockCountRequest = z.infer<typeof createStockCountSchema>;

export const stockCountLineSubmissionSchema = z.object({
  itemId: idStringSchema,
  /**
   * Blank/null is invalid on submission; "0" is explicitly valid (empty physical shelf, T27).
   */
  physicalQty: nonNegativeQuantityDecimalSchema,
  reason: z.string().trim().max(300).optional(),
  approvedUnitCost: unitCostDecimalSchema.nullable().optional(),
});

export type StockCountLineSubmission = z.infer<typeof stockCountLineSubmissionSchema>;

export const submitStockCountLinesSchema = z.object({
  items: z.array(stockCountLineSubmissionSchema).min(1).max(500),
});

export type SubmitStockCountLinesRequest = z.infer<typeof submitStockCountLinesSchema>;

export const approveStockCountSchema = z.object({
  effectiveAt: isoTimestampSchema,
  reason: z.string().trim().min(3, "Alasan persetujuan opname minimal 3 karakter").max(500),
});

export type ApproveStockCountRequest = z.infer<typeof approveStockCountSchema>;
