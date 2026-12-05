import { z } from "zod";
import {
  currencyDecimalSchema,
  idStringSchema,
  isoTimestampSchema,
  quantityDecimalSchema,
} from "./primitives";

export const createSupplierSchema = z.object({
  name: z.string().trim().min(2, "Nama supplier minimal 2 karakter").max(120),
});

export type CreateSupplierRequest = z.infer<typeof createSupplierSchema>;

export const openingBalanceLineSchema = z.object({
  itemId: idStringSchema,
  quantity: quantityDecimalSchema,
  totalCost: currencyDecimalSchema,
});

export const postOpeningBalanceSchema = z.object({
  effectiveAt: isoTimestampSchema,
  lines: z.array(openingBalanceLineSchema).min(1, "Minimal 1 item wajib diisi").max(200),
});

export type PostOpeningBalanceRequest = z.infer<typeof postOpeningBalanceSchema>;

export const purchaseLineInputSchema = z.object({
  itemId: idStringSchema,
  unitConversionId: idStringSchema.nullable().optional(),
  quantity: quantityDecimalSchema,
  totalCost: currencyDecimalSchema,
});

export type PurchaseLineInput = z.infer<typeof purchaseLineInputSchema>;

export const createPurchaseDraftSchema = z
  .object({
    supplierId: idStringSchema.nullable().optional(),
    supplierName: z.string().trim().min(1).max(120).nullable().optional(),
    invoiceNo: z.string().trim().min(1).max(80).nullable().optional(),
    receivedAt: isoTimestampSchema,
    lines: z.array(purchaseLineInputSchema).min(1, "Minimal 1 baris pembelian wajib diisi").max(200),
  })
  .refine(
    (data) => Boolean(data.supplierId) || Boolean(data.supplierName),
    {
      path: ["supplierId"],
      message: "Wajib mengisi supplierId atau supplierName (FR-PUR-001).",
    },
  );

export type CreatePurchaseDraftRequest = z.infer<typeof createPurchaseDraftSchema>;
