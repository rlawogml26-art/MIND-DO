import { Prisma } from "../../generated/prisma/client.js";
import { getPrismaClient } from "../../lib/prisma.js";

const select = {
  id: true,
  userId: true,
  assetId: true,
  paidPrice: true,
  purchasedAt: true,
  refundedAt: true,
  googlePlayOrderId: true,
  googlePlayTokenHash: true,
  googlePlayAcknowledgedAt: true,
} satisfies Prisma.PurchaseSelect;

export const findPlayProduct = (id: number) =>
  getPrismaClient().asset.findFirst({
    where: { id, type: "STICKER" },
    select: { id: true, name: true, price: true, googlePlayProductId: true },
  });

export const findOrderOrOwnership = (
  userId: number,
  assetId: number,
  orderId: string,
  tokenHash: string,
) =>
  getPrismaClient().purchase.findMany({
    where: {
      OR: [
        { userId, assetId },
        { googlePlayOrderId: orderId },
        { googlePlayTokenHash: tokenHash },
      ],
    },
    select,
  });

export async function reserveVerifiedPurchase(input: {
  userId: number;
  assetId: number;
  paidPrice: number;
  orderId: string;
  tokenHash: string;
}) {
  try {
    return await getPrismaClient().purchase.create({
      data: {
        userId: input.userId,
        assetId: input.assetId,
        paidPrice: input.paidPrice,
        googlePlayOrderId: input.orderId,
        googlePlayTokenHash: input.tokenHash,
      },
      select,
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

export const finishVerifiedPurchase = (id: number) =>
  getPrismaClient().purchase.updateMany({
    where: { id, refundedAt: null, googlePlayAcknowledgedAt: null },
    data: { googlePlayAcknowledgedAt: new Date() },
  });
