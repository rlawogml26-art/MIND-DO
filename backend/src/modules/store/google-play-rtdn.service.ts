import { createHash } from "node:crypto";
import { OAuth2Client } from "google-auth-library";
import { z } from "zod";
import { recordPlayRefund } from "./google-play.repository.js";

const google = new OAuth2Client();
const pushSchema = z.object({ message: z.object({ data: z.base64() }) });
const notificationSchema = z.object({
  packageName: z.string(),
  eventTimeMillis: z
    .string()
    .regex(/^\d+$/)
    .transform(Number)
    .pipe(z.number().int().positive().max(253_402_300_799_999)),
  voidedPurchaseNotification: z
    .object({
      orderId: z.string().min(1).max(255),
      purchaseToken: z.string().min(1).max(4096),
      productType: z.number().int(),
      refundType: z.number().int(),
    })
    .optional(),
});

export async function authenticatePlayNotification(
  authorization: string | undefined,
) {
  const audience = process.env.GOOGLE_PLAY_RTDN_AUDIENCE;
  const email = process.env.GOOGLE_PLAY_RTDN_SERVICE_ACCOUNT_EMAIL;
  const token = authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!audience || !email || !token) return false;
  try {
    const ticket = await google.verifyIdToken({ idToken: token, audience });
    const payload = ticket.getPayload();
    return payload?.email_verified === true && payload.email === email;
  } catch {
    return false;
  }
}

export async function processPlayNotification(body: unknown) {
  const push = pushSchema.safeParse(body);
  if (!push.success) return false;
  let decoded: unknown;
  try {
    decoded = JSON.parse(
      Buffer.from(push.data.message.data, "base64").toString("utf8"),
    );
  } catch {
    return false;
  }
  const event = notificationSchema.safeParse(decoded);
  if (
    !event.success ||
    event.data.packageName !== process.env.GOOGLE_PLAY_PACKAGE_NAME
  )
    return false;

  const refund = event.data.voidedPurchaseNotification;
  // 판매 대상은 수량 1인 일회성 상품이므로 전액 환불 알림만 처리한다.
  if (refund?.productType === 2 && refund.refundType === 1) {
    const tokenHash = createHash("sha256")
      .update(refund.purchaseToken)
      .digest("hex");
    await recordPlayRefund(
      refund.orderId,
      tokenHash,
      new Date(event.data.eventTimeMillis),
    );
  }
  return true;
}
