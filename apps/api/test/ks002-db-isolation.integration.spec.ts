import { PrismaClient } from "@prisma/client";
import { withTenantContext } from "../src/database/tenant-context";

const testDatabaseUrl =
  process.env["TEST_DATABASE_URL"] ??
  "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";

const migrationDatabaseUrl =
  process.env["MIGRATION_DATABASE_URL"] ??
  "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";

describe("KS-002 PostgreSQL Tenant Isolation & Ledger Immutability", () => {
  // Runtime client uses least-privilege role `kalastock_app` (NOBYPASSRLS).
  const appPrisma = new PrismaClient({
    datasources: { db: { url: testDatabaseUrl } },
  });

  // Setup/teardown client uses owner role `kalastock_migrator` to seed & clean synthetic tenants.
  const migratorPrisma = new PrismaClient({
    datasources: { db: { url: migrationDatabaseUrl } },
  });

  let orgAId: bigint;
  let orgBId: bigint;
  let outletAId: bigint;
  let outletBId: bigint;

  beforeAll(async () => {
    const orgA = await migratorPrisma.organization.create({
      data: { name: "Test Cafe A" },
    });
    const orgB = await migratorPrisma.organization.create({
      data: { name: "Test Cafe B" },
    });
    orgAId = orgA.id;
    orgBId = orgB.id;

    const outletA = await migratorPrisma.outlet.create({
      data: { organizationId: orgAId, name: "Outlet A1" },
    });
    const outletB = await migratorPrisma.outlet.create({
      data: { organizationId: orgBId, name: "Outlet B1" },
    });
    outletAId = outletA.id;
    outletBId = outletB.id;
  });

  afterAll(async () => {
    await migratorPrisma.item.deleteMany({
      where: { organizationId: { in: [orgAId, orgBId] } },
    });
    await migratorPrisma.outlet.deleteMany({
      where: { id: { in: [outletAId, outletBId] } },
    });
    await migratorPrisma.organization.deleteMany({
      where: { id: { in: [orgAId, orgBId] } },
    });
    await appPrisma.$disconnect();
    await migratorPrisma.$disconnect();
  });

  it("T01: allows same SKU across different organizations, rejects duplicate within same organization", async () => {
    const itemA = await withTenantContext(appPrisma, orgAId, (tx) =>
      tx.item.create({
        data: {
          organizationId: orgAId,
          sku: "ESP-001",
          name: "Espresso Beans",
          itemType: "RAW_MATERIAL",
          fulfillmentMode: "STOCKED",
          baseUnit: "gram",
        },
      }),
    );

    const itemB = await withTenantContext(appPrisma, orgBId, (tx) =>
      tx.item.create({
        data: {
          organizationId: orgBId,
          sku: "ESP-001",
          name: "Espresso Beans B",
          itemType: "RAW_MATERIAL",
          fulfillmentMode: "STOCKED",
          baseUnit: "gram",
        },
      }),
    );

    expect(itemA.sku).toBe("ESP-001");
    expect(itemB.sku).toBe("ESP-001");

    await expect(
      withTenantContext(appPrisma, orgAId, (tx) =>
        tx.item.create({
          data: {
            organizationId: orgAId,
            sku: "ESP-001",
            name: "Duplicate Espresso",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
          },
        }),
      ),
    ).rejects.toThrow();
  });

  it("T02: enforces fail-closed RLS, blocks cross-tenant read/write, and clears pooled context", async () => {
    // 1. Without tenant context, runtime role sees zero tenant rows (fail-closed)
    const noContextItems = await appPrisma.item.findMany();
    expect(noContextItems).toHaveLength(0);

    // 2. With Org A context, Org A only sees its own items (never Org B's)
    const orgAItems = await withTenantContext(appPrisma, orgAId, (tx) =>
      tx.item.findMany(),
    );
    expect(orgAItems.every((item) => item.organizationId === orgAId)).toBe(true);

    // 3. With Org A context, attempting to insert a row claiming Org B is rejected by RLS WITH CHECK
    await expect(
      withTenantContext(appPrisma, orgAId, (tx) =>
        tx.item.create({
          data: {
            organizationId: orgBId,
            sku: "HACK-001",
            name: "Cross Tenant Item",
            itemType: "RAW_MATERIAL",
            fulfillmentMode: "STOCKED",
            baseUnit: "gram",
          },
        }),
      ),
    ).rejects.toThrow();

    // 4. After transaction ends, pooled connection has no leftover app.organization_id
    const afterPoolItems = await appPrisma.item.findMany();
    expect(afterPoolItems).toHaveLength(0);
  });

  // Latihan / Scaffold untuk Anda (T25):
  // Uji bahwa role runtime `kalastock_app` ditolak saat mencoba UPDATE atau DELETE
  // pada tabel `stock_movements` (append-only ledger).
  test.todo(
    "T25: runtime role UPDATE/DELETE/TRUNCATE on stock_movements is rejected",
  );
});
