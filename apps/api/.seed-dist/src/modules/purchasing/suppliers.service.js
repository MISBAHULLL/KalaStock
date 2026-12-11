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
exports.SuppliersService = void 0;
const common_1 = require("@nestjs/common");
const prisma_service_1 = require("../../database/prisma.service");
const tenant_context_1 = require("../../database/tenant-context");
let SuppliersService = class SuppliersService {
    prisma;
    constructor(prisma) {
        this.prisma = prisma;
    }
    async createSupplier(tenant, input) {
        const created = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.supplier.create({
            data: {
                organizationId: tenant.organizationId,
                name: input.name,
                isActive: true,
            },
        }));
        return {
            id: created.id.toString(),
            name: created.name,
            isActive: created.isActive,
        };
    }
    async listSuppliers(tenant, search) {
        const rows = await (0, tenant_context_1.withTenantContext)(this.prisma, tenant.organizationId, (tx) => tx.supplier.findMany({
            where: search ? { name: { contains: search, mode: "insensitive" } } : {},
            orderBy: { id: "asc" },
        }));
        return rows.map((row) => ({
            id: row.id.toString(),
            name: row.name,
            isActive: row.isActive,
        }));
    }
};
exports.SuppliersService = SuppliersService;
exports.SuppliersService = SuppliersService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [prisma_service_1.PrismaService])
], SuppliersService);
//# sourceMappingURL=suppliers.service.js.map