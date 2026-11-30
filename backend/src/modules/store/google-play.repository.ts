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

async function lockPlayOrder(
  transaction: Prisma.TransactionClient,
  orderId: string,
  tokenHash: string,
) {
  // 구매 저장과 환불 알림이 역순으로 와도 같은 주문 행을 먼저 잠근다.
  await transaction.$executeRaw`
    INSERT INTO google_play_order_refunds (order_id, token_hash)
    VALUES (${orderId}, ${tokenHash})
    ON DUPLICATE KEY UPDATE order_id = order_id
  `;
  return transaction.googlePlayOrderRefund.findUniqueOrThrow({
    where: { orderId },
  });
}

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
    return await getPrismaClient().$transaction(async (transaction) => {
      const order = await lockPlayOrder(
        transaction,
        input.orderId,
        input.tokenHash,
      );
      if (order.refundedAt || order.tokenHash !== input.tokenHash)
        return "invalid_order" as const;
      return transaction.purchase.create({
        data: {
          userId: input.userId,
          assetId: input.assetId,
          paidPrice: input.paidPrice,
          googlePlayOrderId: input.orderId,
          googlePlayTokenHash: input.tokenHash,
        },
        select,
      });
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

export const recordPlayRefund = (
  orderId: string,
  tokenHash: string,
  refundedAt: Date,
) =>
  getPrismaClient().$transaction(async (transaction) => {
    const order = await lockPlayOrder(transaction, orderId, tokenHash);
    if (order.tokenHash !== tokenHash) return;
    if (!order.refundedAt) {
      await transaction.googlePlayOrderRefund.update({
        where: { orderId },
        data: { refundedAt },
      });
    }
    await transaction.purchase.updateMany({
      where: {
        googlePlayOrderId: orderId,
        googlePlayTokenHash: tokenHash,
        refundedAt: null,
      },
      data: { refundedAt: order.refundedAt ?? refundedAt },
    });
  });
