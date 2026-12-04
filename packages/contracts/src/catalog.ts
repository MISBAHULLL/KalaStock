import { z } from "zod";
import {
  currencyDecimalSchema,
  idStringSchema,
  isoTimestampSchema,
  quantityDecimalSchema,
  unitCostDecimalSchema,
} from "./primitives";

export const ITEM_TYPES = ["RAW_MATERIAL", "SEMI_FINISHED", "FINISHED_GOOD"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const FULFILLMENT_MODES = ["STOCKED", "MAKE_TO_ORDER"] as const;
export type FulfillmentMode = (typeof FULFILLMENT_MODES)[number];

export const BASE_UNITS = ["gram", "ml", "pcs"] as const;
export type BaseUnitCode = (typeof BASE_UNITS)[number];

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2, "Nama bisnis minimal 2 karakter").max(120),
  outletName: z.string().trim().min(2, "Nama outlet minimal 2 karakter").max(120),
  timezone: z.string().trim().min(1).max(64).default("Asia/Jakarta"),
  currency: z.literal("IDR").default("IDR"),
});

export type CreateOrganizationRequest = z.infer<typeof createOrganizationSchema>;

export const createItemSchema = z
  .object({
    sku: z
      .string()
      .trim()
      .min(1, "SKU wajib diisi")
      .max(64)
      .regex(/^[A-Za-z0-9._-]+$/, "SKU hanya boleh huruf, angka, titik, garis bawah, atau strip"),
    name: z.string().trim().min(2, "Nama item minimal 2 karakter").max(160),
    categoryId: idStringSchema.nullable().optional(),
    itemType: z.enum(ITEM_TYPES),
    fulfillmentMode: z.enum(FULFILLMENT_MODES),
    baseUnit: z.enum(BASE_UNITS),
    sellingPrice: currencyDecimalSchema.nullable().optional(),
  })
  .refine(
    (data) => data.itemType !== "RAW_MATERIAL" || data.fulfillmentMode === "STOCKED",
    {
      path: ["fulfillmentMode"],
      message: "Item bertipe RAW_MATERIAL wajib menggunakan mode STOCKED (BR-ITEM).",
    },
  );

export type CreateItemRequest = z.infer<typeof createItemSchema>;

export const updateItemSchema = z.object({
  name: z.string().trim().min(2).max(160).optional(),
  categoryId: idStringSchema.nullable().optional(),
  sellingPrice: currencyDecimalSchema.nullable().optional(),
  isActive: z.boolean().optional(),
});

export type UpdateItemRequest = z.infer<typeof updateItemSchema>;

export const createUnitConversionSchema = z.object({
  unitName: z.string().trim().min(1, "Nama satuan wajib diisi").max(40),
  toBaseMultiplier: quantityDecimalSchema,
});

export type CreateUnitConversionRequest = z.infer<typeof createUnitConversionSchema>;

export const createCostReferenceSchema = z.object({
  unitCost: unitCostDecimalSchema,
  reason: z.string().trim().min(3, "Alasan referensi biaya wajib diisi").max(250),
  effectiveAt: isoTimestampSchema,
});

export type CreateCostReferenceRequest = z.infer<typeof createCostReferenceSchema>;
