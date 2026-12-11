"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WasteService = void 0;
const common_1 = require("@nestjs/common");
const contracts_1 = require("@kalastock/contracts");
const domain_1 = require("@kalastock/domain");
const domain_exception_1 = require("../../common/errors/domain.exception");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const recipes_service_1 = require("../recipes/recipes.service");
const reconciliation_helpers_1 = require("./reconciliation.helpers");
let WasteService = class WasteService {
    prisma;
    inventoryDomain;
    recipesService;
    constructor(prisma, inventoryDomain, recipesService) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
        this.recipesService = recipesService;
    }
    /**
     * Posts a waste or internal-use record atomically (FR-WASTE-001..009, T26):
     * - STOCKED item -> direct WASTE_OUT / INTERNAL_USE_OUT
     * - MAKE_TO_ORDER item -> expands published recipe at `effectiveAt` into STOCKED leaves (FR-WASTE-006)
     * - Never creates negative stock (FR-WASTE-005 -> 422 INSUFFICIENT_STOCK)
     */
    async postWasteRecord(tenant, idempotencyKey, input) {
        if (!idempotencyKey || idempotencyKey.trim().length === 0) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.VALIDATION_ERROR, "Header Idempotency-Key wajib diisi.");
        }
        const itemId = BigInt(input.itemId);
        const effectiveAt = new Date(input.effectiveAt);
        const item = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.item.findUnique({
            where: { id: itemId },
            select: { id: true, fulfillmentMode: true, isActive: true },
        }));
        if (!item || !item.isActive) {
            throw new domain_exception_1.DomainException(contracts_1.ERROR_CODES.NOT_FOUND, "Item waste tidak ditemukan atau nonaktif.");
        }
        let leaves;
        if (item.fulfillmentMode === "STOCKED") {
            leaves = [
                {
                    itemId,
                    qty: (0, domain_1.quantizeDecimal)((0, domain_1.parseStrictDecimal)(input.qty, "qty"), domain_1.QUANTITY_SCALE),
                },
            ];
        }
        else {
            const resolved = await this.recipesService.resolveConsumptionAtEventTime(tenant, itemId, input.qty, effectiveAt);
            leaves = resolved.leaves.map((leaf) => ({
                itemId: BigInt(leaf.itemId),
                qty: leaf.qty,
            }));
        }
        const postingLines = (0, reconciliation_helpers_1.buildWastePostingLines)(input.reason, leaves);
        let createdId = null;
        const posting = await this.inventoryDomain.postMovements(tenant, {
            operation: input.reason === "INTERNAL_USE" ? "INTERNAL_USE_POST" : "WASTE_POST",
            idempotencyKey: idempotencyKey.trim(),
            effectiveAt,
            lines: postingLines,
            beforeCommitHook: async (tx, inventoryTransactionId) => {
                const created = await tx.wasteRecord.create({
                    data: {
                        organizationId: tenant.organizationId,
                        outletId: tenant.outletId,
                        itemId,
                        qty: input.qty,
                        reason: input.reason,
                        notes: input.notes ?? null,
                        effectiveAt,
                        status: "POSTED",
                        inventoryTransactionId,
                    },
                    select: { id: true },
                });
                createdId = created.id;
            },
        });
        const persisted = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => createdId !== null
            ? tx.wasteRecord.findUniqueOrThrow({ where: { id: createdId } })
            : tx.wasteRecord.findFirstOrThrow({
                where: { inventoryTransactionId: BigInt(posting.inventoryTransactionId) },
            }));
        return {
            record: this.toView(persisted),
            posting,
        };
    }
    async listWasteRecords(tenant) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.wasteRecord.findMany({
            where: { outletId: tenant.outletId },
            orderBy: [{ effectiveAt: "desc" }, { id: "desc" }],
        }));
        return rows.map((row) => this.toView(row));
    }
    toView(row) {
        return {
            id: row.id.toString(),
            itemId: row.itemId.toString(),
            qty: row.qty.toFixed(6),
            reason: row.reason,
            notes: row.notes,
            effectiveAt: row.effectiveAt.toISOString(),
            status: row.status,
            inventoryTransactionId: row.inventoryTransactionId
                ? row.inventoryTransactionId.toString()
                : null,
        };
    }
};
exports.WasteService = WasteService;
exports.WasteService = WasteService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService,
        recipes_service_1.RecipesService])
], WasteService);
//# sourceMappingURL=waste.service.js.map