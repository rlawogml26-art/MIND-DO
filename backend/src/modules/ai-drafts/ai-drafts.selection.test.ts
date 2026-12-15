import assert from "node:assert/strict";
import test from "node:test";
import {
  DESIGNS,
  MOOD_TAGS,
  STICKER_PACK_CODES,
  STICKER_PACK_TAGS,
  aiDraftsRequestSchema,
  designMoodTags,
  ticketDesignSchema,
  type DesignFile,
  type StickerPackCode,
} from "@mind-do/shared";
import {
  createFallbackDrafts,
  designsForOrientation,
  fromSavedResult,
  NoAlternativeDraftsError,
  normalizeAiDraftSelection,
  rankDesigns,
  selectionToDrafts,
  shownDesignIds,
  toSavedResult,
} from "./ai-drafts.selection.js";

// 레포의 실제 디자인을 태그·대표 색만 바꿔 쓴다.
// 초안 응답은 디자인 id가 디자인 목록에 있는지 검증하므로 id는 실제 것이어야 한다
// 실제 디자인 파일의 스티커 팩 태그가 섞이지 않게, 팩은 테스트가 정한 것만 쓴다
function fixture(
  index: number,
  tags: DesignFile["tags"],
  mainColor: string,
  stickerPack?: StickerPackCode,
): DesignFile {
  const base = DESIGNS[index];
  assert.ok(base, "테스트에 디자인이 충분히 필요");
  const copy: DesignFile = { ...base, tags, mainColor };
  delete copy.stickerPack;
  return stickerPack ? { ...copy, stickerPack } : copy;
}

const designs: DesignFile[] = [
  fixture(0, ["밤", "차분함"], "#202840"),
  fixture(1, ["낮", "활기참"], "#F0D060"),
  fixture(2, ["감성"], "#808080"),
  fixture(3, ["축하"], "#FF0000"),
];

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

test("accepts only known mood tags from the AI", () => {
  assert.equal(
    normalizeAiDraftSelection({ moodTags: ["없는태그"] }),
    undefined,
  );
  assert.equal(
    normalizeAiDraftSelection({ moodTags: ["밤", "밤"] }),
    undefined,
  );
  assert.deepEqual(normalizeAiDraftSelection({ moodTags: ["밤"] }), {
    moodTags: ["밤"],
    promptTags: [],
  });
});

test("ranks by matching tags and pushes clashing moods down", () => {
  const ranked = rankDesigns(
    designs.slice(0, 3),
    { photo: ["밤"], prompt: [] },
    [],
  );
  assert.equal(ranked[0]?.tags.includes("밤"), true);
  // "낮" 디자인은 "밤"과 정반대라 맨 뒤
  assert.equal(ranked[2]?.tags.includes("낮"), true);
});

test("uses color closeness when tags tie", () => {
  const ranked = rankDesigns(designs.slice(0, 3), { photo: [], prompt: [] }, [
    "#F2D262",
  ]);
  assert.equal(ranked[0]?.mainColor, "#F0D060");
});

