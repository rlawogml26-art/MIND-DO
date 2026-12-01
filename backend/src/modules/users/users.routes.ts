import { Router } from "express";
import {
  getMe,
  getMyTicketList,
  patchMeProfile,
  postMeProfilePhotoUpload,
} from "./users.controller.js";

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
 *       '400': { description: 입력 오류 (INVALID_PROFILE_INPUT) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 *       '404': { description: 사용자 없음 (USER_NOT_FOUND) }
 *       '422': { description: 프로필 이미지 검증 실패 (INVALID_PROFILE_IMAGE) }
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

export default router;
