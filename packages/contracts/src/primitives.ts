import { z } from "zod";

/**
 * Positive BIGINT entity ID serialized as a base-10 string (no leading zeros).
 */
export const idStringSchema = z
  .string()
  .regex(/^[1-9][0-9]*$/, "ID harus berupa string angka bulat positif tanpa nol di depan");

export type IdString = z.infer<typeof idStringSchema>;

/**
 * ISO 8601 timestamp with explicit timezone offset (e.g. 2026-12-02T08:00:00+07:00 or Z).
 */
export const isoTimestampSchema = z
  .string()
  .datetime({ offset: true, message: "Timestamp harus format ISO 8601 dengan timezone offset" });

export type IsoTimestamp = z.infer<typeof isoTimestampSchema>;

export interface DecimalSchemaOptions {
  readonly maxScale: number;
  readonly allowNegative?: boolean;
  readonly allowZero?: boolean;
}

export interface DecimalValidationResult {
  readonly ok: boolean;
  readonly reason?: string;
}

/**
 * LATIHAN MANDIRI (KS-003 Unit 1):
 * Implementasikan validasi string desimal otoritatif di sini.
 *
 * Aturan yang harus dipenuhi:
 * 1. Format harus berupa string desimal standar: opsional tanda '-' di depan,
 *    diikuti digit bulat (tanpa leading zero berlebih seperti "007", kecuali "0" atau "0.xxx"),
 *    dan opsional titik '.' diikuti 1..maxScale digit desimal.
 *    (Tolak spasi, tanda '+', koma ',', notasi ilmiah '1e5', 'NaN', 'Infinity', atau titik menggantung '10.' / '.5').
 * 2. Tolak "-0" atau "-0.00" (negatif nol tidak kanonik).
 * 3. Jika `options.allowNegative` false/undefined, tolak nilai negatif (< 0).
 * 4. Jika `options.allowZero` false, tolak nilai nol (0).
 * 5. Jumlah digit di belakang titik tidak boleh melebihi `options.maxScale`.
 */
export function validateDecimalString(
  value: string,
  options: DecimalSchemaOptions,
): DecimalValidationResult {
  // 1. buat regex untuk format desimal
  const decimalPattern = /^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?$/;

  // 2. validate decimal syntax
  if (value.trim() !== value || !decimalPattern.test(value)) {
    return {
      ok: false,
      reason: "Format desimal tidak valid",
    };
  }

  // validate decimal scale
  const decimalPart = value.split(".")[1] ?? "";

  if (decimalPart.length > options.maxScale) {
    return {
      ok: false,
      reason: `Maksimal ${options.maxScale} digit desimal`,
    };
  }

  // Determine numerical properties
  const isNegative = value.startsWith("-");
  const isZero = !/[1-9]/.test(value);

  // Reject negative zero
  if (isNegative && isZero) {
    return {
      ok: false,
      reason: "Nilai Negatif nol tidak diizinkan",
    };
  }

  // validate negative value
  if (isNegative && options.allowNegative !== true) {
    return {
      ok: false,
      reason: "Nilai Negatif tidak diizinkan",
    };
  }

  // validate zero value
  if (isZero && options.allowZero === false) {
    return {
      ok: false,
      reason: "Nilai nol tidak diizinkan",
    };
  }

  return { ok: true };
}
/**
 * Factory schema Zod untuk field desimal API (selalu string, tidak pernah JS number).
 */
export function createDecimalStringSchema(options: DecimalSchemaOptions): z.ZodType<string> {
  return z.string().superRefine((value, ctx) => {
    const result = validateDecimalString(value, options);
    if (!result.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: result.reason ?? "Format desimal tidak valid",
      });
    }
  });
}

// Precision tiers per docs/SDD.md §7 & §17
export const quantityDecimalSchema = createDecimalStringSchema({
  maxScale: 6,
  allowNegative: false,
  allowZero: false,
});

export const nonNegativeQuantityDecimalSchema = createDecimalStringSchema({
  maxScale: 6,
  allowNegative: false,
  allowZero: true,
});

export const signedBalanceDecimalSchema = createDecimalStringSchema({
  maxScale: 6,
  allowNegative: true,
  allowZero: true,
});

export const unitCostDecimalSchema = createDecimalStringSchema({
  maxScale: 10,
  allowNegative: false,
  allowZero: true,
});

export const currencyDecimalSchema = createDecimalStringSchema({
  maxScale: 2,
  allowNegative: false,
  allowZero: true,
});

export const percentageDecimalSchema = createDecimalStringSchema({
  maxScale: 6,
  allowNegative: false,
  allowZero: true,
});
