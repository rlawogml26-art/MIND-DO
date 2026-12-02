import type {
  ProfilePhotoUploadRequest,
  UpdateProfileRequest,
} from "@mind-do/shared";
import {
  createPhotoUpload,
  createPhotoViewUrl,
  getPhotoUploadExpiresInSeconds,
  isValidUploadedPhoto,
} from "../../lib/photo-storage.js";

import type { PurchaseHistoryResponse } from "@mind-do/shared";
import {
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
  UnauthorizedError,
} from "../auth/auth.service.js";
import * as repository from "./users.repository.js";

export class UserNotFoundError extends Error {}
export class InvalidProfileImageError extends Error {}

const requesterId = (cookieHeader: string | undefined) =>
  getAuthenticatedUserId(getAccessTokenFromCookieHeader(cookieHeader));

const profilePrefix = (userId: number) => `users/${userId}/profile`;

async function toProfile(
  user: NonNullable<Awaited<ReturnType<typeof repository.getUserById>>>,
) {
  const { id, email, nickname, bio, profileImageKey } = user;
  return {
    id,
    email,
    nickname,
    bio,
    profileImageUrl: profileImageKey
      ? await createPhotoViewUrl(profileImageKey)
      : null,
  };
}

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
    subscriptions: history.subscriptions.map((subscription) => ({
      id: subscription.id,
      plan: subscription.plan,
      startedAt: subscription.startedAt.toISOString(),
      expiresAt: subscription.expiresAt.toISOString(),
      canceledAt: subscription.canceledAt?.toISOString() ?? null,
    })),
  };
};

export const getCurrentUser = async (cookieHeader: string | undefined) => {
  const userId = requesterId(cookieHeader);
  const user = await repository.getUserById(userId);
  if (!user) throw new UnauthorizedError();

  const { id, nickname, ...profile } = await toProfile(user);
  return { userId: id, name: nickname, ...profile };
};

export async function updateProfile(
  cookieHeader: string | undefined,
  input: UpdateProfileRequest,
) {
  const userId = requesterId(cookieHeader);
  const current = await repository.getUserById(userId);
  if (!current) throw new UserNotFoundError();
  const key = input.profileImageKey;
  if (typeof key === "string") {
    const prefix = `${profilePrefix(userId)}/`;
    const fileName = key.startsWith(prefix) ? key.slice(prefix.length) : "";
    const match =
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png)$/.exec(
        fileName,
      );
    if (
      !match ||
      !(await isValidUploadedPhoto(
        key,
        match[1] === "jpg" ? "image/jpeg" : "image/png",
      ))
    ) {
      throw new InvalidProfileImageError();
    }
  }
  const user =
    Object.keys(input).length === 0
      ? current
      : await repository.updateUserProfile(userId, input);
  if (!user) throw new UserNotFoundError();
  return toProfile(user);
}

export async function createProfilePhotoUpload(
  cookieHeader: string | undefined,
  input: ProfilePhotoUploadRequest,
) {
  const userId = requesterId(cookieHeader);
  if (!(await repository.getUserById(userId))) throw new UserNotFoundError();
  const expiresInSeconds = getPhotoUploadExpiresInSeconds();
  const { photoKey, url, fields } = await createPhotoUpload(
    profilePrefix(userId),
    input.contentType,
    expiresInSeconds,
  );
  return { profileImageKey: photoKey, url, fields, expiresInSeconds };
}
