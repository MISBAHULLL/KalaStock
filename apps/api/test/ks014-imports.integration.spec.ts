import { PrismaClient } from "@prisma/client";
import { getPermissionsForRole } from "../src/common/auth/permissions";
import type { TenantContext } from "../src/common/auth/tenant-context.types";
import type { PrismaService } from "../src/database/prisma.service";
import { CatalogService } from "../src/modules/catalog/catalog.service";
import { ImportsService } from "../src/modules/imports/imports.service";
import { InventoryDomainService } from "../src/modules/inventory/inventory-domain.service";
import { InventoryQueryService } from "../src/modules/inventory/inventory-query.service";
import { OrganizationsService } from "../src/modules/organizations/organizations.service";
import { OpeningBalanceService } from "../src/modules/purchasing/opening-balance.service";
import { RecipesService } from "../src/modules/recipes/recipes.service";
import { SalesService } from "../src/modules/sales/sales.service";
import { deleteTestOrgStockMovements } from "./helpers/cleanup-ledger";

const testDatabaseUrl =
  process.env["TEST_DATABASE_URL"] ??
  "postgresql://kalastock_app:kalastock_dev_pass@localhost:5432/kalastock_test?schema=public";

const migrationDatabaseUrl =
  process.env["MIGRATION_DATABASE_URL"] ??
  "postgresql://kalastock_migrator:kalastock_migrator_pass@localhost:5432/kalastock_test?schema=public";

