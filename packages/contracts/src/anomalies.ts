import { z } from "zod";
import { idStringSchema } from "./primitives";

export const ANOMALY_INVESTIGATION_STATUSES = [
  "OPEN",
  "INVESTIGATING",
  "RESOLVED",
] as const;
export type AnomalyInvestigationStatus =
  (typeof ANOMALY_INVESTIGATION_STATUSES)[number];

export const investigateAnomalySchema = z.object({
  investigationStatus: z.enum(["INVESTIGATING", "RESOLVED"]),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan investigasi minimal 3 karakter")
    .max(500),
});

export type InvestigateAnomalyRequest = z.infer<typeof investigateAnomalySchema>;

export const listAnomaliesQuerySchema = z.object({
  investigationStatus: z.enum(ANOMALY_INVESTIGATION_STATUSES).optional(),
  itemId: idStringSchema.optional(),
});

export type ListAnomaliesQuery = z.infer<typeof listAnomaliesQuerySchema>;
