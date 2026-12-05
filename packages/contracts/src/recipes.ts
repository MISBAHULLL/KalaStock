import { z } from "zod";
import {
  idStringSchema,
  isoTimestampSchema,
  percentageDecimalSchema,
  quantityDecimalSchema,
} from "./primitives";

export const recipeIngredientInputSchema = z.object({
  componentItemId: idStringSchema,
  netQty: quantityDecimalSchema,
  wastePct: percentageDecimalSchema.default("0"),
});

export type RecipeIngredientInput = z.infer<typeof recipeIngredientInputSchema>;

export const createRecipeDraftSchema = z.object({
  outputItemId: idStringSchema,
  yieldQty: quantityDecimalSchema,
  ingredients: z
    .array(recipeIngredientInputSchema)
    .min(1, "Resep minimal membutuhkan 1 bahan komponen")
    .max(100),
});

export type CreateRecipeDraftRequest = z.infer<typeof createRecipeDraftSchema>;

export const updateRecipeDraftSchema = z.object({
  yieldQty: quantityDecimalSchema.optional(),
  ingredients: z.array(recipeIngredientInputSchema).min(1).max(100).optional(),
});

export type UpdateRecipeDraftRequest = z.infer<typeof updateRecipeDraftSchema>;

export const publishRecipeSchema = z.object({
  effectiveFrom: isoTimestampSchema,
});

export type PublishRecipeRequest = z.infer<typeof publishRecipeSchema>;
