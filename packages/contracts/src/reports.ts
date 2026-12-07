import { z } from "zod";
import {
  currencyDecimalSchema,
  idStringSchema,
  isoTimestampSchema,
  unitCostDecimalSchema,
} from "./primitives";

export const reportCogsModeSchema = z.enum(["ORIGINAL", "ADJUSTED"]);
export type ReportCogsMode = z.infer<typeof reportCogsModeSchema>;

export const profitabilityReportQuerySchema = z.object({
  from: isoTimestampSchema.optional(),
  to: isoTimestampSchema.optional(),
  cutoffAt: isoTimestampSchema.optional(),
  mode: reportCogsModeSchema.default("ADJUSTED"),
});
export type ProfitabilityReportQuery = z.infer<typeof profitabilityReportQuerySchema>;

export const inventoryReportQuerySchema = z.object({
  lowStockOnly: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => v === true || v === "true")
    .optional(),
  negativeOnly: z
    .union([z.boolean(), z.enum(["true", "false"])])
    .transform((v) => v === true || v === "true")
    .optional(),
});
export type InventoryReportQuery = z.infer<typeof inventoryReportQuerySchema>;

export const costSimulatorOverrideSchema = z.object({
  itemId: idStringSchema,
  unitCost: unitCostDecimalSchema,
});
export type CostSimulatorOverride = z.infer<typeof costSimulatorOverrideSchema>;

export const costSimulatorRequestSchema = z.object({
  recipeId: idStringSchema,
  asOf: isoTimestampSchema.optional(),
  sellingPriceOverride: currencyDecimalSchema.nullable().optional(),
  ingredientCostOverrides: z.array(costSimulatorOverrideSchema).max(200).default([]),
});
export type CostSimulatorRequest = z.infer<typeof costSimulatorRequestSchema>;

export const exportCsvReportTypeSchema = z.enum(["PROFITABILITY", "INVENTORY", "MOVEMENTS"]);
export type ExportCsvReportType = z.infer<typeof exportCsvReportTypeSchema>;

export const exportCsvReportQuerySchema = z.object({
  type: exportCsvReportTypeSchema,
  from: isoTimestampSchema.optional(),
  to: isoTimestampSchema.optional(),
  cutoffAt: isoTimestampSchema.optional(),
});
export type ExportCsvReportQuery = z.infer<typeof exportCsvReportQuerySchema>;
