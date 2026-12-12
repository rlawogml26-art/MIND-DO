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

const ownsProduct = (purchase: Purchase | undefined, isVip: boolean) => {
  if (purchase?.refundedAt) return false;
  return (
    purchase?.acquisitionType === "FREE" ||
    (purchase !== undefined && purchase.paidPrice > 0) ||
    (isVip && purchase?.acquisitionType === "VIP")
  );
};

function stickerAccess(
  asset: Awaited<ReturnType<typeof repository.findProducts>>[number],
  isVip: boolean,
) {
  const { price, vipIncluded } = asset.pack ?? asset;
  const isOwned =
    (isVip && vipIncluded) ||
    ownsProduct(asset.purchases[0], isVip) ||
    ownsProduct(asset.pack?.purchases[0], isVip);
  return { price, vipIncluded, isOwned };
}

export async function getProducts(userId: number) {
  const [products, isVip] = await Promise.all([
    repository.findProducts(userId),
    repository.hasActiveSubscription(userId, new Date()),
  ]);
  const items = await Promise.all(
    products.map(async (product) => ({
      id: product.id,
      name: product.name,
      type: "STICKER" as const,
      previewUrl: await createPhotoViewUrl(product.s3Key),
      ...stickerAccess(product, isVip),
    })),
  );
  return { isVip, items };
}

// 티켓에 붙은 스티커의 그림 링크 (12/2). 사진과 같은 서명 링크 함수로 만든다.
// 티켓을 볼 수 있는지는 부르는 쪽(티켓 service)이 이미 확인했다. 스티커 사용 권한은 붙일 때 검사했으므로
// 여기서는 다시 보지 않는다 (구독이 끝나도 붙인 스티커는 보인다, 12/1 결정)
export async function getStickerImageUrls(
  stickerIds: readonly number[],
): Promise<Map<number, string>> {
  const ids = [...new Set(stickerIds)];
  if (ids.length === 0) return new Map();
  const assets = await repository.findStickerKeys(ids);
  return new Map(
    await Promise.all(
      assets.map(
        async ({ id, s3Key }) => [id, await createPhotoViewUrl(s3Key)] as const,
      ),
    ),
  );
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

async function getStickerAccess(userId: number, stickerIds: readonly number[]) {
  const ids = [...new Set(stickerIds)];
  const [assets, isVipActive] = await Promise.all([
    repository.findProducts(userId, ids),
    repository.hasActiveSubscription(userId, new Date()),
  ]);
  const assetsById = new Map(assets.map((asset) => [asset.id, asset]));
  const items = ids.flatMap((stickerId) => {
    const asset = assetsById.get(stickerId);
    if (!asset) return [];
    const { name } = asset;
    const access = stickerAccess(asset, isVipActive);
    const { vipIncluded } = access;
    const canUse = isFreeSticker(access) || access.isOwned;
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
