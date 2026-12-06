import { z } from "zod";
import { idStringSchema, quantityDecimalSchema } from "./primitives";

export const upsertPosMenuMappingSchema = z
  .object({
    sourceSystem: z.string().trim().min(1).max(40).default("POS_CSV"),
    externalItemKey: z.string().trim().min(1, "External item key wajib diisi").max(160),
    variantKey: z.string().trim().max(120).default(""),
    itemId: idStringSchema.nullable().optional(),
    isNonStock: z.boolean().default(false),
    qtyMultiplier: quantityDecimalSchema.default("1.000000"),
  })
  .refine(
    (m) => (m.isNonStock ? !m.itemId : Boolean(m.itemId)),
    {
      path: ["itemId"],
      message:
        "Mapping menu stok wajib memiliki itemId; mapping non-stock (isNonStock: true) wajib itemId null (T45).",
    },
  );

export type UpsertPosMenuMappingRequest = z.infer<typeof upsertPosMenuMappingSchema>;

export const stageCsvImportSchema = z.object({
  sourceSystem: z.string().trim().min(1).max(40).default("POS_CSV"),
  csvContent: z.string().min(1, "Konten CSV tidak boleh kosong"),
});

export type StageCsvImportRequest = z.infer<typeof stageCsvImportSchema>;
