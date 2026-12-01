import { Router } from "express";
import { getMe, getMyPurchaseHistory, getMyTicketList } from "./users.controller.js";
import { deleteVip, postVip } from "./vip.controller.js";

const router = Router();

/**
 * @swagger
 * tags:
 *   name: 사용자
 *   description: 로그인한 사용자 정보
 */

/**
 * @swagger
 * /api/users/me:
 *   get:
 *     summary: 내 정보 조회
 *     tags: [사용자]
 *     security:
 *       - AccessTokenCookie: []
 *     responses:
 *       200:
 *         description: 현재 로그인한 사용자
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/CurrentUserResponse'
 *       401:
 *         description: 로그인이 필요하거나 액세스 토큰이 만료됨
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: 서버 오류
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get("/me", getMe);

/**
 * @swagger
 * /api/users/me/tickets:
 *   get:
 *     summary: 내 개인 티켓 목록 조회
 *     tags: [사용자]
 *     security:
 *       - AccessTokenCookie: []
 *     responses:
 *       200:
 *         description: 로그인한 사용자의 삭제되지 않은 발권 완료 티켓 목록
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/MyTicketListResponse'
 *       401:
 *         description: 로그인이 필요하거나 액세스 토큰이 만료됨
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get("/me/tickets", getMyTicketList);

/**
 * @swagger
 * /api/users/me/vip:
 *   post:
 *     summary: 테스트용 VIP 구독 신청
 *     tags: [사용자]
 *     security: [{ AccessTokenCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             $ref: '#/components/schemas/CreateVipSubscriptionRequest'
 *     responses:
 *       '201':
 *         description: VIP 구독 생성
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/VipSubscriptionResponse' }
 *       '400': { description: 잘못된 플랜 (INVALID_SUBSCRIPTION_PLAN) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '403': { description: 테스트 구독 신청 불가 (VIP_TEST_GRANT_NOT_ALLOWED) }
 *       '409': { description: 만료되지 않은 구독 존재 (ALREADY_SUBSCRIBED) }
 *   delete:
 *     summary: VIP 구독 해지
 *     description: 해지 시각을 기록하고 기존 만료 시각까지 VIP 혜택을 유지합니다. 만료 전 재신청은 ALREADY_SUBSCRIBED로 거절합니다.
 *     tags: [사용자]
 *     security: [{ AccessTokenCookie: [] }]
 *     responses:
 *       '200':
 *         description: VIP 구독 해지
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/VipSubscriptionResponse' }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '404': { description: 만료되지 않은 구독 없음 (ACTIVE_SUBSCRIPTION_NOT_FOUND) }
 *       '409': { description: 이미 해지함 (SUBSCRIPTION_ALREADY_CANCELED) }
 */
router.post("/me/vip", postVip);
router.delete("/me/vip", deleteVip);

/**
 * @swagger
 * /api/users/me/purchases:
 *   get:
 *     summary: 내 구매 및 구독 이력 조회
 *     description: 유료 스티커 구매와 환불을 최신순으로 반환합니다. 현재 VIP 이용 기간 중에는 구독 이력이 비어 있고, 이용 기간이 끝나면 과거 구독 기간과 해지일을 반환합니다.
 *     tags: [사용자]
 *     security:
 *       - AccessTokenCookie: []
 *     responses:
 *       200:
 *         description: 로그인한 계정의 구매 및 구독 이력
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data:
 *                   $ref: '#/components/schemas/PurchaseHistoryResponse'
 *       401:
 *         description: 로그인이 필요하거나 액세스 토큰이 만료됨
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 *       500:
 *         description: 서버 오류
 *         content:
 *           application/json:
 *             schema:
 *               $ref: '#/components/schemas/ErrorResponse'
 */
router.get("/me/purchases", getMyPurchaseHistory);

export default router;
