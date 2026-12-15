import type { MoodTag } from "./mood-tags.js";

// 스티커 팩 코드 목록. DB sticker_packs.code, S3 스티커 폴더, 스티커 에셋 이름의 "팩/" 앞부분과 같은 값이다.
// 티켓 디자인 파일의 stickerPack이 이 목록 안의 값인지 CI·플러그인이 검사하려고 앱 쪽에도 목록을 둔다 (12/14).
// 팩을 새로 만들면 DB 등록(마이그레이션)·S3 업로드와 함께 여기에도 추가한다
export const STICKER_PACK_CODES = [
  "aqua-digital-v1",
  "bold-emoticons-v1",
  "christmas-v1",
  "chrome-celestial-v1",
  "cinema-v1",
  "crayon-v1",
  "cutout-alphabet-v1",
  "glitter-pop-v1",
  "gothic-crystal-v1",
  "hawaii-white-v1",
  "kau-flight-v1",
  "marker-doodles-pink-v1",
  "marker-doodles-v1",
  "new-year-party-v1",
  "night-sky-v1",
  "ocean-trip-v1",
  "pastel-3d-v1",
  "pastel-jelly-v1",
  "pastel-music-v1",
  "pixel-chat-v1",
  "retro-desktop-v1",
  "retro-tech-frames-v1",
  "simple-bakery-v1",
  "soccer-v1",
  "vintage-cassette-v1",
  "vintage-paper-v1",
  "vintage-tape-v1",
  "vivid-art-v1",
  "white-celestial-v1",
  "winter-snow-v1",
  "y2k-glam-punk-v1",
] as const;

export type StickerPackCode = (typeof STICKER_PACK_CODES)[number];

// 플러그인에서 디자이너가 고를 때 보여 줄 이름 (DB sticker_packs.name과 같다)
export const STICKER_PACK_NAMES: Record<StickerPackCode, string> = {
  "aqua-digital-v1": "Aqua Digital",
  "bold-emoticons-v1": "Bold Emoticons",
  "christmas-v1": "Christmas",
  "chrome-celestial-v1": "Chrome Celestial",
  "cinema-v1": "Cinema",
  "crayon-v1": "Crayon",
  "cutout-alphabet-v1": "Cutout Alphabet",
  "glitter-pop-v1": "Glitter Pop",
  "gothic-crystal-v1": "Gothic Crystal",
  "hawaii-white-v1": "Hawaii White",
  "kau-flight-v1": "KAU Flight",
  "marker-doodles-pink-v1": "Marker Doodles Pink",
  "marker-doodles-v1": "Marker Doodles",
  "new-year-party-v1": "New Year Party",
  "night-sky-v1": "Night Sky",
  "ocean-trip-v1": "Ocean Trip",
  "pastel-3d-v1": "Pastel 3D",
  "pastel-jelly-v1": "Pastel Jelly",
  "pastel-music-v1": "Pastel Music",
  "pixel-chat-v1": "Pixel Chat",
  "retro-desktop-v1": "Retro Desktop",
  "retro-tech-frames-v1": "Retro Tech Frames",
  "simple-bakery-v1": "Simple Bakery",
  "soccer-v1": "Soccer",
  "vintage-cassette-v1": "Vintage Cassette",
  "vintage-paper-v1": "Vintage Paper",
  "vintage-tape-v1": "Vintage Tape",
  "vivid-art-v1": "Vivid Art",
  "white-celestial-v1": "White Celestial",
  "winter-snow-v1": "Winter Snow",
  "y2k-glam-punk-v1": "Y2k Glam Punk",
};

// 스티커 팩마다 붙인 분위기 태그 (12/15, 팀장이 팩 그림을 보고 확정).
// 팩을 연결한 디자인은 이 태그를 물려받아, 디자이너가 태그를 하나하나 달지 않아도 초안 점수에 쓰인다.
// 팩끼리 태그가 겹치게 골라서 비슷한 팩의 디자인이 같이 뽑히게 했다.
// 소재가 없는 장식 팩(마커·젤리·알파벳 등)은 분위기·스타일 태그만 둔다. 없는 소재를 붙이면 엉뚱한 사진에 뽑힌다
export const STICKER_PACK_TAGS: Record<StickerPackCode, readonly MoodTag[]> = {
  "aqua-digital-v1": ["맑음", "활기참", "레트로"],
  "bold-emoticons-v1": ["모임", "활기참", "귀여움"],
  "christmas-v1": ["겨울", "축하", "따뜻함"],
  "chrome-celestial-v1": ["밤", "화려함", "차분함"],
  "cinema-v1": ["공연", "데이트", "레트로"],
  "crayon-v1": ["맑음", "낮", "귀여움"],
  "cutout-alphabet-v1": ["레트로", "감성"],
  "glitter-pop-v1": ["화려함", "활기참", "귀여움"],
  "gothic-crystal-v1": ["밤", "화려함", "감성"],
  "hawaii-white-v1": ["바다", "여행", "맑음"],
  "kau-flight-v1": ["여행", "설렘", "귀여움", "항공대"],
  "marker-doodles-pink-v1": ["설렘", "귀여움"],
  "marker-doodles-v1": ["활기참", "귀여움"],
  "new-year-party-v1": ["축하", "모임", "활기참"],
  "night-sky-v1": ["밤", "차분함", "감성"],
  "ocean-trip-v1": ["바다", "여행", "자연"],
  "pastel-3d-v1": ["맑음", "설렘", "귀여움"],
  "pastel-jelly-v1": ["데이트", "설렘", "귀여움"],
  "pastel-music-v1": ["음악", "설렘", "귀여움"],
  "pixel-chat-v1": ["모임", "활기참", "레트로"],
  "retro-desktop-v1": ["레트로", "감성", "차분함"],
  "retro-tech-frames-v1": ["레트로", "귀여움"],
  "simple-bakery-v1": ["음식", "따뜻함", "귀여움"],
  "soccer-v1": ["스포츠", "활기참", "모임"],
  "vintage-cassette-v1": ["음악", "레트로", "감성"],
  "vintage-paper-v1": ["레트로", "감성", "차분함"],
  "vintage-tape-v1": ["레트로", "감성", "따뜻함"],
  "vivid-art-v1": ["화려함", "활기참"],
  "white-celestial-v1": ["밤", "감성", "차분함"],
  "winter-snow-v1": ["겨울", "차분함", "귀여움"],
  "y2k-glam-punk-v1": ["공연", "화려함", "활기참", "레트로"],
};

// 초안 점수에 쓰는 디자인의 태그: 디자인 파일의 태그 + 연결한 스티커 팩의 태그 (중복 제거)
export function designMoodTags(design: {
  tags: readonly MoodTag[];
  stickerPack?: StickerPackCode | undefined;
}): MoodTag[] {
  const packTags = design.stickerPack
    ? STICKER_PACK_TAGS[design.stickerPack]
    : [];
  return [...new Set([...design.tags, ...packTags])];
}
