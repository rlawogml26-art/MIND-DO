import {
  AI_DRAFT_COUNT,
  AI_DRAFT_SOURCES,
  DESIGNS,
  MOOD_TAGS,
  TICKET_DESIGN_VERSION,
  aiDraftsResponseSchema,
  designMoodTags,
  moodTagSchema,
  type AiDraftSource,
  type AiDraftsResponse,
  type DesignFile,
  type DesignOrientation,
  type MoodTag,
} from "@mind-do/shared";
import { z } from "zod";
import {
  COLOR_PICK_BASE_WEIGHT,
  MOOD_CLASHES,
  MOOD_CLASH_PENALTY,
  PROMPT_TAG_MATCH_SCORE,
  TAG_MATCH_SCORE,
} from "./ai-drafts.catalog.js";
import { colorCloseness } from "./ai-drafts.color.js";

// AI는 사진의 분위기 태그만 정하고, 디자인 3개는 코드가 고른다 (11/24).
// 12/15부터 카테고리를 고르지 않고 같은 방향의 디자인 전체에서 고른다 (디자인이 많아도 골고루 나오게).
// AI가 목록에 없는 디자인 id를 지어낼 수 없고, 디자인이 늘어도 프롬프트가 길어지지 않는다.

export class NotEnoughDesignsError extends Error {}
export class NoAlternativeDraftsError extends Error {}

export function designsForOrientation(
  orientation: DesignOrientation = "horizontal",
) {
  return DESIGNS.filter((design) => design.orientation === orientation);
}

export type RandomSource = () => number;

// AI가 읽은 태그. photo: 사진에서, prompt: 사용자가 적은 분위기 프롬프트에서 (12/15)
export type DraftTags = {
  photo: readonly MoodTag[];
  prompt: readonly MoodTag[];
};

const NO_TAGS: DraftTags = { photo: [], prompt: [] };

// 태그 점수: 사진·프롬프트 태그와 겹치는 점수 - 정반대 분위기 감점. 디자인을 고르는 1순위 기준이다.
// 디자인 태그는 디자인 파일의 태그 + 연결한 스티커 팩의 태그다 (12/15)
function tagScore(design: DesignFile, tags: DraftTags): number {
  const designTags = designMoodTags(design);
  const overlap = (list: readonly MoodTag[]) =>
    designTags.filter((tag) => list.includes(tag)).length;
  const wanted = [...new Set([...tags.photo, ...tags.prompt])];
  const clashes = MOOD_CLASHES.filter(
    ([first, second]) =>
      (wanted.includes(first) && designTags.includes(second)) ||
      (wanted.includes(second) && designTags.includes(first)),
  ).length;
  return (
    overlap(tags.photo) * TAG_MATCH_SCORE +
    overlap(tags.prompt) * PROMPT_TAG_MATCH_SCORE -
    clashes * MOOD_CLASH_PENALTY
  );
}

// 보여 줄 순서: 태그 점수가 높은 순, 같으면 대표 색이 사진 색과 가까운 순, 그다음 id 순
export function rankDesigns(
  designs: readonly DesignFile[],
  tags: DraftTags,
  photoColors: readonly string[],
): DesignFile[] {
  return designs
    .map((design) => ({
      design,
      tags: tagScore(design, tags),
      color: colorCloseness(design.mainColor, photoColors),
    }))
    .sort(
      (x, y) =>
        y.tags - x.tags ||
        y.color - x.color ||
        x.design.id.localeCompare(y.design.id),
    )
    .map(({ design }) => design);
}

// 태그 점수가 높은 묶음부터 채운다. 태그 점수가 같은 디자인끼리는 무작위로 고르되 색이 가까울수록 잘 뽑힌다 (12/15).
// 점수 1~3등을 고정으로 주면 비슷한 사진에는 늘 같은 3개가 나와서, 잘 맞는 순서는 지키면서 같은 묶음 안에서만 섞는다
function pickDesigns(
  designs: readonly DesignFile[],
  tags: DraftTags,
  photoColors: readonly string[],
  random: RandomSource,
): DesignFile[] {
  const tiers = new Map<number, DesignFile[]>();
  for (const design of designs) {
    const score = tagScore(design, tags);
    tiers.set(score, [...(tiers.get(score) ?? []), design]);
  }
  const picked: DesignFile[] = [];
  for (const score of [...tiers.keys()].sort((x, y) => y - x)) {
    const remaining = (tiers.get(score) ?? []).map((design) => ({
      design,
      weight:
        COLOR_PICK_BASE_WEIGHT + colorCloseness(design.mainColor, photoColors),
    }));
    while (picked.length < AI_DRAFT_COUNT && remaining.length > 0) {
      const total = remaining.reduce((sum, { weight }) => sum + weight, 0);
      let roll = random() * total;
      let index = remaining.findIndex(({ weight }) => (roll -= weight) < 0);
      if (index < 0) index = remaining.length - 1;
      const [chosen] = remaining.splice(index, 1);
      if (chosen) picked.push(chosen.design);
    }
    if (picked.length === AI_DRAFT_COUNT) break;
  }
  return rankDesigns(picked, tags, photoColors);
}

