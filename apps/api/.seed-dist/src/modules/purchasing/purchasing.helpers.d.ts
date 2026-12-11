import { ERROR_CODES, type PostOpeningBalanceRequest, type PurchaseLineInput } from "@kalastock/contracts";
import { convertPurchaseToBaseUnit, DomainCalculationError, type BaseUnit } from "@kalastock/domain";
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
export declare function buildOpeningBalanceLines(lines: PostOpeningBalanceRequest["lines"], stockedItemIds: ReadonlySet<bigint>): InventoryPostingLine[];
export { DomainException, ERROR_CODES };
export declare function buildPurchaseDraftLines(lines: readonly PurchaseLineInput[], itemMap: ReadonlyMap<bigint, StockedItemMeta>, conversionMap: ReadonlyMap<bigint, UnitConversionMeta>): ResolvedPurchaseLine[];
export { convertPurchaseToBaseUnit, DomainCalculationError };
//# sourceMappingURL=purchasing.helpers.d.ts.map