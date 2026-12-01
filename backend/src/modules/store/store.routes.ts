import { Router } from "express";
import {
  getProducts,
  postGooglePlayNotification,
  postAcquireAsset,
  postStickerCheckout,
  postStickerPurchase,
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
 *       '401': { description: 인증 실패 (UNAUTHORIZED) }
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
 * /api/store/stickers/{assetId}/checkout:
 *   post:
 *     summary: Google Play 결제에 필요한 상품과 계정 식별값 조회
 *     tags: [스토어]
 *     security: [{ AccessTokenCookie: [] }]
 *     parameters:
 *       - { in: path, name: assetId, required: true, schema: { type: integer, minimum: 1 } }
 *     responses:
 *       '200':
 *         description: 결제 시작 정보
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/GooglePlayCheckoutResponse' }
 *       '400': { description: 잘못된 ID }
 *       '401': { description: 인증 실패 }
 *       '404': { description: 결제 가능한 스티커 없음 }
 *       '409': { description: 계정에 해당 스티커의 구매 기록이 이미 존재함 }
 *       '502': { description: 결제 설정 없음 }
 * /api/store/stickers/{assetId}/purchase:
 *   post:
 *     summary: Google Play 결제 검증과 스티커 구매 확정
 *     tags: [스토어]
 *     security: [{ AccessTokenCookie: [] }]
 *     parameters:
 *       - { in: path, name: assetId, required: true, schema: { type: integer, minimum: 1 } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/GooglePlayPurchaseRequest' }
 *     responses:
 *       '201':
 *         description: 결제 검증과 확인 완료
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 data: { $ref: '#/components/schemas/GooglePlayPurchaseResponse' }
 *       '400': { description: 잘못된 요청 (INVALID_PURCHASE_REQUEST) }
 *       '401': { description: 인증 실패 (UNAUTHORIZED) }
 *       '404': { description: 결제 가능한 스티커 없음 (STICKER_NOT_FOUND) }
 *       '409': { description: 보유 중이거나 처리된 결제 (ALREADY_OWNED_STICKER) }
 *       '422': { description: 영수증 검증 실패 (STORE_RECEIPT_VERIFICATION_FAILED) }
 *       '502': { description: Google Play 연결 실패 (STORE_SERVER_UNAVAILABLE) }
 */
router.post("/stickers/:assetId/checkout", postStickerCheckout);
router.post("/stickers/:assetId/purchase", postStickerPurchase);

/**
 * @swagger
 * /api/store/google-play/rtdn:
 *   post:
 *     summary: Google Play 전액 환불 알림 수신
 *     tags: [스토어]
 *     security: [{ PubSubPushToken: [] }]
 *     responses:
 *       '200': { description: 알림 처리 완료 (data.received) }
 *       '400': { description: 잘못된 Pub/Sub 알림 }
 *       '401': { description: Pub/Sub 푸시 인증 실패 }
 */
router.post("/google-play/rtdn", postGooglePlayNotification);

export default router;
