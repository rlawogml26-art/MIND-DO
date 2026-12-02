import { z } from "zod";

export const vipPlanSchema = z.enum(["MONTHLY", "YEARLY"]);
export type VipPlan = z.infer<typeof vipPlanSchema>;

export const createVipSubscriptionRequestSchema = z.object({
  plan: vipPlanSchema,
});

export const vipSubscriptionResponseSchema = z.object({
  subscriptionId: z.number().int().positive(),
  plan: vipPlanSchema,
  startedAt: z.iso.datetime(),
  expiresAt: z.iso.datetime(),
  canceledAt: z.iso.datetime().nullable(),
});

export const vipStatusResponseSchema = z.object({
  canTestSubscribe: z.boolean(),
  subscription: vipSubscriptionResponseSchema.nullable(),
});
