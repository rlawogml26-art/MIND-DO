import type { Prisma } from "../../generated/prisma/client.js";
import type { VipPlan } from "@mind-do/shared";
import { getPrismaClient } from "../../lib/prisma.js";

const subscriptionSelect = {
  id: true,
  plan: true,
  startedAt: true,
  expiresAt: true,
  canceledAt: true,
} satisfies Prisma.SubscriptionSelect;

function withLockedUser<T>(
  userId: number,
  update: (transaction: Prisma.TransactionClient, now: Date) => Promise<T>,
) {
  return getPrismaClient().$transaction(async (transaction) => {
    // 신청과 해지가 동시에 들어와도 한 계정의 구독 상태를 순서대로 갱신한다.
    const users = await transaction.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM users WHERE id = ${userId} AND deleted_at IS NULL FOR UPDATE
    `;
    if (users.length === 0) return { status: "user_not_found" as const };
    return update(transaction, new Date());
  });
}

const findCurrentSubscription = (
  transaction: Prisma.TransactionClient,
  userId: number,
  now: Date,
) =>
  transaction.subscription.findFirst({
    where: { userId, startedAt: { lte: now }, expiresAt: { gt: now } },
    orderBy: [{ canceledAt: "asc" }, { expiresAt: "desc" }, { id: "desc" }],
    select: subscriptionSelect,
  });

export const getCurrentSubscription = (userId: number) =>
  findCurrentSubscription(getPrismaClient(), userId, new Date());

export const cancelSubscription = (userId: number) =>
  withLockedUser(userId, async (transaction, now) => {
    const current = await findCurrentSubscription(transaction, userId, now);
    if (!current) return { status: "not_found" as const };
    if (current.canceledAt) return { status: "already_canceled" as const };

    const subscription = await transaction.subscription.update({
      where: { id: current.id },
      data: { canceledAt: now },
      select: subscriptionSelect,
    });
    return { status: "canceled" as const, subscription };
  });

export const createSubscription = (
  userId: number,
  plan: VipPlan,
  expirationFor: (startedAt: Date) => Date,
) =>
  withLockedUser(userId, async (transaction, now) => {
    if (await findCurrentSubscription(transaction, userId, now)) {
      return { status: "already_subscribed" as const };
    }
    const subscription = await transaction.subscription.create({
      data: { userId, plan, startedAt: now, expiresAt: expirationFor(now) },
      select: subscriptionSelect,
    });
    return { status: "created" as const, subscription };
  });
