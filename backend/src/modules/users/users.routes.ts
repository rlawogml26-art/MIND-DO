import { Router } from "express";
import {
  getMe,
  getMyPurchaseHistory,
  getMyTicketList,
  patchMeProfile,
  postMeProfilePhotoUpload,
} from "./users.controller.js";
import { deleteVip, getVip, postVip } from "./vip.controller.js";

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
 * /api/users/me/profile:
 *   patch:
 *     summary: 내 프로필 수정
 *     tags: [사용자]
 *     security: [{ AccessTokenCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/UpdateProfileRequest' }
 *     responses:
 *       '200':
 *         description: 수정된 프로필
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/UpdateProfileResponse' }
 *       '400': { description: 입력 오류 (INVALID_PROFILE_INPUT, INVALID_PROFILE_IMAGE) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '404': { description: 사용자 없음 (USER_NOT_FOUND) }
 * /api/users/me/profile/photo-upload:
 *   post:
 *     summary: 내 프로필 사진의 S3 직접 업로드 정보 발급
 *     tags: [사용자]
 *     security: [{ AccessTokenCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ProfilePhotoUploadRequest' }
 *     responses:
 *       '200':
 *         description: S3 Presigned POST 정보
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/ProfilePhotoUploadResponse' }
 *       '400': { description: 사진 형식·크기 오류 (INVALID_PROFILE_INPUT) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '404': { description: 사용자 없음 (USER_NOT_FOUND) }
 */
router.patch("/me/profile", patchMeProfile);
router.post("/me/profile/photo-upload", postMeProfilePhotoUpload);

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
 *   get:
 *     summary: 내 VIP 이용권 상태 및 테스트 신청 가능 여부 조회
 *     tags: [사용자]
 *     security: [{ AccessTokenCookie: [] }]
 *     responses:
 *       '200':
 *         description: 현재 이용권과 테스트 신청 가능 여부
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/VipStatusResponse' }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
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
router.get("/me/vip", getVip);
router.post("/me/vip", postVip);
router.delete("/me/vip", deleteVip);

/**
 * @swagger
 * /api/users/me/purchases:
 *   get:
 *     summary: 내 구매 및 구독 이력 조회
 *     description: 유료 스티커 구매와 환불, 이미 시작된 VIP 구독의 현재 및 과거 이력을 반환합니다.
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
