import { getPrismaClient } from "../../lib/prisma.js";

export const findPurchaseHistory = (userId: number, now: Date) =>
  getPrismaClient().user.findFirst({
    where: { id: userId, deletedAt: null },
    select: {
      purchases: {
        where: { paidPrice: { gt: 0 }, asset: { type: "STICKER" } },
        orderBy: [{ purchasedAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          assetId: true,
          paidPrice: true,
          purchasedAt: true,
          refundedAt: true,
          asset: { select: { name: true } },
        },
      },
      subscriptions: {
        where: { startedAt: { lte: now } },
        orderBy: [{ startedAt: "desc" }, { id: "desc" }],
        select: {
          id: true,
          plan: true,
          startedAt: true,
          expiresAt: true,
          canceledAt: true,
        },
      },
    },
  });

export const getUserById = (userId: number) =>
  getPrismaClient().user.findFirst({
    where: { id: userId, deletedAt: null },
    select: { id: true, email: true, nickname: true },
  });