const tagListSchema = z
  .array(moodTagSchema)
  .max(MOOD_TAGS.length)
  .refine((moodTags) => new Set(moodTags).size === moodTags.length);

// promptTags: 분위기 프롬프트에서 읽은 태그. 프롬프트가 없으면 빈 목록
const selectionSchema = z.object({
  moodTags: tagListSchema,
  promptTags: tagListSchema.default([]),
});

export type AiDraftSelection = z.infer<typeof selectionSchema>;

export function normalizeAiDraftSelection(
  value: unknown,
): AiDraftSelection | undefined {
  const parsed = selectionSchema.safeParse(value);
  return parsed.success ? parsed.data : undefined;
}

// shown: 이 슬롯에서 이미 보여 준 디자인 id. 재생성 때는 모두 빼고 고른다 (12/15)
function draftsFrom(
  tags: DraftTags,
  photoColors: readonly string[],
  designs: readonly DesignFile[],
  shown: readonly string[],
  random: RandomSource,
  source: AiDraftSource,
): AiDraftsResponse {
  const candidates = designs.filter(({ id }) => !shown.includes(id));
  if (candidates.length < AI_DRAFT_COUNT) {
    if (shown.length > 0) throw new NoAlternativeDraftsError();
    throw new NotEnoughDesignsError();
  }
  return toResponse(pickDesigns(candidates, tags, photoColors, random), source);
}

export function selectionToDrafts(
  selection: AiDraftSelection,
  photoColors: readonly string[],
  designs: readonly DesignFile[] = DESIGNS,
  shown: readonly string[] = [],
  random: RandomSource = Math.random,
): AiDraftsResponse {
  return draftsFrom(
    { photo: selection.moodTags, prompt: selection.promptTags },
    photoColors,
    designs,
    shown,
    random,
    AI_DRAFT_SOURCES[0],
  );
}

// AI가 실패하면 태그 없이 색만으로 고른다
export function createFallbackDrafts(
  photoColors: readonly string[],
  designs: readonly DesignFile[] = DESIGNS,
  shown: readonly string[] = [],
  random: RandomSource = Math.random,
): AiDraftsResponse {
  return draftsFrom(
    NO_TAGS,
    photoColors,
    designs,
    shown,
    random,
    AI_DRAFT_SOURCES[1],
  );
}

function toResponse(
  ranked: readonly DesignFile[],
  source: AiDraftSource,
): AiDraftsResponse {
  const picked = ranked.slice(0, AI_DRAFT_COUNT);
  if (picked.length < AI_DRAFT_COUNT) throw new NotEnoughDesignsError();
  return aiDraftsResponseSchema.parse({
    drafts: picked.map((design, index) => ({
      draftNo: index + 1,
      source,
      design: {
        version: TICKET_DESIGN_VERSION,
        method: "design",
        designId: design.id,
      },
    })),
  });
}

// 슬롯에 남기는 초안 결과 (12/2). 디자인 id와 출처만 두고, 다시 돌려줄 때 디자인 목록 기준으로 검증한다
// shownDesignIds(12/15): 이 슬롯에서 지금까지 보여 준 디자인 id. 재생성 때 모두 빼고 고르려고 둔다 (없으면 designIds만 본 것)
const savedResultSchema = z.object({
  source: z.enum(AI_DRAFT_SOURCES),
  designIds: z.array(z.string()).length(AI_DRAFT_COUNT),
  shownDesignIds: z.array(z.string()).optional(),
});

export function toSavedResult(
  response: AiDraftsResponse,
  shownBefore: readonly string[] = [],
) {
  const designIds = response.drafts.map((draft) => draft.design.designId);
  return {
    source: response.drafts[0]?.source ?? AI_DRAFT_SOURCES[1],
    designIds,
    shownDesignIds: [...new Set([...shownBefore, ...designIds])],
  };
}

// 저장된 값에서 지금까지 보여 준 디자인 id를 꺼낸다. 형식이 맞지 않으면 빈 목록
export function shownDesignIds(value: unknown): string[] {
  const saved = savedResultSchema.safeParse(value);
  if (!saved.success) return [];
  return saved.data.shownDesignIds ?? saved.data.designIds;
}

// 저장된 값이 형식에 맞지 않거나 그 사이 디자인이 빠졌으면 undefined (다시 줄 초안이 없음)
export function fromSavedResult(value: unknown): AiDraftsResponse | undefined {
  const saved = savedResultSchema.safeParse(value);
  if (!saved.success) return undefined;
  const response = aiDraftsResponseSchema.safeParse({
    drafts: saved.data.designIds.map((designId, index) => ({
      draftNo: index + 1,
      source: saved.data.source,
      design: {
        version: TICKET_DESIGN_VERSION,
        method: "design",
        designId,
      },
    })),
  });
  return response.success ? response.data : undefined;
}
