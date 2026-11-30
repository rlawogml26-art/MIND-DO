import { ErrorCode } from "@mind-do/shared";
import { createPhotoViewUrl } from "../../lib/photo-storage.js";
import * as repository from "./store.repository.js";

type Purchase = NonNullable<
  Awaited<ReturnType<typeof repository.findPurchase>>
>;

const ownsProduct = (
  purchase: Purchase | undefined,
  isVip: boolean,
  vipIncluded: boolean,
) => {
  if (purchase?.refundedAt) return false;
  if (purchase?.googlePlayOrderId && !purchase.googlePlayAcknowledgedAt)
    return false;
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
  const isFree = asset.price === 0 && !asset.vipIncluded;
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
