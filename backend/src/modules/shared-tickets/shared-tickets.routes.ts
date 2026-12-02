import { Router } from "express";
import {
  deleteSharedTicketInvitee,
  getSharedTicket,
  postIssuedTicket,
  postSharedTicketPhotoUploadUrls,
  putSharedTicketInvitees,
} from "./shared-tickets.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: 공동 티켓
 *   description: 공동 티켓과 사진 업로드
 */

/**
 * @swagger
 * /api/shared-tickets/{sharedTicketId}/photos/upload-urls:
 *   post:
 *     summary: 공동 티켓 사진 업로드 URL 발급
 *     description: 초대자에게 사진별 S3 Presigned POST 업로드 URL과 필드를 발급합니다.
 *     tags: [공동 티켓]
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: sharedTicketId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/SharedTicketPhotoUploadRequest'
 *     responses:
 *       200:
 *         description: 업로드 URL 발급 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/SharedTicketPhotoUploadUrlsResponse'
 *       400:
 *         description: 입력값 검증 실패 (INVALID_INPUT)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED 또는 ACCESS_TOKEN_EXPIRED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: 발권 또는 스티커 권한 없음 (NOT_INVITED, FORBIDDEN_VIP_STICKER, FORBIDDEN_STICKER_ACCESS)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: 공동 티켓이 없거나 내 그룹의 티켓이 아님 (SHARED_TICKET_NOT_FOUND)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: 개인 티켓을 이미 저장함 (TICKET_ALREADY_COMPLETED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: 서버 오류 또는 S3 설정 누락
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post(
  "/:sharedTicketId/photos/upload-urls",
  postSharedTicketPhotoUploadUrls,
);

/**
 * @swagger
 * /api/shared-tickets/{sharedTicketId}:
 *   get:
 *     summary: 공동 티켓 상세 조회 (일괄 보기)
 *     description: 공동 티켓과 초대자 슬롯 전부를 돌려줍니다. 그 그룹의 현재 멤버면 초대자가 아니어도 볼 수 있습니다. 완성된 개인 티켓만 사진(Presigned URL)·메모·디자인을 담습니다.
 *     tags: [공동 티켓]
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: sharedTicketId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: 조회 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/SharedTicketDetailResponse'
 *       400:
 *         description: 입력값 검증 실패 (INVALID_INPUT)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED 또는 ACCESS_TOKEN_EXPIRED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: 공동 티켓이 없거나 내 그룹의 티켓이 아님 (SHARED_TICKET_NOT_FOUND)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get("/:sharedTicketId", getSharedTicket);

/**
 * @swagger
 * /api/shared-tickets/{sharedTicketId}/tickets:
 *   post:
 *     summary: 개인 티켓 저장 (발권)
 *     description: 공동 티켓의 내 슬롯에 개인 티켓을 저장합니다. 사진 키는 사진 업로드 URL 발급 API로 받은 내 슬롯의 키만 쓸 수 있고, 첫 번째 사진이 대표 사진입니다. 날짜·이름은 공동 티켓 값을 씁니다. 꾸미기 결과는 `design`에 함께 담습니다. `design.stickers`는 스티커 배치(최대 10개, 위치 x·y는 티켓 기준 0~1, 크기 scale, 회전 rotation도)이고 사용할 권한이 있는 스티커만 저장됩니다. `design.memoStyle`은 꾸미기 화면에서 고친 뒷면 메모 서식(글꼴·크기·색·투명도·굵게·기울임·밑줄·취소선·외곽선·그림자·배경·정렬·자간·줄 간격)이며, 크기·자간·외곽선 두께는 편집기 단위(기준 크기 14)입니다. 비워 둔 칸은 디자인 값을 씁니다.
 *     tags: [공동 티켓]
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: sharedTicketId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/IssueTicketRequest'
 *     responses:
 *       201:
 *         description: 저장 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/IssuedTicketResponse'
 *       400:
 *         description: 입력값 검증 실패 (INVALID_INPUT), 사진 검증 실패 (INVALID_PHOTO_KEY), 디자인 검증 실패 (INVALID_DESIGN), 스티커 ID 오류 (INVALID_STICKER_ID)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED 또는 ACCESS_TOKEN_EXPIRED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: 공동 티켓 초대자가 아님 (NOT_INVITED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: 공동 티켓이 없거나 내 그룹의 티켓이 아님 (SHARED_TICKET_NOT_FOUND)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       409:
 *         description: 이미 개인 티켓을 저장함 (TICKET_ALREADY_COMPLETED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.post("/:sharedTicketId/tickets", postIssuedTicket);

/**
 * @swagger
 * /api/shared-tickets/{sharedTicketId}/invitees/{userId}:
 *   delete:
 *     summary: 초대자 제외
 *     description: 공동 티켓 생성자나 그룹장이 초대자를 제외합니다. 그 사람의 슬롯은 없어지고, 이미 저장한 개인 티켓은 이 공동 티켓과의 연결만 끊겨 본인 보관함에 남습니다. 응답은 바뀐 공동 티켓 상세입니다.
 *     tags: [공동 티켓]
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: sharedTicketId
 *         required: true
 *         schema:
 *           type: integer
 *           minimum: 1
 *       - in: path
 *         name: userId
 *         required: true
 *         description: 제외할 초대자의 회원 번호
 *         schema:
 *           type: integer
 *           minimum: 1
 *     responses:
 *       200:
 *         description: 제외 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/SharedTicketDetailResponse'
 *       400:
 *         description: 경로 값 검증 실패 또는 현재 그룹 멤버인 공동 티켓 생성자를 제외하려고 함 (INVALID_INPUT)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED 또는 ACCESS_TOKEN_EXPIRED)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       403:
 *         description: 공동 티켓 생성자·그룹장이 아님 (NOT_SHARED_TICKET_EDITOR)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       404:
 *         description: 공동 티켓이 없거나 내 그룹 것이 아님 (SHARED_TICKET_NOT_FOUND), 그 사람이 초대자가 아님 (INVITEE_NOT_FOUND)
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.delete("/:sharedTicketId/invitees/:userId", deleteSharedTicketInvitee);

/**
 * @swagger
 * /api/shared-tickets/{sharedTicketId}/invitees:
 *   put:
 *     summary: 공동 티켓 초대자 목록 교체
 *     tags: [공동 티켓]
 *     description: 생성자가 현재 멤버이면 목록에 포함해야 합니다. 생성자가 그룹을 나갔으면 그룹장만 수정할 수 있습니다. 제외된 초대자의 개인 티켓은 연결만 끊고 원본은 보관함에 남깁니다.
 *     security:
 *       - AccessTokenCookie: []
 *     parameters:
 *       - in: path
 *         name: sharedTicketId
 *         required: true
 *         schema: { type: integer, minimum: 1 }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/ReplaceSharedTicketInviteesRequest'
 *     responses:
 *       200:
 *         description: 변경된 공동 티켓 상세
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/SharedTicketDetailResponse'
 *       400:
 *         description: 입력 검증 실패 또는 현재 멤버가 아닌 초대자 포함 (INVALID_INPUT, INVALID_INVITEE)
 *       401:
 *         description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED)
 *       403:
 *         description: 초대자 수정 권한 없음 (NOT_SHARED_TICKET_EDITOR)
 *       404:
 *         description: 공동 티켓이 없거나 열람 권한 없음 (SHARED_TICKET_NOT_FOUND)
 *       500:
 *         description: 서버 오류 (INTERNAL_SERVER_ERROR)
 */
router.put("/:sharedTicketId/invitees", putSharedTicketInvitees);

export default router;
