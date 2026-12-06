import { z } from "zod";
import {
  idStringSchema,
  isoTimestampSchema,
  nonNegativeQuantityDecimalSchema,
  quantityDecimalSchema,
} from "./primitives";

export const productionBatchInputSchema = z.object({
  itemId: idStringSchema,
  consumedQty: quantityDecimalSchema,
});

export type ProductionBatchInputLine = z.infer<typeof productionBatchInputSchema>;

export const createProductionBatchSchema = z.object({
  recipeId: idStringSchema,
  expectedYieldQty: quantityDecimalSchema,
  producedAt: isoTimestampSchema,
  /**
   * Optional actual input overrides. If omitted, inputs are automatically derived
   * from the published recipe's BOM scaled to `expectedYieldQty`.
   */
  inputs: z.array(productionBatchInputSchema).min(1).max(100).optional(),
});

export type CreateProductionBatchRequest = z.infer<typeof createProductionBatchSchema>;

export const postProductionBatchSchema = z.object({
  /**
   * Actual yield produced. `0` is explicitly allowed for failed production batches (T10):
   * actual inputs are still consumed as production loss and no output receipt is posted.
   */
  actualYieldQty: nonNegativeQuantityDecimalSchema,
  /**
   * Optional final actual input overrides captured at posting time.
   */
  inputs: z.array(productionBatchInputSchema).min(1).max(100).optional(),
});

export type PostProductionBatchRequest = z.infer<typeof postProductionBatchSchema>;
