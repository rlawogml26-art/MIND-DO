import { createHash, createHmac } from "node:crypto";
import {
  ErrorCode,
  type googlePlayPurchaseRequestSchema,
} from "@mind-do/shared";
import type { z } from "zod";
import {
  acknowledgePlayPurchase,
  assertPlayConfigured,
  getVerifiedPlayPurchase,
  PlayUnavailableError,
  PlayVerificationError,
} from "./google-play.client.js";
import * as repository from "./google-play.repository.js";
import { findPurchase } from "./store.repository.js";

const accountBinding = (userId: number) => {
  const secret = process.env.GOOGLE_PLAY_ACCOUNT_BINDING_SECRET;
  if (!secret) throw new PlayUnavailableError();
  return createHmac("sha256", secret).update(String(userId)).digest("hex");
};

export async function startStickerCheckout(userId: number, assetId: number) {
  const asset = await repository.findPlayProduct(assetId);
  if (!asset?.googlePlayProductId || asset.price <= 0)
    return ErrorCode.STICKER_NOT_FOUND;
  if (await findPurchase(userId, assetId))
    return ErrorCode.ALREADY_OWNED_STICKER;
  assertPlayConfigured();
  return {
    productId: asset.googlePlayProductId,
    obfuscatedAccountId: accountBinding(userId),
  };
}

export async function purchaseSticker(
  userId: number,
  assetId: number,
  input: z.infer<typeof googlePlayPurchaseRequestSchema>,
) {
  const asset = await repository.findPlayProduct(assetId);
  if (!asset?.googlePlayProductId || asset.price <= 0)
    return ErrorCode.STICKER_NOT_FOUND;
  if (asset.googlePlayProductId !== input.productId)
    throw new PlayVerificationError();

  const { orderId, productId, purchaseToken } = input;
  const tokenHash = createHash("sha256").update(purchaseToken).digest("hex");
  const findExisting = () =>
    repository.findOrderOrOwnership(userId, assetId, orderId, tokenHash);
  const resumable = (rows: Awaited<ReturnType<typeof findExisting>>) =>
    rows.length === 1 &&
    rows.find(
      (row) =>
        row.userId === userId &&
        row.assetId === assetId &&
        row.googlePlayOrderId === orderId &&
        row.googlePlayTokenHash === tokenHash &&
        !row.googlePlayAcknowledgedAt &&
        !row.refundedAt,
    );

  const records = await findExisting();
  let purchase = resumable(records) || null;
  if (records.length && !purchase) return ErrorCode.ALREADY_OWNED_STICKER;

  const expectedAccount = accountBinding(userId);
  const verified = await getVerifiedPlayPurchase(productId, purchaseToken);
  if (
    verified.orderId !== orderId ||
    verified.obfuscatedExternalAccountId !== expectedAccount
  )
    throw new PlayVerificationError();

  // 확인 호출 전에 주문을 예약해야 외부 응답을 잃어도 같은 계정의 동일 주문으로 재개할 수 있다.
  const reserved =
    purchase ??
    (await repository.reserveVerifiedPurchase({
      userId,
      assetId,
      paidPrice: asset.price,
      orderId,
      tokenHash,
    }));
  if (reserved === "invalid_order") throw new PlayVerificationError();
  purchase = reserved;
  purchase ??= resumable(await findExisting()) || null;
  if (!purchase) return ErrorCode.ALREADY_OWNED_STICKER;
  if (verified.acknowledgementState === 0)
    await acknowledgePlayPurchase(productId, purchaseToken);

  const { count } = await repository.finishVerifiedPurchase(purchase.id);
  if (!count) return ErrorCode.ALREADY_OWNED_STICKER;
  return {
    purchaseId: purchase.id,
    assetId,
    assetType: "STICKER" as const,
    assetName: asset.name,
    platform: "GOOGLE_PLAY" as const,
    orderId,
    paidPrice: purchase.paidPrice,
    purchasedAt: purchase.purchasedAt.toISOString(),
    isOwned: true as const,
  };
}
