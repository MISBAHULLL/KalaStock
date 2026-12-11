import { ERROR_CODES } from "@kalastock/contracts";
import { KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE, type ReceiptSettlementResult, type StockBalanceState } from "@kalastock/domain";
import { DomainException } from "../../common/errors/domain.exception";
export interface PlannedSettlementLedgerEntry {
    readonly movementType: string;
    readonly qtyDelta: string;
    readonly valueDelta: string;
    readonly balanceAfter: string;
    readonly valueAfter: string;
    readonly unitCostSnapshot: string | null;
    readonly isReceiptMovement: boolean;
}
export declare function planSettlementLedgerEntries(currentBalance: StockBalanceState, receiptMovementType: string, settlement: ReceiptSettlementResult): PlannedSettlementLedgerEntry[];
export { DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE };
//# sourceMappingURL=inventory-settlement.helpers.d.ts.map