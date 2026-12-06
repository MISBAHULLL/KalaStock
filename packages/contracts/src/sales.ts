import { z } from "zod";
import {
  currencyDecimalSchema,
  idStringSchema,
  isoTimestampSchema,
  quantityDecimalSchema,
} from "./primitives";

export const SALES_SOURCE_SYSTEMS = ["MANUAL", "POS_CSV"] as const;
export type SalesSourceSystem = (typeof SALES_SOURCE_SYSTEMS)[number];

export const salesOrderLineInputSchema = z
  .object({
    itemId: idStringSchema.nullable().optional(),
    isNonStock: z.boolean().default(false),
    description: z.string().trim().max(160).optional(),
    qtySold: quantityDecimalSchema,
    unitPrice: currencyDecimalSchema,
    discount: currencyDecimalSchema.default("0.00"),
  })
  .refine(
    (line) => (line.isNonStock ? !line.itemId : Boolean(line.itemId)),
    {
      path: ["itemId"],
      message:
        "Baris stok wajib menyertakan itemId; baris non-stock (isNonStock: true) tidak boleh menyertakan itemId (T45).",
    },
  );

export type SalesOrderLineInput = z.infer<typeof salesOrderLineInputSchema>;

export const postManualSaleSchema = z.object({
  externalReceiptNo: z
    .string()
    .trim()
    .min(1, "Nomor struk wajib diisi")
    .max(80),
  sourceSystem: z.enum(SALES_SOURCE_SYSTEMS).default("MANUAL"),
  soldAt: isoTimestampSchema,
  items: z
    .array(salesOrderLineInputSchema)
    .min(1, "Transaksi penjualan minimal memiliki 1 item")
    .max(200),
});

export type PostManualSaleRequest = z.infer<typeof postManualSaleSchema>;
