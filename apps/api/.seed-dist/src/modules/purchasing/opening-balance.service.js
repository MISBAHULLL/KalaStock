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
exports.OpeningBalanceService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
const inventory_domain_service_1 = require("../inventory/inventory-domain.service");
const purchasing_helpers_1 = require("./purchasing.helpers");
let OpeningBalanceService = class OpeningBalanceService {
    prisma;
    inventoryDomain;
    constructor(prisma, inventoryDomain) {
        this.prisma = prisma;
        this.inventoryDomain = inventoryDomain;
    }
    async postOpeningBalance(tenant, idempotencyKey, input) {
        const uniqueIds = Array.from(new Set(input.lines.map((line) => BigInt(line.itemId))));
        const stockedItems = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.item.findMany({
            where: {
                id: { in: uniqueIds },
                fulfillmentMode: "STOCKED",
                isActive: true,
            },
            select: { id: true },
        }));
        const stockedItemIds = new Set(stockedItems.map((item) => item.id));
        const postingLines = (0, purchasing_helpers_1.buildOpeningBalanceLines)(input.lines, stockedItemIds);
        return this.inventoryDomain.postMovements(tenant, {
            operation: "OPENING_BALANCE",
            idempotencyKey,
            effectiveAt: new Date(input.effectiveAt),
            lines: postingLines,
        });
    }
};
exports.OpeningBalanceService = OpeningBalanceService;
exports.OpeningBalanceService = OpeningBalanceService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService,
        inventory_domain_service_1.InventoryDomainService])
], OpeningBalanceService);
//# sourceMappingURL=opening-balance.service.js.map