export const stickerPreviewBackground = "#697386";

const packLabels = new Map([
  ["chrome-celestial-v1", "크롬 셀레스티얼"],
  ["gothic-crystal-v1", "고딕 크리스털"],
  ["marker-doodles-pink-v1", "핑크 마커 두들"],
  ["pastel-jelly-v1", "파스텔 젤리"],
  ["pixel-chat-v1", "픽셀 챗"],
  ["retro-tech-frames-v1", "레트로 테크 프레임"],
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
