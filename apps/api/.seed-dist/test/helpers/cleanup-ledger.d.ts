import type { PrismaClient } from "@prisma/client";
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
export declare function deleteTestOrgStockMovements(migratorPrisma: PrismaClient, organizationIds: readonly bigint[]): Promise<void>;
//# sourceMappingURL=cleanup-ledger.d.ts.map