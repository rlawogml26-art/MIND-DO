import type { Request, Response } from "express";
import {
  currentUserResponseSchema,
  ErrorCode,
  deleteMyTicketResponseSchema,
  myTicketIdParamsSchema,
  myTicketListResponseSchema,
} from "@mind-do/shared";
import {
  AccessTokenExpiredError,
  UnauthorizedError,
} from "../auth/auth.service.js";
import * as service from "./users.service.js";
import {
  deleteMyTicket,
  getMyTickets,
} from "../shared-tickets/shared-tickets.service.js";

export const removeMyTicket = async (req: Request, res: Response) => {
  const params = myTicketIdParamsSchema.safeParse(req.params);
  if (!params.success) {
    return res.status(400).json({
      error: {
        code: ErrorCode.INVALID_INPUT,
        message: "올바른 티켓 ID가 필요합니다.",
      },
    });
  }
  const { ticketId } = params.data;
  try {
    const deleted = await deleteMyTicket(req.headers.cookie, ticketId);
    if (!deleted) {
      return res.status(404).json({
        error: {
          code: ErrorCode.TICKET_NOT_FOUND,
          message: "티켓을 찾을 수 없습니다.",
        },
      });
    }
    return res.json({ data: deleteMyTicketResponseSchema.parse({ ticketId }) });
  } catch (error: unknown) {
    return respondToAuthError(error, res);
  }
};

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
