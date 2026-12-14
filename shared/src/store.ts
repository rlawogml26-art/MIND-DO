import { z } from "zod";
import { stickerIdSchema, TICKET_STICKER_MAX } from "./ticket-design.js";

const stickerType = z.literal("STICKER");
const id = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export const storeProductsQuerySchema = z.object({
  type: stickerType.optional(),
});
export const acquireAssetParamsSchema = z.object({
  assetId: z
    .string()
    .regex(/^[1-9]\d*$/)
    .transform(Number)
    .pipe(id),
});
export const storeProductsResponseSchema = z.object({
  isVip: z.boolean(),
  items: z.array(
    z.object({
      id,
      type: stickerType,
      name: z.string(),
      previewUrl: z.url(),
      price: z.number().int().nonnegative(),
      vipIncluded: z.boolean(),
      isOwned: z.boolean(),
    }),
  ),
});
export const acquireAssetResponseSchema = z.object({
  purchaseId: id,
  assetId: id,
  paidPrice: z.number().int().nonnegative(),
  purchasedAt: z.iso.datetime(),
});

export const stickerPermissionRequestSchema = z.object({
  stickerIds: z.array(stickerIdSchema).max(TICKET_STICKER_MAX),
});

export const stickerPermissionResponseSchema = z.object({
  isVipActive: z.boolean(),
  allowed: z.boolean(),
  unauthorizedStickerIds: z.array(stickerIdSchema),
  items: z.array(
    z.object({
      stickerId: stickerIdSchema,
      name: z.string(),
      vipIncluded: z.boolean(),
      canUse: z.boolean(),
      reason: z
        .enum(["VIP_SUBSCRIPTION_REQUIRED", "PURCHASE_REQUIRED"])
        .nullable(),
    }),
  ),
});
