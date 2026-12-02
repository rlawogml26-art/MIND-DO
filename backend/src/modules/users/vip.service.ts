import { ErrorCode, type VipPlan } from "@mind-do/shared";
import * as repository from "./vip.repository.js";

const isTestGrantAllowed = (userId: number) =>
  process.env.VIP_TEST_GRANT_ENABLED === "true" &&
  process.env.VIP_TEST_GRANT_USER_IDS?.split(",")
    .map((id) => id.trim())
    .includes(String(userId));

export function getVipExpiration(startedAt: Date, plan: VipPlan) {
  const expiresAt = new Date(startedAt);
  const day = expiresAt.getUTCDate();
  expiresAt.setUTCMonth(
    expiresAt.getUTCMonth() + (plan === "MONTHLY" ? 1 : 12),
    1,
  );
  const lastDay = new Date(expiresAt);
  lastDay.setUTCMonth(lastDay.getUTCMonth() + 1, 0);
  expiresAt.setUTCDate(Math.min(day, lastDay.getUTCDate()));
  return expiresAt;
}

function toResponse(subscription: {
  id: number;
  plan: VipPlan;
  startedAt: Date;
  expiresAt: Date;
  canceledAt: Date | null;
}) {
  return {
    subscriptionId: subscription.id,
    plan: subscription.plan,
    startedAt: subscription.startedAt.toISOString(),
    expiresAt: subscription.expiresAt.toISOString(),
    canceledAt: subscription.canceledAt?.toISOString() ?? null,
  };
}

export async function getVipStatus(userId: number) {
  const subscription = await repository.getCurrentSubscription(userId);
  return {
    canTestSubscribe: isTestGrantAllowed(userId) === true,
    subscription: subscription ? toResponse(subscription) : null,
  };
}

export async function subscribeToVip(userId: number, plan: VipPlan) {
  if (!isTestGrantAllowed(userId)) return ErrorCode.VIP_TEST_GRANT_NOT_ALLOWED;
  const result = await repository.createSubscription(
    userId,
    plan,
    (startedAt) => getVipExpiration(startedAt, plan),
  );
  if (result.status === "user_not_found") return ErrorCode.UNAUTHORIZED;
  if (result.status === "already_subscribed")
    return ErrorCode.ALREADY_SUBSCRIBED;
  return toResponse(result.subscription);
}

export async function cancelVip(userId: number) {
  const result = await repository.cancelSubscription(userId);
  if (result.status === "user_not_found") return ErrorCode.UNAUTHORIZED;
  if (result.status === "not_found")
    return ErrorCode.ACTIVE_SUBSCRIPTION_NOT_FOUND;
  if (result.status === "already_canceled")
    return ErrorCode.SUBSCRIPTION_ALREADY_CANCELED;
  return toResponse(result.subscription);
}
