import type { Request, Response } from "express";
import {
  acquireAssetParamsSchema,
  acquireAssetResponseSchema,
  ErrorCode,
  stickerPermissionRequestSchema,
  stickerPermissionResponseSchema,
  storeProductsQuerySchema,
  storeProductsResponseSchema,
} from "@mind-do/shared";
import {
  AccessTokenExpiredError,
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
  UnauthorizedError,
} from "../auth/auth.service.js";
import * as service from "./store.service.js";

const sendError = (
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
) => res.status(status).json({ error: { code, message } });
const requester = (req: Request) =>
  getAuthenticatedUserId(getAccessTokenFromCookieHeader(req.headers.cookie));

export async function postStickerPermissionCheck(req: Request, res: Response) {
  try {
    const userId = requester(req);
    const parsed = stickerPermissionRequestSchema.safeParse(req.body);
    if (!parsed.success)
      return sendError(
        res,
        400,
        ErrorCode.INVALID_STICKER_ID,
        "유효하지 않은 스티커가 포함되어 있습니다.",
      );
    const result = await service.checkStickerPermissions(
      userId,
      parsed.data.stickerIds,
    );
    return res
      .status(200)
      .json({ data: stickerPermissionResponseSchema.parse(result) });
  } catch (error: unknown) {
    if (error instanceof service.StickerPermissionError) {
      return sendError(
        res,
        400,
        error.code,
        "유효하지 않은 스티커가 포함되어 있습니다.",
      );
    }
    return respondToAuthError(error, res);
  }
}

const acquisitionErrors = {
  [ErrorCode.ASSET_NOT_FOUND]: {
    status: 404,
    message: "해당 스토어 에셋을 찾을 수 없습니다.",
  },
  [ErrorCode.PAYMENT_REQUIRED]: {
    status: 403,
    message: "결제가 필요한 에셋입니다.",
  },
  [ErrorCode.ALREADY_OWNED_ASSET]: {
    status: 409,
    message: "이미 보유 중인 에셋입니다.",
  },
  [ErrorCode.ASSET_ALREADY_REFUNDED]: {
    status: 409,
    message: "환불된 에셋은 다시 받을 수 없습니다.",
  },
};

function respondToAuthError(error: unknown, res: Response) {
  if (error instanceof AccessTokenExpiredError) {
    return sendError(
      res,
      401,
      ErrorCode.ACCESS_TOKEN_EXPIRED,
      "로그인 정보가 만료되었습니다.",
    );
  }
  if (error instanceof UnauthorizedError) {
    return sendError(res, 401, ErrorCode.UNAUTHORIZED, "인증이 필요합니다.");
  }
  throw error;
}

export async function getProducts(req: Request, res: Response) {
  try {
    const userId = requester(req);
    if (!storeProductsQuerySchema.safeParse(req.query).success) {
      return sendError(
        res,
        400,
        ErrorCode.INVALID_INPUT,
        "입력값을 확인해주세요.",
      );
    }
    return res.status(200).json({
      data: storeProductsResponseSchema.parse(
        await service.getProducts(userId),
      ),
    });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
}

export async function postAcquireAsset(req: Request, res: Response) {
  try {
    const userId = requester(req);
    const params = acquireAssetParamsSchema.safeParse(req.params);
    if (!params.success)
      return sendError(
        res,
        400,
        ErrorCode.INVALID_ASSET_ID,
        "유효하지 않은 에셋 ID입니다.",
      );
    const result = await service.acquireAsset(userId, params.data.assetId);
    if (typeof result === "string") {
      const { status, message } = acquisitionErrors[result];
      return sendError(res, status, result, message);
    }
    return res
      .status(201)
      .json({ data: acquireAssetResponseSchema.parse(result) });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
}
