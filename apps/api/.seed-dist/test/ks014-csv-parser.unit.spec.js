"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const contracts_1 = require("@kalastock/contracts");
const imports_helpers_1 = require("../src/modules/imports/imports.helpers");
describe("KS-014 Unit 1: POS CSV Parser, Row Validation & Receipt Grouping (T18, T37)", () => {
    it("T18: groups multi-line receipts while retaining identical legitimate lines and normalizing keys", () => {
        const csv = [
            "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
            'pos-001,2026-12-06T10:00:00+07:00,"Iced Latte",Regular,1,25000.00,0.00',
            'POS-001,2026-12-06T10:00:00+07:00,"Iced Latte",Regular,1,25000.00,0.00',
            'POS-001,2026-12-06T10:00:00+07:00,"Delivery, Fee","",1,5000.00,0.00',
            "pos-002,2026-12-06T10:05:00+07:00,Americano,Hot,2,20000.00,2000.00",
        ].join("\r\n");
        const parsed = (0, imports_helpers_1.parseAndGroupSalesCsv)(csv);
        expect(parsed.invalidRowCount).toBe(0);
        expect(parsed.rows).toHaveLength(4);
        expect(parsed.validGroupsByReceipt.size).toBe(2);
        const pos001 = parsed.validGroupsByReceipt.get("POS-001");
        expect(pos001).toHaveLength(3); // Both identical Iced Latte lines retained + Delivery Fee!
        expect(pos001?.[0]?.externalItemKey).toBe("ICED LATTE");
        expect(pos001?.[1]?.externalItemKey).toBe("ICED LATTE");
        expect(pos001?.[2]?.externalItemKey).toBe("DELIVERY, FEE");
        expect(pos001?.[2]?.variantKey).toBe("");
        const pos002 = parsed.validGroupsByReceipt.get("POS-002");
        expect(pos002).toHaveLength(1);
        expect(pos002?.[0]?.discount).toBe("2000.00");
    });
    it("T37: isolates invalid rows (bad timestamp, negative/excess discount, missing SKU) while preserving valid receipts in the same batch", () => {
        const csv = [
            "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
            "POS-GOOD,2026-12-06T10:00:00+07:00,LATTE,HOT,1,25000.00,0.00",
            "POS-BAD-DATE,not-a-timestamp,LATTE,HOT,1,25000.00,0.00",
            "POS-BAD-DISC,2026-12-06T10:00:00+07:00,LATTE,HOT,1,25000.00,30000.00",
            "POS-BAD-QTY,2026-12-06T10:00:00+07:00,LATTE,HOT,0,25000.00,0.00",
        ].join("\n");
        const parsed = (0, imports_helpers_1.parseAndGroupSalesCsv)(csv);
        expect(parsed.rows).toHaveLength(4);
        expect(parsed.invalidRowCount).toBe(3);
        expect(parsed.validGroupsByReceipt.size).toBe(1);
        expect(parsed.validGroupsByReceipt.get("POS-GOOD")).toHaveLength(1);
        expect(parsed.rows[1]?.valid).toBe(false);
        expect(parsed.rows[2]?.valid).toBe(false);
        expect(parsed.rows[3]?.valid).toBe(false);
    });
    it("T37: rejects missing required headers, unclosed quotes, and size/row limits", () => {
        expect(() => (0, imports_helpers_1.parseAndGroupSalesCsv)("external_receipt_no,sold_at,item_sku\nPOS-1,2026-12-06T10:00:00+07:00,LATTE")).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
        expect(() => (0, imports_helpers_1.parseCsvRecords)('external_receipt_no,sold_at\n"unclosed,2026-12-06T10:00:00+07:00')).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
        expect(() => (0, imports_helpers_1.parseCsvRecords)("a,b\n1,2\n3,4\n5,6", { maxRows: 2 })).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
        expect(() => (0, imports_helpers_1.parseCsvRecords)("a,b\n1234567890,1234567890", { maxBytes: 10 })).toThrow(expect.objectContaining({ code: contracts_1.ERROR_CODES.VALIDATION_ERROR }));
    });
});
//# sourceMappingURL=ks014-csv-parser.unit.spec.js.map