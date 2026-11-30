import { Router } from "express";
import {
  deletePersonalTicketById,
  getPersonalTicketById,
} from "./shared-tickets.controller.js";

const router = Router();

/**
 * @swagger
 * /api/tickets/{ticketId}:
 *   get:
 *     summary: 개인 보관함 티켓 상세 조회
 *     tags: [개인 티켓]
 *     security: [{ AccessTokenCookie: [] }]
 *     parameters:
 *       - { in: path, name: ticketId, required: true, schema: { type: integer, minimum: 1 } }
 *     responses:
 *       '200':
 *         description: 개인 티켓 상세 및 현재 구독 상태
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/PersonalTicketDetailResponse' }
 *       '400': { description: 티켓 ID 오류 (INVALID_TICKET_ID) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '404': { description: 티켓이 없거나 열람 권한 없음 (TICKET_NOT_FOUND) }
 *   delete:
 *     summary: 개인 티켓 원본 삭제
 *     tags: [티켓 아카이빙]
 *     description: 소유자의 개인 티켓을 소프트 삭제하고 공동 티켓 연결을 끊습니다. 공동 티켓과 초대 슬롯은 유지됩니다.
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: ticketId
 *         required: true
 *         schema:
 *           type: integer
 *         description: 티켓 ID
 *     responses:
 *       200:
 *         description: 삭제 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/DeleteTicketResponse'
 *       400:
 *         description: 티켓 ID 검증 실패 (INVALID_INPUT)
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED 또는 ACCESS_TOKEN_EXPIRED)
 *       403:
 *         description: 티켓을 볼 수 있으나 소유자가 아님 (NOT_TICKET_OWNER)
 *       404:
 *         description: 티켓이 없거나, 삭제됐거나, 열람 권한이 없음 (TICKET_NOT_FOUND)
 *       500:
 *         description: 서버 오류 (INTERNAL_SERVER_ERROR)
 */
router.get("/:ticketId", getPersonalTicketById);
router.delete("/:ticketId", deletePersonalTicketById);

export default router;