describe("KS-014 Unit 2: POS CSV Staging, Menu Mapping, Dedupe/Conflict (T17), Identical Lines (T18), Crash Resume (T37) & Non-Stock/Unmapped (T45)", () => {
  const appPrisma = new PrismaClient({ datasources: { db: { url: testDatabaseUrl } } });
  const migratorPrisma = new PrismaClient({ datasources: { db: { url: migrationDatabaseUrl } } });

  const prismaLike = appPrisma as unknown as PrismaService;
  const orgsService = new OrganizationsService(prismaLike);
  const catalogService = new CatalogService(prismaLike);
  const inventoryService = new InventoryDomainService(prismaLike);
  const inventoryQuery = new InventoryQueryService(prismaLike);
  const openingService = new OpeningBalanceService(prismaLike, inventoryService);
  const recipesService = new RecipesService(prismaLike);
  const salesService = new SalesService(prismaLike, inventoryService, recipesService);
  const importsService = new ImportsService(prismaLike, salesService);

  let userId: bigint;
  let tenant: TenantContext;
  let beansId: string;
  let croissantId: string;
  let latteId: string;

  beforeAll(async () => {
    const suffix = Date.now().toString();
    const user = await migratorPrisma.user.create({
      data: { email: `ks014-${suffix}@kalastock.test`, passwordHash: "scrypt$16384$8$1$aa$bb" },
    });
    userId = user.id;

    const ws = await orgsService.createOrganization(userId, {
      name: "Kopi KS014 Imports",
      outletName: "Outlet CSV",
      timezone: "Asia/Jakarta",
      currency: "IDR",
    });

    tenant = {
      userId,
      organizationId: BigInt(ws.organizationId),
      outletId: BigInt(ws.outletId),
      role: "OWNER",
      permissions: getPermissionsForRole("OWNER"),
    };

    beansId = (
      await catalogService.createItem(tenant, {
        sku: "KS014-BEANS",
        name: "Arabica Beans",
        itemType: "RAW_MATERIAL",
        fulfillmentMode: "STOCKED",
        baseUnit: "gram",
      })
    ).id;
    croissantId = (
      await catalogService.createItem(tenant, {
        sku: "KS014-CROISSANT",
        name: "Butter Croissant",
        itemType: "FINISHED_GOOD",
        fulfillmentMode: "STOCKED",
        baseUnit: "pcs",
      })
    ).id;
    latteId = (
      await catalogService.createItem(tenant, {
        sku: "KS014-LATTE",
        name: "Iced Latte",
        itemType: "FINISHED_GOOD",
        fulfillmentMode: "MAKE_TO_ORDER",
        baseUnit: "pcs",
      })
    ).id;

    await openingService.postOpeningBalance(tenant, "ks014-open", {
      effectiveAt: "2026-12-06T07:00:00+07:00",
      lines: [
        { itemId: beansId, quantity: "1000", totalCost: "200000.00" }, // @200/g
        { itemId: croissantId, quantity: "20", totalCost: "200000.00" }, // @10000/pcs
      ],
    });

    const latteRecipe = await recipesService.createDraft(tenant, {
      outputItemId: latteId,
      yieldQty: "1",
      ingredients: [{ componentItemId: beansId, netQty: "18", wastePct: "0" }],
    });
    await recipesService.publishRecipe(tenant, BigInt(latteRecipe.id), {
      effectiveFrom: "2026-12-06T08:00:00+07:00",
    });

    // Map "ICED LATTE" (Regular) -> latteId, and "DELIVERY FEE" -> non-stock charge (T45)
    // Intentionally leave "CROISSANT" unmapped first!
    await importsService.upsertPosMenuMapping(tenant, {
      sourceSystem: "POS_CSV",
      externalItemKey: "Iced Latte",
      variantKey: "Regular",
      itemId: latteId,
      isNonStock: false,
      qtyMultiplier: "1.000000",
    });
    await importsService.upsertPosMenuMapping(tenant, {
      sourceSystem: "POS_CSV",
      externalItemKey: "Delivery Fee",
      variantKey: "",
      itemId: null,
      isNonStock: true,
      qtyMultiplier: "1.000000",
    });
  });

  afterAll(async () => {
    const orgId = tenant.organizationId;
    await migratorPrisma.importRow.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.importBatch.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.posMenuMapping.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.recipeResolutionTrace.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.salesItemConsumption.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.salesOrderItem.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.salesOrder.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.recipeIngredient.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.recipe.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.outletItemStock.updateMany({
      where: { organizationId: orgId },
      data: { lastMovementId: null },
    });
    await deleteTestOrgStockMovements(migratorPrisma, [orgId]);
    await migratorPrisma.inventoryTransaction.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.outletItemStock.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.item.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.outletMembership.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.organizationMembership.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.outlet.deleteMany({ where: { organizationId: orgId } });
    await migratorPrisma.organization.deleteMany({ where: { id: orgId } });
    await migratorPrisma.user.deleteMany({ where: { id: userId } });

    await appPrisma.$disconnect();
    await migratorPrisma.$disconnect();
  });

  it("T18 & T45: retains identical legitimate lines, posts non-stock fee with zero stock mutation, holds unmapped real menu until mapped", async () => {
    const csv = [
      "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
      "POS-100,2026-12-06T10:00:00+07:00,Iced Latte,Regular,1,25000.00,0.00",
      "POS-100,2026-12-06T10:00:00+07:00,Iced Latte,Regular,1,25000.00,0.00",
      "POS-100,2026-12-06T10:00:00+07:00,Delivery Fee,,1,5000.00,0.00",
      "POS-101,2026-12-06T10:05:00+07:00,Butter Croissant,,2,18000.00,0.00",
    ].join("\n");

    const staged = await importsService.stageCsvImport(tenant, {
      sourceSystem: "POS_CSV",
      csvContent: csv,
    });
    const firstRun = await importsService.processImportBatch(tenant, BigInt(staged.id));

    expect(firstRun.status).toBe("COMPLETED_WITH_ERRORS");
    expect(firstRun.result.postedReceipts).toBe(1); // POS-100 posted
    expect(firstRun.result.unmappedReceipts).toBe(1); // POS-101 held!

    // POS-100 consumed 2 x 18g = 36g beans (both identical lines retained!) -> 964g left; Croissant untouched at 20
    let balances = await inventoryQuery.listBalances(tenant);
    expect(balances.items.find((b) => b["itemId"] === beansId)?.["currentQty"]).toBe("964.000000");
    expect(balances.items.find((b) => b["itemId"] === croissantId)?.["currentQty"]).toBe("20.000000");

    // Map "Butter Croissant" and resume the SAME batch -> POS-100 skipped (0 double deduction), POS-101 now posts!
    await importsService.upsertPosMenuMapping(tenant, {
      sourceSystem: "POS_CSV",
      externalItemKey: "Butter Croissant",
      variantKey: "",
      itemId: croissantId,
      isNonStock: false,
      qtyMultiplier: "1.000000",
    });

    const resumed = await importsService.processImportBatch(tenant, BigInt(staged.id));
    expect(resumed.status).toBe("COMPLETED");
    expect(resumed.result.postedReceipts).toBe(2);
    expect(resumed.result.unmappedReceipts).toBe(0);

    balances = await inventoryQuery.listBalances(tenant);
    expect(balances.items.find((b) => b["itemId"] === beansId)?.["currentQty"]).toBe("964.000000"); // unchanged!
    expect(balances.items.find((b) => b["itemId"] === croissantId)?.["currentQty"]).toBe("18.000000"); // 20 - 2
  });

  it("T17: reimporting identical receipt in different row order skips without extra ledger; changed content flags CONFLICT", async () => {
    const mvCountBefore = await migratorPrisma.stockMovement.count({
      where: { organizationId: tenant.organizationId },
    });

    // Reimport POS-100 in REVERSED row order (exact same content -> DUPLICATE, 0 extra ledger!)
    const reimportSame = await importsService.stageCsvImport(tenant, {
      sourceSystem: "POS_CSV",
      csvContent: [
        "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
        "POS-100,2026-12-06T10:00:00+07:00,Delivery Fee,,1,5000.00,0.00",
        "POS-100,2026-12-06T10:00:00+07:00,Iced Latte,Regular,1,25000.00,0.00",
        "POS-100,2026-12-06T10:00:00+07:00,Iced Latte,Regular,1,25000.00,0.00",
      ].join("\n"),
    });
    const dupRes = await importsService.processImportBatch(tenant, BigInt(reimportSame.id));
    expect(dupRes.status).toBe("COMPLETED");
    expect(dupRes.result.duplicateReceipts).toBe(1);
    expect(dupRes.result.postedReceipts).toBe(0);

    // Reimport POS-100 with CHANGED content (price changed!) -> CONFLICT
    const reimportDiff = await importsService.stageCsvImport(tenant, {
      sourceSystem: "POS_CSV",
      csvContent: [
        "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
        "POS-100,2026-12-06T10:00:00+07:00,Iced Latte,Regular,5,25000.00,0.00",
      ].join("\n"),
    });
    const conflictRes = await importsService.processImportBatch(tenant, BigInt(reimportDiff.id));
    expect(conflictRes.status).toBe("COMPLETED_WITH_ERRORS");
    expect(conflictRes.result.conflictReceipts).toBe(1);
    expect(conflictRes.rows[0]?.status).toBe("CONFLICT");

    const mvCountAfter = await migratorPrisma.stockMovement.count({
      where: { organizationId: tenant.organizationId },
    });
    expect(mvCountAfter).toBe(mvCountBefore);
  });

  it("T37 & T40: mixed receipt results + mid-batch crash + clean resume with zero duplicate deduction & consistent ledger", async () => {
    const csv = [
      "external_receipt_no,sold_at,item_sku,variant,quantity,unit_price,discount",
      "POS-201,2026-12-06T11:00:00+07:00,Iced Latte,Regular,1,25000.00,0.00", // 18g beans
      "POS-202,2026-12-06T11:05:00+07:00,Iced Latte,Regular,1,25000.00,0.00", // 18g beans
      "POS-203,INVALID-DATE,Iced Latte,Regular,1,25000.00,0.00", // invalid row
    ].join("\n");

    const staged = await importsService.stageCsvImport(tenant, {
      sourceSystem: "POS_CSV",
      csvContent: csv,
    });

    // Simulate worker crash right after POS-201 posts
    await expect(
      importsService.processImportBatch(tenant, BigInt(staged.id), {
        afterReceiptProcessedHook: async (_key, count) => {
          if (count === 1) {
            throw new Error("Simulated worker crash mid-batch (T37)");
          }
        },
      }),
    ).rejects.toThrow("Simulated worker crash mid-batch (T37)");

    // Resume after crash: POS-201 skipped (no double deduction!), POS-202 posts, POS-203 stays INVALID
    const resumed = await importsService.processImportBatch(tenant, BigInt(staged.id));
    expect(resumed.status).toBe("COMPLETED_WITH_ERRORS");
    expect(resumed.result.postedReceipts).toBe(2);
    expect(resumed.result.invalidReceipts).toBe(1);

    // Beans: 964g - 18g (POS-201) - 18g (POS-202) = 928g (NOT 910g!)
    const balances = await inventoryQuery.listBalances(tenant);
    expect(balances.items.find((b) => b["itemId"] === beansId)?.["currentQty"]).toBe("928.000000");

    const recon = await inventoryQuery.reconcileOutletLedger(tenant);
    expect(recon.isConsistent).toBe(true);
  });
});
