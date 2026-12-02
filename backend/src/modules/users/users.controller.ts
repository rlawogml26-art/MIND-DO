import type { Request, Response } from "express";
import {
  currentUserResponseSchema,
  ErrorCode,
  myTicketListResponseSchema,
  profilePhotoUploadRequestSchema,
  profilePhotoUploadResponseSchema,
  updateProfileRequestSchema,
  updateProfileResponseSchema,
  purchaseHistoryResponseSchema,
} from "@mind-do/shared";
import {
  AccessTokenExpiredError,
  UnauthorizedError,
} from "../auth/auth.service.js";
import * as service from "./users.service.js";
import { getMyTickets } from "../shared-tickets/shared-tickets.service.js";

export const getMyTicketList = async (req: Request, res: Response) => {
  try {
    const result = await getMyTickets(req.headers.cookie);
    return res
      .status(200)
      .json({ data: myTicketListResponseSchema.parse(result) });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
};

export const getMyPurchaseHistory = async (req: Request, res: Response) => {
  try {
    const result = await service.getPurchaseHistory(req.headers.cookie);
    return res
      .status(200)
      .json({ data: purchaseHistoryResponseSchema.parse(result) });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
};

export const getMe = async (req: Request, res: Response) => {
  try {
    const user = await service.getCurrentUser(req.headers.cookie);
    return res
      .status(200)
      .json({ data: currentUserResponseSchema.parse(user) });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
};

const invalidProfileInput = (res: Response) =>
  res.status(400).json({
    error: {
      code: ErrorCode.INVALID_PROFILE_INPUT,
      message: "프로필 입력값이 올바르지 않습니다.",
    },
  });

export async function patchMeProfile(req: Request, res: Response) {
  const body = updateProfileRequestSchema.safeParse(req.body);
  if (!body.success) return invalidProfileInput(res);
  try {
    const profile = await service.updateProfile(req.headers.cookie, body.data);
    return res
      .status(200)
      .json({ data: updateProfileResponseSchema.parse(profile) });
  } catch (error: unknown) {
    return respondToProfileError(error, res);
  }
}

export async function postMeProfilePhotoUpload(req: Request, res: Response) {
  const body = profilePhotoUploadRequestSchema.safeParse(req.body);
  if (!body.success) return invalidProfileInput(res);
  try {
    const upload = await service.createProfilePhotoUpload(
      req.headers.cookie,
      body.data,
    );
    return res
      .status(200)
      .json({ data: profilePhotoUploadResponseSchema.parse(upload) });
  } catch (error: unknown) {
    return respondToProfileError(error, res);
  }
}

function respondToProfileError(error: unknown, res: Response) {
  if (error instanceof service.UserNotFoundError) {
    return res.status(404).json({
      error: {
        code: ErrorCode.USER_NOT_FOUND,
        message: "사용자를 찾을 수 없습니다.",
      },
    });
  }
  if (error instanceof service.InvalidProfileImageError) {
    return res.status(400).json({
      error: {
        code: ErrorCode.INVALID_PROFILE_IMAGE,
        message: "유효하지 않은 프로필 사진입니다.",
      },
    });
  }
  return respondToAuthError(error, res);
}

function respondToAuthError(error: unknown, res: Response) {
  if (error instanceof AccessTokenExpiredError) {
    return res.status(401).json({
      error: {
        code: ErrorCode.ACCESS_TOKEN_EXPIRED,
        message: "로그인 정보가 만료되었습니다.",
      },
    });
  }
  if (error instanceof UnauthorizedError) {
    return res.status(401).json({
      error: {
        code: ErrorCode.UNAUTHORIZED,
        message: "로그인이 필요합니다.",
      },
    });
  }
  throw error;
}
