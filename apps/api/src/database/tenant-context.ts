import { Prisma, PrismaClient } from "@prisma/client";

/**
 * Executes a callback inside a PostgreSQL transaction with transaction-local
 * tenant RLS context (`app.organization_id`).
 *
 * Uses `is_local = true` in `set_config` so pooled connections automatically
 * clear the tenant context when the transaction commits or rolls back.
 */
export async function withTenantContext<T>(
  prisma: PrismaClient,
  organizationId: bigint,
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT set_config('app.organization_id', ${organizationId.toString()}, true)`;
    return fn(tx);
  });
}
