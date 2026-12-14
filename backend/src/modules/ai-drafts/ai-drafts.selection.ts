import {
  AI_DRAFT_COUNT,
  AI_DRAFT_SOURCES,
  DESIGN_CATEGORIES,
  DESIGNS,
  MOOD_TAGS,
  TICKET_DESIGN_VERSION,
  aiDraftsResponseSchema,
  moodTagSchema,
  type AiDraftSource,
  type AiDraftsResponse,
  type DesignCategory,
  type DesignFile,
  type DesignOrientation,
  type MoodTag,
} from "@mind-do/shared";
import { z } from "zod";
import {
  COLOR_SCORE_WEIGHT,
  DRAFT_CANDIDATE_POOL,
  MOOD_CLASHES,
  MOOD_CLASH_PENALTY,
  TAG_MATCH_SCORE,
} from "./ai-drafts.catalog.js";
import { colorCloseness } from "./ai-drafts.color.js";

// AI는 분위기 태그와 카테고리만 정하고, 그 카테고리 안에서 디자인 3개는 코드가 고른다 (11/24 결정).
// AI가 목록에 없는 디자인 id를 지어낼 수 없고, 디자인이 늘어도 프롬프트가 길어지지 않는다.

export class NoEligibleCategoryError extends Error {}
export class NoAlternativeDraftsError extends Error {}

export function designsForOrientation(
  orientation: DesignOrientation = "horizontal",
) {
  return DESIGNS.filter((design) => design.orientation === orientation);
}

export type RandomSource = () => number;

// 점수 상위 후보(DRAFT_CANDIDATE_POOL개) 안에서 3개를 고른다. 순위가 높을수록 뽑힐 확률이 크다(가중치 = 후보 수 - 순위).
// 고른 3개는 순위 순서로 돌려준다. 재생성(previous 있음)이면 지난 3개와 똑같은 조합은 피한다
function pickCandidates(
  ranked: DesignFile[],
  previous: readonly string[],
  random: RandomSource,
) {
  const pool = ranked.slice(0, DRAFT_CANDIDATE_POOL);
  const isPrevious = (picked: DesignFile[]) =>
    previous.length > 0 && picked.every(({ id }) => previous.includes(id));
  const hasOther = pool.some(({ id }) => !previous.includes(id));
  if (pool.length < AI_DRAFT_COUNT || (previous.length > 0 && !hasOther))
    return [];
  let picked = weightedSample(pool, random);
  if (isPrevious(picked)) {
    // 지난 조합과 같으면 가장 낮은 순위 하나를 지난 3개에 없는 후보로 바꾼다
    const other = pool.find(
      (design) => !previous.includes(design.id) && !picked.includes(design),
    );
    picked = other ? [...picked.slice(0, -1), other] : [];
  }
  return picked.sort((x, y) => pool.indexOf(x) - pool.indexOf(y));
}

function weightedSample(pool: DesignFile[], random: RandomSource) {
  const remaining = pool.map((design, rank) => ({
    design,
    weight: pool.length - rank,
  }));
  const picked: DesignFile[] = [];
  while (picked.length < AI_DRAFT_COUNT && remaining.length > 0) {
    const total = remaining.reduce((sum, { weight }) => sum + weight, 0);
    let roll = random() * total;
    let index = remaining.findIndex(({ weight }) => (roll -= weight) < 0);
    if (index < 0) index = remaining.length - 1;
    const [chosen] = remaining.splice(index, 1);
    if (chosen) picked.push(chosen.design);
  }
  return picked;
}

// 초안 3개는 같은 카테고리 안의 서로 다른 디자인이라(AGENTS.md "AI 초안"), 디자인이 3개 이상인 카테고리만 후보다
export function eligibleCategories(
  designs: readonly DesignFile[] = DESIGNS,
): DesignCategory[] {
  return DESIGN_CATEGORIES.filter(
    (category) =>
      designs.filter((design) => design.category === category).length >=
      AI_DRAFT_COUNT,
  );
}

const selectionSchema = z.object({
  category: z.enum(DESIGN_CATEGORIES),
  moodTags: z
    .array(moodTagSchema)
    .max(MOOD_TAGS.length)
    .refine((moodTags) => new Set(moodTags).size === moodTags.length),
});

export type AiDraftSelection = z.infer<typeof selectionSchema>;

