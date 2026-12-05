import {
  ERROR_CODES,
  type PostOpeningBalanceRequest,
  type PurchaseLineInput,
} from "@kalastock/contracts";
import {
  convertPurchaseToBaseUnit,
  DomainCalculationError,
  type BaseUnit,
} from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
import type { InventoryPostingLine } from "../inventory/inventory-domain.service";

export interface StockedItemMeta {
  readonly id: bigint;
  readonly baseUnit: BaseUnit;
  readonly fulfillmentMode: string;
  readonly isActive: boolean;
}

export interface UnitConversionMeta {
  readonly id: bigint;
  readonly itemId: bigint;
  readonly toBaseMultiplier: string;
  readonly isActive: boolean;
}

export interface ResolvedPurchaseLine {
  readonly itemId: bigint;
  readonly unitConversionId: bigint | null;
  readonly conversionSnapshot: string;
  readonly qtyPurchased: string;
  readonly baseQtyAdded: string;
  readonly totalCost: string;
  readonly unitCost: string;
}

export function buildOpeningBalanceLines(
  lines: PostOpeningBalanceRequest["lines"],
  stockedItemIds: ReadonlySet<bigint>,
): InventoryPostingLine[] {
  const seen = new Set<bigint>();
  const result: InventoryPostingLine[] = [];

  for (const line of lines) {
    const itemId = BigInt(line.itemId);
    if (seen.has(itemId)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Duplikasi item dalam satu opening balance tidak diizinkan.",
      );
    }
    if (!stockedItemIds.has(itemId)) {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Semua item opening balance harus aktif dan bertipe STOCKED.",
      );
    }

    seen.add(itemId);
    result.push({
      itemId,
      direction: "IN",
      movementType: "OPENING_IN",
      qty: line.quantity,
      totalCost: line.totalCost,
    });
  }

  return result;
}

export { DomainException, ERROR_CODES };


export function buildPurchaseDraftLines(
  lines: readonly PurchaseLineInput[],
  itemMap: ReadonlyMap<bigint, StockedItemMeta>,
  conversionMap: ReadonlyMap<bigint, UnitConversionMeta>,
): ResolvedPurchaseLine[] {
  const resolved: ResolvedPurchaseLine[] = [];

  for (const line of lines) {
    const item = itemMap.get(BigInt(line.itemId));
    if (!item || !item.isActive || item.fulfillmentMode !== "STOCKED") {
      throw new DomainException(
        ERROR_CODES.VALIDATION_ERROR,
        "Item pembelian harus aktif dan bertipe STOCKED.",
      );
    }

    let unitConversionId: bigint | null = null;
    let toBaseMultiplier = "1";

    if (line.unitConversionId) {
      const conv = conversionMap.get(BigInt(line.unitConversionId));
      if (!conv || !conv.isActive || conv.itemId !== item.id) {
        throw new DomainException(
          ERROR_CODES.INVALID_UNIT_CONVERSION,
          "Konversi satuan tidak valid untuk item ini.",
        );
      }
      unitConversionId = conv.id;
      toBaseMultiplier = conv.toBaseMultiplier;
    }

    let calc;
    try {
      calc = convertPurchaseToBaseUnit({
        purchaseQty: line.quantity,
        toBaseMultiplier,
        totalCost: line.totalCost,
        baseUnit: item.baseUnit,
      });
    } catch (err) {
      if (err instanceof DomainCalculationError) {
        throw new DomainException(ERROR_CODES.INVALID_UNIT_CONVERSION, err.message);
      }
      throw err;
    }

    resolved.push({
      itemId: item.id,
      unitConversionId,
      conversionSnapshot: calc.conversionSnapshot,
      qtyPurchased: line.quantity,
      baseQtyAdded: calc.baseQtyAdded,
      totalCost: line.totalCost,
      unitCost: calc.unitCost,
    });
  }

  return resolved;
}

export { convertPurchaseToBaseUnit, DomainCalculationError };
