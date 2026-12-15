import { stickerPack } from "./sticker-packs";
import { prepareStickerPreviews } from "./sticker-images";
import { getStickerProducts } from "./api";

type Catalog = Awaited<ReturnType<typeof getStickerProducts>>;
type Product = Catalog["items"][number];

export function storeStickers(items: Product[]) {
  const themes = new Map<
    string | null,
    { pack: string | null; products: Product[] }
  >();
  for (const product of items) {
    const pack = stickerPack(product);
    const theme = themes.get(pack);
    if (theme) theme.products.push(product);
    else themes.set(pack, { pack, products: [product] });
  }
  const stickerThemes = [...themes.values()];
  const featured = themes.get("pastel-jelly-v1")?.products;
  const collaborationStickers = (
    featured && featured.length >= 2 ? featured : items
  ).slice(0, 2);
  return {
    themes,
    stickerThemes,
    homeThemes: stickerThemes.slice(0, 2),
    collaborationStickers,
  };
}

export const themePreviews = (theme: { products: Product[] }) =>
  theme.products.slice(0, 4);

let cached: { catalog: Catalog; expiresAt: number } | undefined;
let pending: Promise<Catalog> | undefined;

// 가장 먼저 만료되는 서명을 기준으로 목록을 갱신한다.
function expiresAt(uri: string) {
  const query = new URL(uri).searchParams;
  // CloudFront는 만료 시각을 Unix 초로, S3는 서명 시각과 유효 기간으로 전달한다.
  const cloudFront = Number(query.get("Expires"));
  if (Number.isSafeInteger(cloudFront) && cloudFront > 0)
    return cloudFront * 1000;

  const date = query
    .get("X-Amz-Date")
    ?.match(/^(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/);
  const seconds = Number(query.get("X-Amz-Expires"));
  if (!date || !(seconds > 0)) return 0;
  const [, year, month, day, hour, minute, second] = date.map(Number);
  return Date.UTC(year, month - 1, day, hour, minute, second) + seconds * 1000;
}

export function clearStickerCatalog() {
  cached = undefined;
  pending = undefined;
}

export function cachedStickerCatalog() {
  // 새 링크를 받는 동안에도 화면에는 이전 목록과 캐시된 그림을 보여 준다.
  return cached?.catalog;
}

export function loadStickerCatalog() {
  if (cached && Date.now() < cached.expiresAt)
    return Promise.resolve(cached.catalog);
  if (pending) return pending;
  const request = getStickerProducts()
    .then((result) => {
      // 로그아웃이나 구독 변경 전에 시작한 요청은 캐시에 다시 넣지 않는다.
      if (pending === request && result.items.length) {
        const { homeThemes, collaborationStickers } = storeStickers(
          result.items,
        );
        prepareStickerPreviews(
          [...homeThemes.flatMap(themePreviews), ...collaborationStickers].map(
            (item) => item.previewUrl,
          ),
        );
        cached = {
          catalog: result,
          expiresAt: Math.min(
            ...result.items.map((item) => expiresAt(item.previewUrl)),
          ),
        };
      }
      return result;
    })
    .finally(() => {
      if (pending === request) pending = undefined;
    });
  pending = request;
  return request;
}
