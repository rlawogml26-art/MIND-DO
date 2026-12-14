// 스티커 팩 코드 목록. DB sticker_packs.code, S3 스티커 폴더, 스티커 에셋 이름의 "팩/" 앞부분과 같은 값이다.
// 티켓 디자인 파일의 stickerPack이 이 목록 안의 값인지 CI·플러그인이 검사하려고 앱 쪽에도 목록을 둔다 (12/14).
// 팩을 새로 만들면 DB 등록(마이그레이션)·S3 업로드와 함께 여기에도 추가한다
export const STICKER_PACK_CODES = [
  "aqua-digital-v1",
  "bold-emoticons-v1",
  "chrome-celestial-v1",
  "cutout-alphabet-v1",
  "gothic-crystal-v1",
  "marker-doodles-pink-v1",
  "marker-doodles-v1",
  "pastel-jelly-v1",
  "pastel-music-v1",
  "pixel-chat-v1",
  "retro-desktop-v1",
  "retro-tech-frames-v1",
  "simple-bakery-v1",
  "soccer-v1",
  "vintage-cassette-v1",
  "vintage-paper-v1",
  "white-celestial-v1",
  "y2k-glam-punk-v1",
] as const;

export type StickerPackCode = (typeof STICKER_PACK_CODES)[number];

// 플러그인에서 디자이너가 고를 때 보여 줄 이름 (DB sticker_packs.name과 같다)
export const STICKER_PACK_NAMES: Record<StickerPackCode, string> = {
  "aqua-digital-v1": "Aqua Digital",
  "bold-emoticons-v1": "Bold Emoticons",
  "chrome-celestial-v1": "Chrome Celestial",
  "cutout-alphabet-v1": "Cutout Alphabet",
  "gothic-crystal-v1": "Gothic Crystal",
  "marker-doodles-pink-v1": "Marker Doodles Pink",
  "marker-doodles-v1": "Marker Doodles",
  "pastel-jelly-v1": "Pastel Jelly",
  "pastel-music-v1": "Pastel Music",
  "pixel-chat-v1": "Pixel Chat",
  "retro-desktop-v1": "Retro Desktop",
  "retro-tech-frames-v1": "Retro Tech Frames",
  "simple-bakery-v1": "Simple Bakery",
  "soccer-v1": "Soccer",
  "vintage-cassette-v1": "Vintage Cassette",
  "vintage-paper-v1": "Vintage Paper",
  "white-celestial-v1": "White Celestial",
  "y2k-glam-punk-v1": "Y2k Glam Punk",
};
