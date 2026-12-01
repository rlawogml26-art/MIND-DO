import { z } from "zod";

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
