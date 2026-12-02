import { z } from "zod";

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string(),
  requestId: z.string(),
  details: z.record(z.unknown()).default({}),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
