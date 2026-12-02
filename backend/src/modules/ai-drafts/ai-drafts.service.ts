import {
  DESIGNS,
  type AiDraftsRequest,
  type AiDraftsResponse,
} from "@mind-do/shared";
import {
  AccessTokenExpiredError,
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
  UnauthorizedError,
} from "../auth/auth.service.js";
import { aiDraftsConfig } from "./ai-drafts.config.js";
import { generateAiDraftSelection } from "./ai-drafts.bedrock.js";
import { preparePhoto } from "./ai-drafts.image.js";
import {
  checkAiDraftAccess,
  completeAiRegeneration,
  readAiRegenerationState,
  readPhotoObject,
  releaseAiDraft,
  reserveAiDraft,
  verifyPhotoObject,
} from "./ai-drafts.repository.js";
import {
  createFallbackDrafts,
  eligibleCategories,
  NoEligibleCategoryError,
  selectionToDrafts,
} from "./ai-drafts.selection.js";
import type { PreparedPhoto } from "./ai-drafts.image.js";

export { AccessTokenExpiredError, UnauthorizedError };

export class SharedTicketNotFoundError extends Error {}
export class NotInvitedError extends Error {}
export class TicketAlreadyCompletedError extends Error {}
export class InvalidPhotoKeyError extends Error {}
export class AiDraftAlreadyGeneratedError extends Error {}
export class AiRegenerationVipError extends Error {}
export class AiRegenerationLimitError extends Error {}

function assertRegenerationAvailable(
  state: Awaited<ReturnType<typeof readAiRegenerationState>>,
) {
  if (state.status === "not_vip") throw new AiRegenerationVipError();
  if (state.status !== "vip" || !state.hasDraft) throw new NotInvitedError();
  if (state.remaining === 0) throw new AiRegenerationLimitError();
}

export function authenticateAiDraftRequester(
  cookieHeader: string | undefined,
): number {
  return getAuthenticatedUserId(getAccessTokenFromCookieHeader(cookieHeader));
}

export async function createAiDrafts(
  userId: number,
  sharedTicketId: number,
  input: AiDraftsRequest,
): Promise<AiDraftsResponse> {
  const startedAt = Date.now();
  const access = await checkAiDraftAccess(sharedTicketId, userId);
  assertAccess(access);
  const previous = input.regenerateFrom;
  if (previous) {
    assertRegenerationAvailable(
      await readAiRegenerationState(sharedTicketId, userId),
    );
  }

  // 디자인 목록은 배포된 코드에 들어 있어 요청마다 달라지지 않는다. 생성 횟수를 쓰기 전에 막는다
  const designs = input.orientation
    ? DESIGNS.filter((design) => design.orientation === input.orientation)
    : DESIGNS;
  const categories = eligibleCategories(designs);
  if (categories.length === 0) throw new NoEligibleCategoryError();

  const prefix = `tickets/${sharedTicketId}/${userId}/`;
  if (input.photoKeys.some((photoKey) => !photoKey.startsWith(prefix))) {
    throw new InvalidPhotoKeyError();
  }

  for (const photoKey of input.photoKeys) {
    if (!(await verifyPhotoObject(photoKey))) throw new InvalidPhotoKeyError();
  }

  if (!previous && !(await reserveAiDraft(sharedTicketId, userId))) {
    assertAccess(await checkAiDraftAccess(sharedTicketId, userId));
    throw new AiDraftAlreadyGeneratedError();
  }

  try {
    const preparedPhotos: PreparedPhoto[] = [];
    for (const photoKey of input.photoKeys) {
      const photo = await readPhotoObject(photoKey);
      if (!photo) throw new InvalidPhotoKeyError();
      const prepared = await preparePhoto(photo, aiDraftsConfig);
      preparedPhotos.push(prepared);
    }

    const selection = await generateAiDraftSelection(
      preparedPhotos,
      input.moodPrompt ?? null,
      categories,
      aiDraftsConfig,
    );
    const photoColors = preparedPhotos.flatMap((photo) => photo.accentColors);
    const response = selection
      ? selectionToDrafts(selection, photoColors, designs, previous)
      : createFallbackDrafts(photoColors, designs, previous);
    assertAccess(await checkAiDraftAccess(sharedTicketId, userId));
    let regeneration: AiDraftsResponse["regeneration"] = null;
    if (previous) {
      const usage = await completeAiRegeneration(sharedTicketId, userId);
      if (usage.status !== "completed") {
        assertRegenerationAvailable(usage);
        throw new NotInvitedError();
      }
      regeneration = { remaining: usage.remaining };
    } else {
      const state = await readAiRegenerationState(sharedTicketId, userId);
      if (state.status === "vip") regeneration = { remaining: state.remaining };
    }
    const source = response.drafts[0]?.source ?? "fallback";
    process.stdout.write(
      `${JSON.stringify({
        event: "AI drafts generated",
        durationMs: Date.now() - startedAt,
        source,
        category: selection?.category ?? null,
        moodTags: selection?.moodTags ?? [],
      })}\n`,
    );
    return { ...response, regeneration };
  } catch (error: unknown) {
    if (previous) throw error;
    try {
      await releaseAiDraft(sharedTicketId, userId);
    } catch (releaseError: unknown) {
      process.stderr.write(
        `${JSON.stringify({
          event: "AI draft reservation rollback failed",
          errorName: getErrorName(releaseError),
        })}\n`,
      );
      throw releaseError;
    }
    throw error;
  }
}

function assertAccess(
  status: Awaited<ReturnType<typeof checkAiDraftAccess>>,
): void {
  if (status === "shared_ticket_not_found") {
    throw new SharedTicketNotFoundError();
  }
  if (status === "not_invited") throw new NotInvitedError();
  if (status === "ticket_already_completed") {
    throw new TicketAlreadyCompletedError();
  }
}

function getErrorName(error: unknown): string {
  return error instanceof Error ? error.name : "UnknownError";
}
