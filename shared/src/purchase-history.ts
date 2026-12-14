import { z } from "zod";

export const purchaseHistoryResponseSchema = z.object({
  isVipActive: z.boolean(),
  purchases: z.array(
    z.object({
      id: z.number().int().positive(),
      assetId: z.number().int().positive(),
      title: z.string(),
      paidPrice: z.number().int().positive(),
      purchasedAt: z.iso.datetime(),
      status: z.enum(["PURCHASED", "REFUNDED"]),
      refundedAt: z.iso.datetime().nullable(),
    }),
  ),
  subscriptions: z.array(
    z.object({
      id: z.number().int().positive(),
      plan: z.enum(["MONTHLY", "YEARLY"]),
      startedAt: z.iso.datetime(),
      expiresAt: z.iso.datetime(),
      canceledAt: z.iso.datetime().nullable(),
    }),
  ),
});

export type PurchaseHistoryResponse = z.infer<
  typeof purchaseHistoryResponseSchema
>;
