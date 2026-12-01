import { JWT } from "google-auth-library";
import { z } from "zod";

export class PlayUnavailableError extends Error {}
export class PlayVerificationError extends Error {}

const credentialsSchema = z.object({
  client_email: z.email(),
  private_key: z.string().min(1),
});
const purchaseSchema = z.object({
  purchaseState: z.literal(0),
  orderId: z.string(),
  obfuscatedExternalAccountId: z.string(),
  acknowledgementState: z.union([z.literal(0), z.literal(1)]),
  consumptionState: z.literal(0),
  productId: z.string().optional(),
  quantity: z.literal(1).optional(),
  refundableQuantity: z.literal(1).optional(),
});

let client: JWT | undefined;

function getClient() {
  if (client) return client;
  const credentials = credentialsSchema.parse(
    JSON.parse(process.env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON ?? ""),
  );
  client = new JWT({
    email: credentials.client_email,
    key: credentials.private_key,
    scopes: ["https://www.googleapis.com/auth/androidpublisher"],
  });
  return client;
}

export function assertPlayConfigured() {
  try {
    if (!process.env.GOOGLE_PLAY_PACKAGE_NAME) throw new PlayUnavailableError();
    getClient();
  } catch {
    throw new PlayUnavailableError();
  }
}

async function playRequest(
  productId: string,
  token: string,
  acknowledge = false,
) {
  const packageName = process.env.GOOGLE_PLAY_PACKAGE_NAME;
  if (!packageName) throw new PlayUnavailableError();
  const productPath = [
    packageName,
    "purchases",
    "products",
    productId,
    "tokens",
    token,
  ]
    .map(encodeURIComponent)
    .join("/");
  let response: { status: number; data: unknown };
  try {
    response = await getClient().request({
      url: `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${productPath}${acknowledge ? ":acknowledge" : ""}`,
      method: acknowledge ? "POST" : "GET",
      timeout: 10_000,
      retry: false,
      validateStatus: () => true,
      ...(acknowledge ? { data: {} } : {}),
    });
  } catch {
    throw new PlayUnavailableError();
  }
  if (response.status >= 200 && response.status < 300) return response.data;
  if (!acknowledge && [400, 404, 410].includes(response.status))
    throw new PlayVerificationError();
  throw new PlayUnavailableError();
}

export async function getVerifiedPlayPurchase(
  productId: string,
  token: string,
) {
  const parsed = purchaseSchema.safeParse(await playRequest(productId, token));
  if (
    !parsed.success ||
    (parsed.data.productId && parsed.data.productId !== productId)
  ) {
    throw new PlayVerificationError();
  }
  return parsed.data;
}

export async function acknowledgePlayPurchase(
  productId: string,
  token: string,
) {
  await playRequest(productId, token, true);
}
