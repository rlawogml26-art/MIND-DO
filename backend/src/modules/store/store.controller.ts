import type { Request, Response } from "express";
import {
  acquireAssetParamsSchema,
  acquireAssetResponseSchema,
  ErrorCode,
  googlePlayCheckoutResponseSchema,
  googlePlayPurchaseRequestSchema,
  googlePlayPurchaseResponseSchema,
  googlePlayRtdnResponseSchema,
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
import {
  PlayUnavailableError,
  PlayVerificationError,
} from "./google-play.client.js";
import {
  purchaseSticker,
  startStickerCheckout,
} from "./google-play.service.js";
import {
  authenticatePlayNotification,
  processPlayNotification,
} from "./google-play-rtdn.service.js";

const sendError = (
  res: Response,
  status: number,
  code: ErrorCode,
  message: string,
) => res.status(status).json({ error: { code, message } });
const requester = (req: Request) =>
  getAuthenticatedUserId(getAccessTokenFromCookieHeader(req.headers.cookie));

export async function postGooglePlayNotification(req: Request, res: Response) {
  if (!(await authenticatePlayNotification(req.headers.authorization))) {
    return sendError(res, 401, ErrorCode.UNAUTHORIZED, "인증이 필요합니다.");
  }
  if (!(await processPlayNotification(req.body))) {
    return sendError(
      res,
      400,
      ErrorCode.INVALID_INPUT,
      "알림 형식이 올바르지 않습니다.",
    );
  }
  return res
    .status(200)
    .json({ data: googlePlayRtdnResponseSchema.parse({ received: true }) });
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
  if (
    error instanceof AccessTokenExpiredError ||
    error instanceof UnauthorizedError
  ) {
    return sendError(res, 401, ErrorCode.UNAUTHORIZED, "인증이 필요합니다.");
  }
  throw error;
}

const purchaseErrors = {
  [ErrorCode.INVALID_PURCHASE_REQUEST]: [
    400,
    "결제 검증에 필요한 요청 값이 올바르지 않습니다.",
  ],
  [ErrorCode.STICKER_NOT_FOUND]: [404, "해당 스티커 상품을 찾을 수 없습니다."],
  [ErrorCode.ALREADY_OWNED_STICKER]: [409, "이미 있는 스티커입니다."],
  [ErrorCode.STORE_RECEIPT_VERIFICATION_FAILED]: [
    422,
    "스토어 결제 검증에 실패하여 권한을 부여할 수 없습니다.",
  ],
  [ErrorCode.STORE_SERVER_UNAVAILABLE]: [
    502,
    "스토어 서버 응답을 확인할 수 없습니다. 잠시 후 다시 시도해 주세요.",
  ],
} as const;

function sendPurchaseError(res: Response, code: keyof typeof purchaseErrors) {
  const [status, message] = purchaseErrors[code];
  return sendError(res, status, code, message);
}

export async function postStickerCheckout(req: Request, res: Response) {
  try {
    const userId = requester(req);
    const params = acquireAssetParamsSchema.safeParse(req.params);
    if (!params.success)
      return sendPurchaseError(res, ErrorCode.INVALID_PURCHASE_REQUEST);
    const result = await startStickerCheckout(userId, params.data.assetId);
    if (typeof result === "string") return sendPurchaseError(res, result);
    return res
      .status(200)
      .json({ data: googlePlayCheckoutResponseSchema.parse(result) });
  } catch (error: unknown) {
    if (error instanceof PlayUnavailableError)
      return sendPurchaseError(res, ErrorCode.STORE_SERVER_UNAVAILABLE);
    return respondToAuthError(error, res);
  }
}

export async function postStickerPurchase(req: Request, res: Response) {
  try {
    const userId = requester(req);
    const params = acquireAssetParamsSchema.safeParse(req.params);
    const body = googlePlayPurchaseRequestSchema.safeParse(req.body);
    if (!params.success || !body.success)
      return sendPurchaseError(res, ErrorCode.INVALID_PURCHASE_REQUEST);
    const result = await purchaseSticker(
      userId,
      params.data.assetId,
      body.data,
    );
    if (typeof result === "string") return sendPurchaseError(res, result);
    return res
      .status(201)
      .json({ data: googlePlayPurchaseResponseSchema.parse(result) });
  } catch (error: unknown) {
    if (error instanceof PlayUnavailableError)
      return sendPurchaseError(res, ErrorCode.STORE_SERVER_UNAVAILABLE);
    if (error instanceof PlayVerificationError)
      return sendPurchaseError(
        res,
        ErrorCode.STORE_RECEIPT_VERIFICATION_FAILED,
      );
    return respondToAuthError(error, res);
  }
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
