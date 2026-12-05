import { Injectable } from "@nestjs/common";
import type { CreateSupplierRequest } from "@kalastock/contracts";
import type { TenantContext } from "../../common/auth/tenant-context.types";
import { PrismaService } from "../../database/prisma.service";
import { withTenantContext } from "../../database/tenant-context";

export interface SupplierView {
  readonly id: string;
  readonly name: string;
  readonly isActive: boolean;
}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService) {}

  async createSupplier(tenant: TenantContext, input: CreateSupplierRequest): Promise<SupplierView> {
    const created = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.supplier.create({
        data: {
          organizationId: tenant.organizationId,
          name: input.name,
          isActive: true,
        },
      }),
    );

    return {
      id: created.id.toString(),
      name: created.name,
      isActive: created.isActive,
    };
  }

  async listSuppliers(tenant: TenantContext, search?: string): Promise<readonly SupplierView[]> {
    const rows = await withTenantContext(this.prisma, tenant.organizationId, (tx) =>
      tx.supplier.findMany({
        where: search ? { name: { contains: search, mode: "insensitive" } } : {},
        orderBy: { id: "asc" },
      }),
    );

    return rows.map((row) => ({
      id: row.id.toString(),
      name: row.name,
      isActive: row.isActive,
    }));
  }
}
