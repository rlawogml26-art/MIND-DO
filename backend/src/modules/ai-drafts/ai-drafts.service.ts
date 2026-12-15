import {
  AI_DRAFT_COUNT,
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
  findAiDraftResult,
  readAiRegenerationState,
  readPhotoObject,
  releaseAiDraft,
  reserveAiDraft,
  saveAiDraftResult,
  verifyPhotoObject,
} from "./ai-drafts.repository.js";
import {
  createFallbackDrafts,
  designsForOrientation,
  fromSavedResult,
  NotEnoughDesignsError,
  selectionToDrafts,
  shownDesignIds,
  toSavedResult,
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
  const designs = designsForOrientation(input.orientation);
  if (designs.length < AI_DRAFT_COUNT) throw new NotEnoughDesignsError();

  const prefix = `tickets/${sharedTicketId}/${userId}/`;
  if (input.photoKeys.some((photoKey) => !photoKey.startsWith(prefix))) {
    throw new InvalidPhotoKeyError();
  }

  // S3 확인은 네트워크 왕복이라 사진 여러 장을 동시에 확인한다
  const verified = await Promise.all(input.photoKeys.map(verifyPhotoObject));
  if (verified.some((ok) => !ok)) throw new InvalidPhotoKeyError();

  if (!previous && !(await reserveAiDraft(sharedTicketId, userId))) {
    assertAccess(await checkAiDraftAccess(sharedTicketId, userId));
    // 앱이 초안 응답을 받기 전에 꺼졌다가 다시 요청한 경우: 횟수를 더 쓰지 않고 같은 초안을 돌려준다 (12/2).
    // 아직 첫 요청이 처리 중이라 저장된 초안이 없으면 지금처럼 이미 생성됨으로 막는다
    const saved = fromSavedResult(
      await findAiDraftResult(sharedTicketId, userId),
    );
    if (!saved) throw new AiDraftAlreadyGeneratedError();
    const state = await readAiRegenerationState(sharedTicketId, userId);
    return {
      ...saved,
      regeneration:
        state.status === "vip" ? { remaining: state.remaining } : null,
    };
  }

  try {
    // 내려받기는 동시에, 줄이기는 CPU가 작아 한 장씩 (ai-drafts.image.ts)
    const photos = await Promise.all(input.photoKeys.map(readPhotoObject));
    const preparedPhotos: PreparedPhoto[] = [];
    for (const photo of photos) {
      if (!photo) throw new InvalidPhotoKeyError();
      preparedPhotos.push(await preparePhoto(photo, aiDraftsConfig));
    }

    // 재생성이면 이 슬롯에서 지금까지 보여 준 디자인을 모두 뺀다 (12/15). 기록은 서버 것을 쓰고,
    // 앱이 보낸 regenerateFrom은 빼는 데만 보탠다(더 빼는 것은 안전하다)
    const shown = previous
      ? [
          ...new Set([
            ...shownDesignIds(await findAiDraftResult(sharedTicketId, userId)),
            ...previous,
          ]),
        ]
      : [];
    const selection = await generateAiDraftSelection(
      preparedPhotos,
      input.moodPrompt ?? null,
      aiDraftsConfig,
    );
    const photoColors = preparedPhotos.flatMap((photo) => photo.accentColors);
    const response = selection
      ? selectionToDrafts(selection, photoColors, designs, shown)
      : createFallbackDrafts(photoColors, designs, shown);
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
    try {
      await saveAiDraftResult(
        sharedTicketId,
        userId,
        toSavedResult(response, shown),
      );
    } catch (saveError: unknown) {
      // 저장은 다시 요청했을 때를 위한 것이라, 실패해도 이번 초안은 그대로 돌려준다
      process.stderr.write(
        `${JSON.stringify({
          event: "AI draft result save failed",
          errorName: getErrorName(saveError),
        })}\n`,
      );
    }
    const source = response.drafts[0]?.source ?? "fallback";
    process.stdout.write(
      `${JSON.stringify({
        event: "AI drafts generated",
        durationMs: Date.now() - startedAt,
        source,
        excluded: shown.length,
        moodTags: selection?.moodTags ?? [],
        promptTags: selection?.promptTags ?? [],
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
