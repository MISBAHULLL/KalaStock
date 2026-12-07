import { z } from "zod";
import { emailSchema } from "./auth";
import { idStringSchema } from "./primitives";

export const orgRoleSchema = z.enum([
  "OWNER",
  "MANAGER",
  "INVENTORY_STAFF",
  "SALES_STAFF",
  "STAFF",
]);
export type OrgRoleContract = z.infer<typeof orgRoleSchema>;

export const memberStatusSchema = z.enum(["ACTIVE", "SUSPENDED"]);
export type MemberStatusContract = z.infer<typeof memberStatusSchema>;

export const inviteTeamMemberSchema = z.object({
  email: emailSchema,
  role: orgRoleSchema,
});
export type InviteTeamMemberRequest = z.infer<typeof inviteTeamMemberSchema>;

export const updateTeamMemberSchema = z
  .object({
    role: orgRoleSchema.optional(),
    status: memberStatusSchema.optional(),
  })
  .refine((v) => v.role !== undefined || v.status !== undefined, {
    message: "Minimal role atau status harus diisi.",
  });
export type UpdateTeamMemberRequest = z.infer<typeof updateTeamMemberSchema>;

export const listAuditLogsQuerySchema = z.object({
  action: z.string().trim().min(1).max(80).optional(),
  entityType: z.string().trim().min(1).max(80).optional(),
  cursor: idStringSchema.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});
export type ListAuditLogsQuery = z.infer<typeof listAuditLogsQuerySchema>;
