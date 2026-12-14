import { getStickerProducts } from "./api";

type Catalog = Awaited<ReturnType<typeof getStickerProducts>>;
let cached: { catalog: Catalog; expiresAt: number } | undefined;
let pending: Promise<Catalog> | undefined;

// S3 서명 중 가장 먼저 만료되는 시각까지만 목록을 메모리에서 공유한다.
function expiresAt(uri: string) {
  const query = new URL(uri).searchParams;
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
  if (cached && Date.now() >= cached.expiresAt) cached = undefined;
  return cached?.catalog;
}

export function loadStickerCatalog() {
  const catalog = cachedStickerCatalog();
  if (catalog) return Promise.resolve(catalog);
  if (pending) return pending;
  const request = getStickerProducts()
    .then((result) => {
      // 로그아웃이나 구독 변경 전에 시작한 요청은 캐시에 다시 넣지 않는다.
      if (pending === request && result.items.length) {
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
