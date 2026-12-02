import type { UpdateProfileRequest } from "@mind-do/shared";
import { Prisma } from "../../generated/prisma/client.js";
import { getPrismaClient } from "../../lib/prisma.js";

const profileSelect = {
  id: true,
  email: true,
  nickname: true,
  bio: true,
  profileImageKey: true,
} satisfies Prisma.UserSelect;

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
    select: profileSelect,
  });

export async function updateUserProfile(
  userId: number,
  data: UpdateProfileRequest,
) {
  try {
    return await getPrismaClient().user.update({
      where: { id: userId, deletedAt: null },
      data,
      select: profileSelect,
    });
  } catch (error: unknown) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2025"
    )
      return null;
    throw error;
  }
}
