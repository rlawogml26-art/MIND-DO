import { Router } from "express";
import {
  getProducts,
  postAcquireAsset,
  postStickerPermissionCheck,
} from "./store.controller.js";

const router = Router();

/**
 * @swagger
 * /api/store/products:
 *   get:
 *     summary: 스토어 스티커 상품 목록 조회
 *     tags: [스토어]
 *     security: [{ AccessTokenCookie: [] }]
 *     parameters:
 *       - { in: query, name: type, schema: { type: string, enum: [STICKER] } }
 *     responses:
 *       '200':
 *         description: 상품 목록과 보유 상태
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/StoreProductsResponse' }
 *       '400': { description: 잘못된 상품 종류 (INVALID_INPUT) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED, ACCESS_TOKEN_EXPIRED) }
 * /api/store/assets/{assetId}/acquire:
 *   post:
 *     summary: 무료 스티커 또는 VIP 혜택 획득
 *     tags: [스토어]
 *     security: [{ AccessTokenCookie: [] }]
 *     parameters:
 *       - { in: path, name: assetId, required: true, schema: { type: integer, minimum: 1 } }
 *     responses:
 *       '201':
 *         description: 획득 성공
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/AcquireAssetResponse' }
 *       '400': { description: 잘못된 상품 ID (INVALID_ASSET_ID) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED) }
 *       '403': { description: 결제가 필요한 상품 (PAYMENT_REQUIRED) }
 *       '404': { description: 스티커 상품을 찾을 수 없음 (ASSET_NOT_FOUND) }
 *       '409': { description: 보유 중이거나 환불된 상품 (ALREADY_OWNED_ASSET 또는 ASSET_ALREADY_REFUNDED) }
 */
router.get("/products", getProducts);
router.post("/assets/:assetId/acquire", postAcquireAsset);

/**
 * @swagger
 * /api/store/stickers/permission-check:
 *   post:
 *     summary: 스티커 이용 권한 사전 검사
 *     tags: [스토어]
 *     security: [{ AccessTokenCookie: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/StickerPermissionRequest' }
 *     responses:
 *       '200':
 *         description: 스티커별 이용 권한
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/StickerPermissionResponse' }
 *       '400': { description: 잘못된 스티커 ID 또는 목록 (INVALID_STICKER_ID) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED) }
 */
router.post("/stickers/permission-check", postStickerPermissionCheck);

export default router;
