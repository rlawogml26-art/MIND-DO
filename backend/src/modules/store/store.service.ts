import { ErrorCode } from "@mind-do/shared";
import { createPhotoViewUrl } from "../../lib/photo-storage.js";
import * as repository from "./store.repository.js";

type Purchase = NonNullable<
  Awaited<ReturnType<typeof repository.findPurchase>>
>;

const isFreeSticker = (asset: { price: number; vipIncluded: boolean }) =>
  asset.price === 0 && !asset.vipIncluded;

export class StickerPermissionError extends Error {
  constructor(
    readonly code:
      | ErrorCode.INVALID_STICKER_ID
      | ErrorCode.FORBIDDEN_VIP_STICKER
      | ErrorCode.FORBIDDEN_STICKER_ACCESS,
  ) {
    super(code);
  }
}

const ownsProduct = (
  purchase: Purchase | undefined,
  isVip: boolean,
  vipIncluded: boolean,
) => {
  if (purchase?.refundedAt) return false;
  return (
    purchase?.acquisitionType === "FREE" ||
    (purchase !== undefined && purchase.paidPrice > 0) ||
    (isVip && (vipIncluded || purchase?.acquisitionType === "VIP"))
  );
};

export async function getProducts(userId: number) {
  const [products, isVip] = await Promise.all([
    repository.findProducts(userId),
    repository.hasActiveSubscription(userId, new Date()),
  ]);
  const items = await Promise.all(
    products.map(async ({ s3Key, purchases, ...product }) => ({
      ...product,
      type: "STICKER" as const,
      previewUrl: await createPhotoViewUrl(s3Key),
      isOwned: ownsProduct(purchases[0], isVip, product.vipIncluded),
    })),
  );
  return { isVip, items };
}

export async function getVipSubscriptionStatus(
  userId: number,
  now = new Date(),
) {
  const subscription = await repository.findLatestStartedSubscription(
    userId,
    now,
  );
  if (!subscription) return { isVipActive: false, expiredAt: null };
  const isVipActive = subscription.expiresAt > now;
  return {
    isVipActive,
    expiredAt: isVipActive ? null : subscription.expiresAt.toISOString(),
  };
}

export async function acquireAsset(userId: number, assetId: number) {
  const asset = await repository.findAsset(assetId);
  if (!asset) return ErrorCode.ASSET_NOT_FOUND;
  const purchase = await repository.findPurchase(userId, assetId);
  if (purchase?.refundedAt) return ErrorCode.ASSET_ALREADY_REFUNDED;
  const isVip = await repository.hasActiveSubscription(userId, new Date());
  if (purchase) {
    return purchase.acquisitionType === "VIP" && !isVip
      ? ErrorCode.PAYMENT_REQUIRED
      : ErrorCode.ALREADY_OWNED_ASSET;
  }
  const isFree = isFreeSticker(asset);
  if (!isFree && !(isVip && asset.vipIncluded))
    return ErrorCode.PAYMENT_REQUIRED;

  const acquired = await repository.createAcquisition(
    userId,
    assetId,
    isFree ? "FREE" : "VIP",
  );
  if (!acquired) return ErrorCode.ALREADY_OWNED_ASSET;
  return {
    purchaseId: acquired.id,
    assetId: acquired.assetId,
    paidPrice: acquired.paidPrice,
    purchasedAt: acquired.purchasedAt.toISOString(),
  };
}

async function getStickerAccess(
  userId: number,
  stickerIds: readonly number[],
  now = new Date(),
) {
  const ids = [...new Set(stickerIds)];
  const [assets, isVipActive] = await Promise.all([
    repository.findProducts(userId, ids),
    repository.hasActiveSubscription(userId, now),
  ]);
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const items = ids.flatMap((stickerId) => {
    const asset = assetsById.get(stickerId);
    if (!asset) return [];
    const { name, vipIncluded, purchases } = asset;
    const canUse =
      isFreeSticker(asset) ||
      ownsProduct(purchases[0], isVipActive, vipIncluded);
    const reason = canUse
      ? null
      : vipIncluded && !isVipActive
        ? ("VIP_SUBSCRIPTION_REQUIRED" as const)
        : ("PURCHASE_REQUIRED" as const);
    return [{ stickerId, name, vipIncluded, canUse, reason }];
  });
  return { ids, isVipActive, items };
}

export async function checkStickerPermissions(
  userId: number,
  stickerIds: readonly number[],
) {
  const { ids, isVipActive, items } = await getStickerAccess(
    userId,
    stickerIds,
  );
  if (ids.length !== items.length)
    throw new StickerPermissionError(ErrorCode.INVALID_STICKER_ID);
  const unauthorizedStickerIds = items
    .filter((item) => !item.canUse)
    .map((item) => item.stickerId);
  return {
    isVipActive,
    allowed: unauthorizedStickerIds.length === 0,
    unauthorizedStickerIds,
    items,
  };
}

export async function requireStickerPermissions(
  userId: number,
  stickerIds: readonly number[],
) {
  if (stickerIds.length === 0) return;
  const result = await checkStickerPermissions(userId, stickerIds);
  if (result.allowed) return;
  throw new StickerPermissionError(
    result.items.some((item) => item.reason === "VIP_SUBSCRIPTION_REQUIRED")
      ? ErrorCode.FORBIDDEN_VIP_STICKER
      : ErrorCode.FORBIDDEN_STICKER_ACCESS,
  );
}

export async function getUsableStickerIds(
  userId: number,
  stickerIds: readonly number[],
  now?: Date,
) {
  const { items } = await getStickerAccess(userId, stickerIds, now);
  return new Set(
    items.filter((item) => item.canUse).map((item) => item.stickerId),
  );
}
