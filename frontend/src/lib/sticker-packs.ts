export const stickerPreviewBackground = "#697386";

const packLabels = new Map([
  ["chrome-celestial-v1", "크롬 셀레스티얼"],
  ["gothic-crystal-v1", "고딕 크리스털"],
  ["marker-doodles-pink-v1", "핑크 마커 두들"],
  ["pastel-jelly-v1", "파스텔 젤리"],
  ["pixel-chat-v1", "픽셀 챗"],
  ["retro-tech-frames-v1", "레트로 테크 프레임"],
  ["christmas-v1", "크리스마스"],
  ["cinema-v1", "시네마"],
  ["crayon-v1", "크레용"],
  ["glitter-pop-v1", "글리터 팝"],
  ["hawaii-white-v1", "하와이 화이트"],
  ["kau-flight-v1", "KAU 플라이트"],
  ["new-year-party-v1", "뉴 이어 파티"],
  ["night-sky-v1", "나이트 스카이"],
  ["ocean-trip-v1", "오션 트립"],
  ["pastel-3d-v1", "파스텔 3D"],
  ["vintage-tape-v1", "빈티지 테이프"],
  ["vivid-art-v1", "비비드 아트"],
  ["winter-snow-v1", "윈터 스노우"],
]);

export function stickerPack(product: { name: string }) {
  const separator = product.name.indexOf("/");
  return separator > 0 ? product.name.slice(0, separator) : null;
}

export function stickerPackLabel(pack: string | null) {
  if (pack === null) return "기타 스티커";

  return (
    packLabels.get(pack) ?? pack.replace(/-v\d+$/, "").replaceAll("-", " ")
  );
}
