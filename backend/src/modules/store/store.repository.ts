import { Prisma } from "../../generated/prisma/client.js";
import { getPrismaClient } from "../../lib/prisma.js";

const assetSelect = {
  id: true,
  name: true,
  s3Key: true,
  price: true,
  vipIncluded: true,
} satisfies Prisma.AssetSelect;
const purchaseSelect = {
  acquisitionType: true,
  paidPrice: true,
  refundedAt: true,
} satisfies Prisma.PurchaseSelect;

export const findProducts = (userId: number, assetIds?: readonly number[]) =>
  getPrismaClient().asset.findMany({
    where: {
      type: "STICKER",
      ...(assetIds ? { id: { in: [...assetIds] } } : {}),
    },
    orderBy: { id: "asc" },
    select: {
      ...assetSelect,
      pack: {
        select: {
          price: true,
          vipIncluded: true,
          purchases: { where: { userId }, select: purchaseSelect },
        },
      },
      purchases: { where: { userId }, select: purchaseSelect },
    },
  });

export const findStickerKeys = (ids: readonly number[]) =>
  getPrismaClient().asset.findMany({
    where: { type: "STICKER", id: { in: [...ids] } },
    select: { id: true, s3Key: true },
  });

export const findAsset = (id: number) =>
  getPrismaClient().asset.findFirst({
    where: { id, type: "STICKER" },
    select: assetSelect,
  });

export const findPurchase = (userId: number, assetId: number) =>
  getPrismaClient().purchase.findUnique({
    where: { userId_assetId: { userId, assetId } },
    select: purchaseSelect,
  });

export async function hasActiveSubscription(userId: number, now: Date) {
  return (
    (await getPrismaClient().subscription.count({
      where: { userId, startedAt: { lte: now }, expiresAt: { gt: now } },
    })) > 0
  );
}

export const findLatestStartedSubscription = (userId: number, now: Date) =>
  getPrismaClient().subscription.findFirst({
    where: { userId, startedAt: { lte: now } },
    orderBy: { expiresAt: "desc" },
    select: { expiresAt: true },
  });

export async function createAcquisition(
  userId: number,
  assetId: number,
  acquisitionType: "FREE" | "VIP",
) {
  try {
    return await getPrismaClient().purchase.create({
      data: { userId, assetId, acquisitionType, paidPrice: 0 },
      select: { id: true, assetId: true, paidPrice: true, purchasedAt: true },
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      return null;
    throw error;
  }
}
