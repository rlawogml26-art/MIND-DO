import assert from "node:assert/strict";
import test from "node:test";
import {
  DESIGNS,
  aiDraftsRequestSchema,
  ticketDesignSchema,
  type DesignCategory,
  type DesignFile,
} from "@mind-do/shared";
import {
  createFallbackDrafts,
  designsForOrientation,
  eligibleCategories,
  fromSavedResult,
  normalizeAiDraftSelection,
  rankDesigns,
  selectionToDrafts,
  toSavedResult,
} from "./ai-drafts.selection.js";

// 레포의 실제 디자인을 카테고리·태그·대표 색만 바꿔 쓴다.
// 초안 응답은 디자인 id가 디자인 목록에 있는지 검증하므로 id는 실제 것이어야 한다
function fixture(
  index: number,
  category: DesignCategory,
  tags: DesignFile["tags"],
  mainColor: string,
): DesignFile {
  const base = DESIGNS[index];
  assert.ok(base, "테스트에 디자인이 4개 이상 필요");
  return { ...base, category, tags, mainColor };
}

const designs: DesignFile[] = [
  fixture(0, "film", ["밤", "차분함"], "#202840"),
  fixture(1, "film", ["낮", "활기참"], "#F0D060"),
  fixture(2, "film", ["감성"], "#808080"),
  fixture(3, "ticket", ["축하"], "#FF0000"),
];

test("only categories with three or more designs are eligible", () => {
  assert.deepEqual(eligibleCategories(designs), ["film"]);
});

test("only offers designs in the requested orientation and defaults to horizontal", () => {
  for (const orientation of ["horizontal", "vertical", undefined] as const) {
    const candidates = designsForOrientation(orientation);
    const expected = orientation ?? "horizontal";
    assert.ok(candidates.length > 0);
    assert.ok(candidates.every((design) => design.orientation === expected));
    const result = createFallbackDrafts([], candidates);
    for (const { design } of result.drafts) {
      assert.ok(candidates.some(({ id }) => id === design.designId));
    }
  }
});

test("rejects a category the AI was not offered", () => {
  assert.equal(
    normalizeAiDraftSelection({ category: "ticket", moodTags: [] }, ["film"]),
    undefined,
  );
  assert.equal(
    normalizeAiDraftSelection({ category: "film", moodTags: ["없는태그"] }, [
      "film",
    ]),
    undefined,
  );
  assert.deepEqual(
    normalizeAiDraftSelection({ category: "film", moodTags: ["밤"] }, ["film"]),
    { category: "film", moodTags: ["밤"] },
  );
});

test("ranks by matching tags and pushes clashing moods down", () => {
  const ranked = rankDesigns(
    designs.filter((design) => design.category === "film"),
    ["밤"],
    [],
  );
  assert.equal(ranked[0]?.tags.includes("밤"), true);
  // "낮" 디자인은 "밤"과 정반대라 맨 뒤
  assert.equal(ranked[2]?.tags.includes("낮"), true);
});

test("uses color closeness when tags tie", () => {
  const ranked = rankDesigns(
    designs.filter((design) => design.category === "film"),
    [],
    ["#F2D262"],
  );
  assert.equal(ranked[0]?.mainColor, "#F0D060");
});

test("returns three different designs from one category", () => {
  const response = selectionToDrafts(
    { category: "film", moodTags: ["밤"] },
    [],
    designs,
  );
  const ids = response.drafts.map((draft) => draft.design.designId);
  assert.equal(new Set(ids).size, 3);
  assert.deepEqual(
    response.drafts.map((draft) => draft.source),
    ["ai", "ai", "ai"],
  );
  assert.deepEqual(
    response.drafts.map((draft) => draft.draftNo),
    [1, 2, 3],
  );
});

test("fallback picks an eligible category without AI", () => {
  const response = createFallbackDrafts(["#202840"], designs);
  assert.deepEqual(
    response.drafts.map((draft) => draft.source),
    ["fallback", "fallback", "fallback"],
  );
  assert.equal(response.drafts.length, 3);
});

