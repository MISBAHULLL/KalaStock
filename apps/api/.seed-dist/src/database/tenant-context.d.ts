import { Prisma, PrismaClient } from "@prisma/client";
/**
 * Executes a callback inside a PostgreSQL transaction with transaction-local
 * tenant RLS context (`app.organization_id`).
 *
 * Uses `is_local = true` in `set_config` so pooled connections automatically
 * clear the tenant context when the transaction commits or rolls back.
 */
export declare function withTenantContext<T>(prisma: PrismaClient, organizationId: bigint, fn: (tx: Prisma.TransactionClient) => Promise<T>): Promise<T>;
//# sourceMappingURL=tenant-context.d.ts.map