test("returns three different designs from all designs", () => {
  const response = selectionToDrafts(
    { moodTags: ["밤"], promptTags: [] },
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

test("fallback picks three designs by color without AI", () => {
  const response = createFallbackDrafts(["#202840"], designs);
  assert.deepEqual(
    response.drafts.map((draft) => draft.source),
    ["fallback", "fallback", "fallback"],
  );
  assert.equal(response.drafts.length, 3);
});

test("throws when fewer than three designs exist", () => {
  assert.throws(() => createFallbackDrafts([], designs.slice(2)));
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

// 태그가 똑같이 맞는 디자인이 6개면: 같은 사진(입력)이어도 매번 같은 3개만 나오지 않아야 한다 (12/14, 12/15)
const sameTier: DesignFile[] = [0, 1, 2, 3, 4, 5].map((index) =>
  fixture(index, ["밤"], "#202840"),
);

function sequence(values: number[]): () => number {
  let i = 0;
  return () => values[i++ % values.length] ?? 0;
}

test("mixes designs with the same tag score, not always the same three", () => {
  const seen = new Set<string>();
  for (let i = 0; i < 50; i++) {
    const ids = selectionToDrafts(
      { moodTags: ["밤"], promptTags: [] },
      [],
      sameTier,
    ).drafts.map((draft) => draft.design.designId);
    assert.equal(new Set(ids).size, 3);
    seen.add([...ids].sort().join(","));
  }
  assert.ok(seen.size > 1, "조합이 한 가지뿐");
});

test("a design with more matching tags always comes before fewer", () => {
  const mixed: DesignFile[] = [
    fixture(0, ["밤", "차분함", "감성"], "#FF0000"),
    fixture(1, ["밤", "차분함"], "#202840"),
    fixture(2, ["밤"], "#202840"),
    fixture(3, ["밤"], "#202840"),
    fixture(4, ["축하"], "#202840"),
  ];
  for (let i = 0; i < 30; i++) {
    const ids = selectionToDrafts(
      { moodTags: ["밤", "차분함", "감성"], promptTags: [] },
      ["#202840"],
      mixed,
    ).drafts.map((draft) => draft.design.designId);
    assert.equal(ids[0], mixed[0]?.id);
    assert.equal(ids[1], mixed[1]?.id);
    assert.ok(ids[2] === mixed[2]?.id || ids[2] === mixed[3]?.id);
  }
});

test("drafts are returned in rank order", () => {
  const ranked = rankDesigns(sameTier, { photo: ["밤"], prompt: [] }, []).map(
    ({ id }) => id,
  );
  const ids = selectionToDrafts(
    { moodTags: ["밤"], promptTags: [] },
    [],
    sameTier,
    [],
    sequence([0.99, 0.5, 0]),
  ).drafts.map((draft) => draft.design.designId);
  const ranks = ids.map((id) => ranked.indexOf(id));
  assert.deepEqual(
    ranks,
    [...ranks].sort((x, y) => x - y),
  );
});

test("regenerating never shows a design already shown", () => {
  const first = selectionToDrafts(
    { moodTags: ["밤"], promptTags: [] },
    [],
    sameTier,
  ).drafts.map((draft) => draft.design.designId);
  const second = selectionToDrafts(
    { moodTags: ["밤"], promptTags: [] },
    [],
    sameTier,
    first,
  ).drafts.map((draft) => draft.design.designId);
  assert.ok(second.every((id) => !first.includes(id)));
  // 6개를 모두 보여 줬으면 더 줄 초안이 없다
  assert.throws(
    () =>
      selectionToDrafts({ moodTags: ["밤"], promptTags: [] }, [], sameTier, [
        ...first,
        ...second,
      ]),
    NoAlternativeDraftsError,
  );
});

test("the saved result keeps every design shown in the slot", () => {
  const first = createFallbackDrafts([], sameTier);
  const firstSaved = toSavedResult(first);
  const firstIds = first.drafts.map((draft) => draft.design.designId);
  assert.deepEqual(shownDesignIds(firstSaved), firstIds);
  const second = createFallbackDrafts([], sameTier, firstIds);
  const secondSaved = toSavedResult(second, shownDesignIds(firstSaved));
  assert.equal(shownDesignIds(secondSaved).length, 6);
  // 12/15 이전 형식(shownDesignIds 없음)은 마지막 3개만 본 것으로 읽는다
  assert.deepEqual(
    shownDesignIds({ source: first.drafts[0]?.source, designIds: firstIds }),
    firstIds,
  );
});

test("a tag from the mood prompt outweighs a tag from the photos", () => {
  const pair: DesignFile[] = [
    fixture(0, ["밤"], "#202840"),
    fixture(1, ["생일"], "#202840"),
    fixture(2, ["축하"], "#202840"),
  ];
  const ranked = rankDesigns(pair, { photo: ["밤"], prompt: ["생일"] }, []);
  assert.equal(ranked[0]?.id, pair[1]?.id);
  assert.equal(ranked[1]?.id, pair[0]?.id);
  assert.equal(
    normalizeAiDraftSelection({ moodTags: [], promptTags: ["없는태그"] }),
    undefined,
  );
});

test("a linked sticker pack adds its tags to the design", () => {
  const withPack = fixture(0, ["따뜻함"], "#202840", "christmas-v1");
  const withoutPack = fixture(1, ["따뜻함"], "#202840");
  const ranked = rankDesigns(
    [withoutPack, withPack],
    { photo: ["겨울"], prompt: [] },
    [],
  );
  assert.equal(ranked[0]?.id, withPack.id);
  assert.deepEqual(designMoodTags(withPack), ["따뜻함", "겨울", "축하"]);
});

test("every sticker pack has tags from the mood tag list", () => {
  for (const code of STICKER_PACK_CODES) {
    const tags = STICKER_PACK_TAGS[code];
    assert.ok(tags.length >= 2 && tags.length <= 4, code);
    assert.equal(new Set(tags).size, tags.length, code);
    assert.ok(
      tags.every((tag) => MOOD_TAGS.includes(tag)),
      code,
    );
  }
});