test("throws when no category has three designs", () => {
  assert.throws(() => createFallbackDrafts([], designs.slice(1)));
});

test("saved designs must point to a design in the list", () => {
  const known = DESIGNS[0];
  assert.ok(known);
  assert.equal(
    ticketDesignSchema.safeParse({
      version: 2,
      method: "design",
      designId: known.id,
    }).success,
    true,
  );
  assert.equal(
    ticketDesignSchema.safeParse({
      version: 2,
      method: "design",
      designId: "film_nothing_99",
    }).success,
    false,
  );
  assert.equal(
    ticketDesignSchema.safeParse({
      version: 1,
      method: "composite",
      templateId: "blend_fade",
    }).success,
    false,
  );
});

test("validates photo key count and uniqueness and normalizes blank prompts", () => {
  const parsed = aiDraftsRequestSchema.safeParse({
    photoKeys: ["tickets/31/3/photo.jpg"],
    moodPrompt: "  ",
  });
  assert.equal(parsed.success, true);
  if (parsed.success) assert.equal(parsed.data.moodPrompt, null);

  assert.equal(
    aiDraftsRequestSchema.safeParse({
      photoKeys: ["same.jpg", "same.jpg"],
    }).success,
    false,
  );
  assert.equal(
    aiDraftsRequestSchema.safeParse({ photoKeys: [] }).success,
    false,
  );
});

test("a saved draft result is returned as the same drafts", () => {
  const response = createFallbackDrafts(["#202840"], designs);
  const again = fromSavedResult(toSavedResult(response));
  assert.deepEqual(again, response);
});

test("an invalid or outdated saved result gives no drafts", () => {
  assert.equal(fromSavedResult(null), undefined);
  assert.equal(
    fromSavedResult({ source: "ai", designIds: ["a", "b"] }),
    undefined,
  );
  assert.equal(
    fromSavedResult({
      source: "ai",
      designIds: ["gone_1", "gone_2", "gone_3"],
    }),
    undefined,
  );
});

// 후보가 6개인 카테고리: 같은 사진(입력)이어도 매번 같은 3개만 나오지 않아야 한다 (12/14)
const manyFilm: DesignFile[] = [0, 1, 2, 3, 4, 5].map((index) =>
  fixture(index, "film", ["밤"], "#202840"),
);

function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}

test("picks three of the top candidates, not always the same three", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const ids = selectionToDrafts(
      { category: "film", moodTags: ["밤"] },
      [],
      manyFilm,
    ).drafts.map((draft) => draft.design.designId);
    assert.equal(new Set(ids).size, 3);
    seen.add([...ids].sort().join(","));
  }
  assert.ok(seen.size > 1, "조합이 한 가지뿐");
});

test("drafts are returned in rank order", () => {
  const ranked = rankDesigns(manyFilm, ["밤"], []).map(({ id }) => id);
  const ids = selectionToDrafts(
    { category: "film", moodTags: ["밤"] },
    [],
    manyFilm,
    [],
    sequence([0.99, 0.5, 0]),
  ).drafts.map((draft) => draft.design.designId);
  const ranks = ids.map((id) => ranked.indexOf(id));
  assert.deepEqual(
    ranks,
    [...ranks].sort((x, y) => x - y),
  );
});

test("regenerating never repeats the previous three", () => {
  const first = selectionToDrafts(
    { category: "film", moodTags: ["밤"] },
    [],
    manyFilm,
    [],
    sequence([0]),
  ).drafts.map((draft) => draft.design.designId);
  for (let i = 0; i < 30; i++) {
    const again = selectionToDrafts(
      { category: "film", moodTags: ["밤"] },
      [],
      manyFilm,
      first,
      sequence([0]),
    ).drafts.map((draft) => draft.design.designId);
    assert.notDeepEqual([...again].sort(), [...first].sort());
  }
});