export function normalizeAiDraftSelection(
  value: unknown,
  categories: readonly DesignCategory[],
): AiDraftSelection | undefined {
  const parsed = selectionSchema.safeParse(value);
  if (!parsed.success) return undefined;
  if (!categories.includes(parsed.data.category)) return undefined;
  return parsed.data;
}

export function selectionToDrafts(
  selection: AiDraftSelection,
  photoColors: readonly string[],
  designs: readonly DesignFile[] = DESIGNS,
  previous: readonly string[] = [],
  random: RandomSource = Math.random,
): AiDraftsResponse {
  const ranked = rankDesigns(
    designs.filter((design) => design.category === selection.category),
    selection.moodTags,
    photoColors,
  );
  const candidates = pickCandidates(ranked, previous, random);
  if (candidates.length === 0 && previous.length) {
    return createFallbackDrafts(photoColors, designs, previous, random);
  }
  return toResponse(candidates, AI_DRAFT_SOURCES[0]);
}

// AI가 실패하면 색만으로 고른다: 카테고리마다 상위 3개의 색 점수 합이 가장 높은 카테고리
export function createFallbackDrafts(
  photoColors: readonly string[],
  designs: readonly DesignFile[] = DESIGNS,
  previous: readonly string[] = [],
  random: RandomSource = Math.random,
): AiDraftsResponse {
  let best: { ranked: DesignFile[]; score: number } | undefined;
  for (const category of eligibleCategories(designs)) {
    const ranked = rankDesigns(
      designs.filter((design) => design.category === category),
      [],
      photoColors,
    );
    const candidates = pickCandidates(ranked, previous, random);
    if (candidates.length < AI_DRAFT_COUNT) continue;
    // 카테고리끼리는 무작위가 아니라 색 점수 상위 3개의 합으로 비교한다
    const score = ranked
      .slice(0, AI_DRAFT_COUNT)
      .reduce(
        (sum, design) => sum + colorCloseness(design.mainColor, photoColors),
        0,
      );
    if (!best || score > best.score) best = { ranked: candidates, score };
  }
  if (!best && previous.length) throw new NoAlternativeDraftsError();
  return toResponse(best?.ranked ?? [], AI_DRAFT_SOURCES[1]);
}

export function rankDesigns(
  designs: readonly DesignFile[],
  moodTags: readonly MoodTag[],
  photoColors: readonly string[],
): DesignFile[] {
  const scored = designs.map((design) => ({
    design,
    score: scoreDesign(design, moodTags, photoColors),
  }));
  // 점수가 같으면 id 순서로 정해 같은 입력에는 늘 같은 결과가 나오게 한다
  scored.sort(
    (x, y) => y.score - x.score || x.design.id.localeCompare(y.design.id),
  );
  return scored.map(({ design }) => design);
}

function scoreDesign(
  design: DesignFile,
  moodTags: readonly MoodTag[],
  photoColors: readonly string[],
): number {
  const tagScore =
    design.tags.filter((tag) => moodTags.includes(tag)).length *
    TAG_MATCH_SCORE;
  const clashes = MOOD_CLASHES.filter(
    ([first, second]) =>
      (moodTags.includes(first) && design.tags.includes(second)) ||
      (moodTags.includes(second) && design.tags.includes(first)),
  ).length;
  return (
    tagScore +
    colorCloseness(design.mainColor, photoColors) * COLOR_SCORE_WEIGHT -
    clashes * MOOD_CLASH_PENALTY
  );
}

function toResponse(
  ranked: readonly DesignFile[],
  source: AiDraftSource,
): AiDraftsResponse {
  const picked = ranked.slice(0, AI_DRAFT_COUNT);
  // 카테고리마다 디자인이 3개 이상 들어오기 전(디자인 PR 머지 전)에만 생긴다
  if (picked.length < AI_DRAFT_COUNT) throw new NoEligibleCategoryError();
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
const savedResultSchema = z.object({
  source: z.enum(AI_DRAFT_SOURCES),
  designIds: z.array(z.string()).length(AI_DRAFT_COUNT),
});

export function toSavedResult(response: AiDraftsResponse) {
  return {
    source: response.drafts[0]?.source ?? AI_DRAFT_SOURCES[1],
    designIds: response.drafts.map((draft) => draft.design.designId),
  };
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
