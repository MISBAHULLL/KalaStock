import { createHash } from "node:crypto";
import { ERROR_CODES, type WasteReason } from "@kalastock/contracts";
import {
  KalaDecimal,
  parseStrictDecimal,
  QUANTITY_SCALE,
  quantizeDecimal,
  VALUE_SCALE,
} from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine } from "../inventory/inventory-domain.service";

export interface StockCountPlanInputItem {
  readonly itemId: bigint;
  readonly baselineQty: string;
  readonly baselineVersion: bigint;
  readonly physicalQty: string | null;
  readonly approvedUnitCost: string | null;
  readonly currentAvgUnitCost: string | null;
  readonly lastKnownCost: string | null;
}

export interface StockCountVariancePreview {
  readonly itemId: string;
  readonly baselineQty: string;
  readonly physicalQty: string;
  readonly varianceQty: string;
  readonly adjustmentDirection: "IN" | "OUT" | "NONE";
}

export interface PlannedStockCountResult {
  readonly previews: readonly StockCountVariancePreview[];
  readonly postingLines: readonly InventoryPostingLine[];
  readonly expectedVersions: ReadonlyMap<bigint, bigint>;
  readonly snapshotHash: string;
}

export function computeApprovedSnapshotHash(
  items: readonly StockCountPlanInputItem[],
): string {
  const canonical = [...items]
    .sort((a, b) => (a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0))
    .map((item) => ({
      itemId: item.itemId.toString(),
      baselineQty: item.baselineQty,
      baselineVersion: item.baselineVersion.toString(),
      physicalQty: item.physicalQty,
      approvedUnitCost: item.approvedUnitCost,
    }));

  return createHash("sha256").update(JSON.stringify(canonical), "utf8").digest("hex");
}

export function planStockCountAdjustments(
  items: readonly StockCountPlanInputItem[],
): PlannedStockCountResult {
  const sorted = [...items].sort((a, b) =>
    a.itemId < b.itemId ? -1 : a.itemId > b.itemId ? 1 : 0,
  );

  const previews: StockCountVariancePreview[] = [];
  const postingLines: InventoryPostingLine[] = [];
  const expectedVersions = new Map<bigint, bigint>();

  for (const item of sorted) {
    if (item.physicalQty === null || item.physicalQty.trim() === "") {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        `physicalQty untuk item ${item.itemId.toString()} wajib diisi (T27: kosong tidak sah, 0 sah).`,
      );
    }

    const physicalDec = parseStrictDecimal(item.physicalQty, "physicalQty");
    if (physicalDec.lt(0)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "physicalQty tidak boleh negatif.",
      );
    }

    const baselineDec = parseStrictDecimal(item.baselineQty, "baselineQty");
    const varianceDec = physicalDec.minus(baselineDec);

    const baselineStr = baselineDec.isZero()
      ? "0.000000"
      : quantizeDecimal(baselineDec, QUANTITY_SCALE);
    const physicalStr = physicalDec.isZero()
      ? "0.000000"
      : quantizeDecimal(physicalDec, QUANTITY_SCALE);
    const varianceStr = varianceDec.isZero()
      ? "0.000000"
      : quantizeDecimal(varianceDec, QUANTITY_SCALE);

    expectedVersions.set(item.itemId, item.baselineVersion);

    if (varianceDec.isZero()) {
      previews.push({
        itemId: item.itemId.toString(),
        baselineQty: baselineStr,
        physicalQty: physicalStr,
        varianceQty: "0.000000",
        adjustmentDirection: "NONE",
      });
    } else if (varianceDec.lt(0)) {
      previews.push({
        itemId: item.itemId.toString(),
        baselineQty: baselineStr,
        physicalQty: physicalStr,
        varianceQty: varianceStr,
        adjustmentDirection: "OUT",
      });
      postingLines.push({
        itemId: item.itemId,
        direction: "OUT",
        movementType: "COUNT_ADJUSTMENT_OUT",
        qty: quantizeDecimal(varianceDec.abs(), QUANTITY_SCALE),
      });
    } else {
      const unitCostStr =
        item.approvedUnitCost ?? item.currentAvgUnitCost ?? item.lastKnownCost;
      if (unitCostStr === null) {
        throw new DomainException(
          ERROR_CODES.COST_BASIS_REQUIRED,
          `Basis biaya wajib tersedia untuk adjustment opname positif item ${item.itemId.toString()}.`,
        );
      }

      const unitCostDec = parseStrictDecimal(unitCostStr, "unitCost");
      if (unitCostDec.lt(0)) {
        throw new DomainException(
          ERROR_CODES.VALIDATION_ERROR,
          "Basis biaya opname positif tidak boleh negatif.",
        );
      }

      const totalCostDec = varianceDec.times(unitCostDec);
      const totalCostStr = totalCostDec.isZero()
        ? "0.000000"
        : quantizeDecimal(totalCostDec, VALUE_SCALE);

      previews.push({
        itemId: item.itemId.toString(),
        baselineQty: baselineStr,
        physicalQty: physicalStr,
        varianceQty: varianceStr,
        adjustmentDirection: "IN",
      });
      postingLines.push({
        itemId: item.itemId,
        direction: "IN",
        movementType: "COUNT_ADJUSTMENT_IN",
        qty: quantizeDecimal(varianceDec, QUANTITY_SCALE),
        totalCost: totalCostStr,
      });
    }
  }

  return {
    previews,
    postingLines,
    expectedVersions,
    snapshotHash: computeApprovedSnapshotHash(sorted),
  };
}

export interface WasteLeafRequirement {
  readonly itemId: bigint;
  readonly qty: string;
}

export function buildWastePostingLines(
  reason: WasteReason,
  leaves: readonly WasteLeafRequirement[],
): InventoryPostingLine[] {
  if (leaves.length === 0) {
    throw new DomainException(
      ERROR_CODES.VALIDATION_ERROR,
      "Minimal satu item bahan diperlukan untuk pencatatan waste.",
    );
  }

  const movementType = reason === "INTERNAL_USE" ? "INTERNAL_USE_OUT" : "WASTE_OUT";
  const qtyByItem = new Map<bigint, InstanceType<typeof KalaDecimal>>();

  for (const leaf of leaves) {
    const qtyDec = parseStrictDecimal(leaf.qty, "qty");
    if (qtyDec.lte(0)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Kuantitas waste harus lebih besar dari 0.",
      );
    }
    const prev = qtyByItem.get(leaf.itemId) ?? new KalaDecimal(0);
    qtyByItem.set(leaf.itemId, prev.plus(qtyDec));
  }

  const sortedIds = Array.from(qtyByItem.keys()).sort((a, b) =>
    a < b ? -1 : a > b ? 1 : 0,
  );

  return sortedIds.map((itemId) => ({
    itemId,
    direction: "OUT",
    movementType,
    qty: quantizeDecimal(qtyByItem.get(itemId)!, QUANTITY_SCALE),
  }));
}
export { DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, QUANTITY_SCALE, quantizeDecimal, VALUE_SCALE };
