import { ERROR_CODES } from "@kalastock/contracts";
import {
  KalaDecimal,
  parseStrictDecimal,
  quantizeDecimal,
  VALUE_SCALE,
  type ReceiptSettlementResult,
  type StockBalanceState,
} from "@kalastock/domain";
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

export function planSettlementLedgerEntries(
  currentBalance: StockBalanceState,
  receiptMovementType: string,
  settlement: ReceiptSettlementResult,
): PlannedSettlementLedgerEntry[] {
  const preValue = parseStrictDecimal(currentBalance.signedBookValue, "signedBookValue");
  const receiptVal = parseStrictDecimal(settlement.receiptValueDelta, "receiptValueDelta");
  const adjVal = parseStrictDecimal(
    settlement.totalInventoryValueAdjustment,
    "totalInventoryValueAdjustment",
  );
  const expectedFinalValue = parseStrictDecimal(
    settlement.nextBalance.signedBookValue,
    "nextBalance.signedBookValue",
  );

  const computedFinalValue = preValue.plus(receiptVal).plus(adjVal);
  if (!computedFinalValue.equals(expectedFinalValue)) {
    throw new DomainException(
      ERROR_CODES.INTERNAL_ERROR,
      "Pelanggaran konservasi nilai buku pada rencana ledger settlement.",
    );
  }

  const valueAfterReceiptDec = preValue.plus(receiptVal);
  const valueAfterReceipt = valueAfterReceiptDec.isZero()
    ? "0.000000"
    : quantizeDecimal(valueAfterReceiptDec, VALUE_SCALE);

  const entries: PlannedSettlementLedgerEntry[] = [
    {
      movementType: receiptMovementType,
      qtyDelta: settlement.receiptQtyDelta,
      valueDelta: settlement.receiptValueDelta,
      balanceAfter: settlement.nextBalance.currentQty,
      valueAfter: valueAfterReceipt,
      unitCostSnapshot: settlement.receiptUnitCost,
      isReceiptMovement: true,
    },
  ];

  if (!adjVal.isZero()) {
    entries.push({
      movementType: "VALUE_ADJUSTMENT",
      qtyDelta: "0.000000",
      valueDelta: settlement.totalInventoryValueAdjustment,
      balanceAfter: settlement.nextBalance.currentQty,
      valueAfter: settlement.nextBalance.signedBookValue,
      unitCostSnapshot: null,
      isReceiptMovement: false,
    });
  }

  return entries;
}

export { DomainException, ERROR_CODES, KalaDecimal, parseStrictDecimal, quantizeDecimal, VALUE_SCALE };
