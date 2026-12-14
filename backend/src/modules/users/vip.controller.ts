import type { Request, Response } from "express";
import {
  createVipSubscriptionRequestSchema,
  ErrorCode,
  vipSubscriptionResponseSchema,
  vipStatusResponseSchema,
} from "@mind-do/shared";
import {
  AccessTokenExpiredError,
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
  UnauthorizedError,
} from "../auth/auth.service.js";
import { cancelVip, getVipStatus, subscribeToVip } from "./vip.service.js";

const errors = {
  [ErrorCode.ACCESS_TOKEN_EXPIRED]: [401, "로그인 정보가 만료되었습니다."],
  [ErrorCode.UNAUTHORIZED]: [401, "인증이 필요합니다."],
  [ErrorCode.INVALID_SUBSCRIPTION_PLAN]: [
    400,
    "유효하지 않은 구독 요금제입니다.",
  ],
  [ErrorCode.VIP_TEST_GRANT_NOT_ALLOWED]: [
    403,
    "VIP 테스트 이용권을 신청할 수 없습니다.",
  ],
  [ErrorCode.ALREADY_SUBSCRIBED]: [409, "이미 VIP 구독을 이용 중입니다."],
  [ErrorCode.ACTIVE_SUBSCRIPTION_NOT_FOUND]: [
    404,
    "해지 가능한 활성 VIP 구독이 없습니다.",
  ],
  [ErrorCode.SUBSCRIPTION_ALREADY_CANCELED]: [409, "이미 해지된 구독입니다."],
} as const;

function sendError(res: Response, code: keyof typeof errors) {
  const [status, message] = errors[code];
  return res.status(status).json({ error: { code, message } });
}

const requesterId = (req: Request) =>
  getAuthenticatedUserId(getAccessTokenFromCookieHeader(req.headers.cookie));

function handleAuthError(res: Response, error: unknown) {
  if (error instanceof AccessTokenExpiredError) {
    return sendError(res, ErrorCode.ACCESS_TOKEN_EXPIRED);
  }
  if (error instanceof UnauthorizedError) {
    return sendError(res, ErrorCode.UNAUTHORIZED);
  }
  throw error;
}

export async function getVip(req: Request, res: Response) {
  try {
    const status = await getVipStatus(requesterId(req));
    return res.json({ data: vipStatusResponseSchema.parse(status) });
  } catch (error: unknown) {
    return handleAuthError(res, error);
  }
}

export async function postVip(req: Request, res: Response) {
  try {
    const userId = requesterId(req);
    const parsed = createVipSubscriptionRequestSchema.safeParse(req.body);
    if (!parsed.success)
      return sendError(res, ErrorCode.INVALID_SUBSCRIPTION_PLAN);
    const result = await subscribeToVip(userId, parsed.data.plan);
    if (typeof result === "string") return sendError(res, result);
    return res
      .status(201)
      .json({ data: vipSubscriptionResponseSchema.parse(result) });
  } catch (error: unknown) {
    return handleAuthError(res, error);
  }
}

export async function deleteVip(req: Request, res: Response) {
  try {
    const result = await cancelVip(requesterId(req));
    if (typeof result === "string") return sendError(res, result);
    return res
      .status(200)
      .json({ data: vipSubscriptionResponseSchema.parse(result) });
  } catch (error: unknown) {
    return handleAuthError(res, error);
  }
}
