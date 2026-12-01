import type { PurchaseHistoryResponse } from "@mind-do/shared";
import {
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
  UnauthorizedError,
} from "../auth/auth.service.js";
import * as repository from "./users.repository.js";

export const getPurchaseHistory = async (
  cookieHeader: string | undefined,
): Promise<PurchaseHistoryResponse> => {
  const userId = getAuthenticatedUserId(
    getAccessTokenFromCookieHeader(cookieHeader),
  );
  const now = new Date();
  const history = await repository.findPurchaseHistory(userId, now);
  if (!history) throw new UnauthorizedError();

  const isVipActive = history.subscriptions.some(
    ({ expiresAt }) => expiresAt > now,
  );

  return {
    isVipActive,
    purchases: history.purchases.map((purchase) => ({
      id: purchase.id,
      assetId: purchase.assetId,
      title: purchase.asset.name,
      paidPrice: purchase.paidPrice,
      purchasedAt: purchase.purchasedAt.toISOString(),
      status: purchase.refundedAt ? "REFUNDED" : "PURCHASED",
      refundedAt: purchase.refundedAt?.toISOString() ?? null,
    })),
    subscriptions: isVipActive
      ? []
      : history.subscriptions.map((subscription) => ({
          id: subscription.id,
          plan: subscription.plan,
          startedAt: subscription.startedAt.toISOString(),
          expiresAt: subscription.expiresAt.toISOString(),
          canceledAt: subscription.canceledAt?.toISOString() ?? null,
        })),
  };
};

export const getCurrentUser = async (cookieHeader: string | undefined) => {
  const userId = getAuthenticatedUserId(
    getAccessTokenFromCookieHeader(cookieHeader),
  );
  const user = await repository.getUserById(userId);
  if (!user) throw new UnauthorizedError();

  return {
    userId: user.id,
    email: user.email,
    name: user.nickname,
  };
};
