"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.deleteTestOrgStockMovements = deleteTestOrgStockMovements;
/**
 * Test-only helper to delete rows from the append-only `stock_movements` ledger
 * for one or more test organizations without racing against parallel Jest suites.
 *
 * Wrapping `DISABLE TRIGGER` -> `DELETE` -> `ENABLE TRIGGER` in a single PostgreSQL
 * transaction with an advisory lock ensures:
 * 1. Parallel test teardowns never re-enable the trigger mid-delete of another suite.
 * 2. PostgreSQL transactional DDL prevents other sessions (e.g., T25) from observing
 *    a disabled trigger and automatically rolls back the DDL on any error.
 */
async function deleteTestOrgStockMovements(migratorPrisma, organizationIds) {
    if (organizationIds.length === 0) {
        return;
    }
    await migratorPrisma.$transaction(async (tx) => {
        await tx.$executeRaw `SELECT pg_advisory_xact_lock(9001001)`;
        await tx.$executeRawUnsafe("ALTER TABLE stock_movements DISABLE TRIGGER trg_stock_movements_immutable");
        await tx.stockMovement.deleteMany({
            where: { organizationId: { in: [...organizationIds] } },
        });
        await tx.$executeRawUnsafe("ALTER TABLE stock_movements ENABLE TRIGGER trg_stock_movements_immutable");
    });
}
//# sourceMappingURL=cleanup-ledger.js.map