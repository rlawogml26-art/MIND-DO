import { PixelRatio } from "react-native";
import { Image, type ImageRef } from "expo-image";
import type { SkImage } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";
import { createImageCache, loadImage } from "./skia-image";

const images = createImageCache<{ image: SkImage }>(16 * 1024 * 1024);
const pending = new Map<string, Promise<SkImage | null>>();

// 같은 스티커라도 목록과 상세 조회의 서명은 다를 수 있다.
const imageKey = (url: string) =>
  /^https?:\/\//.test(url) ? url.split("?")[0] : url;

export function clearStickerImageCache() {
  previews.clear();
  images.clear();
  pending.clear();
}

export const stickerSource = (uri: string) => ({
  uri,
  cacheKey: imageKey(uri),
});

// 첫 화면에 보이는 작은 그림만 준비하고 원본 크기가 필요한 상세 화면과 구분한다.
const previews = new Map<string, { image?: ImageRef }>();
export function prepareStickerPreviews(urls: string[]) {
  const keys = new Set(urls.map(imageKey));
  for (const key of previews.keys()) if (!keys.has(key)) previews.delete(key);
  const size = PixelRatio.getPixelSizeForLayoutSize(90);
  for (const url of urls) {
    const key = imageKey(url);
    if (previews.has(key)) continue;
    const entry: { image?: ImageRef } = {};
    previews.set(key, entry);
    void Image.loadAsync(stickerSource(url), {
      maxWidth: size,
      maxHeight: size,
    }).then(
      (image) => {
        entry.image = image;
      },
      () => {
        if (previews.get(key) === entry) previews.delete(key);
      },
    );
  }
}

export function stickerPreviewSource(url: string) {
  return previews.get(imageKey(url))?.image ?? stickerSource(url);
}

async function readSticker(url: string, key: string) {
  if (/^https?:\/\//.test(url)) {
    const path = await Image.getCachePathAsync(key).catch(() => null);
    if (path) {
      const image = await loadImage(
        path.startsWith("file:") ? path : "file://" + path,
      );
      if (image) return image;
    }
  }
  return loadImage(url);
}

export function loadSticker(url: string) {
  const key = imageKey(url);
  const cached = images.get(key);
  if (cached) {
    images.put(key, cached);
    return Promise.resolve(cached.image);
  }
  const current = pending.get(key);
  if (current) return current;
  const request = readSticker(url, key).then((image) => {
    // 로그아웃 전에 시작한 요청으로 캐시가 다시 채워지지 않게 한다.
    if (pending.get(key) === request) {
      pending.delete(key);
      if (image) images.put(key, { image });
    }
    return image;
  });
  pending.set(key, request);
  return request;
}

export function useStickerImages(urls: readonly string[]) {
  const key = JSON.stringify(urls);
  const [loaded, setLoaded] = useState(() => {
    const initial = new Map<string, SkImage | null>();
    for (const url of urls) {
      const cached = images.get(imageKey(url));
      if (cached) initial.set(url, cached.image);
    }
    return initial;
  });
  useEffect(() => {
    let active = true;
    const sources: string[] = JSON.parse(key);
    setLoaded((previous) => {
      if ([...previous.keys()].every((url) => sources.includes(url)))
        return previous;
      return new Map([...previous].filter(([url]) => sources.includes(url)));
    });
    for (const url of sources) {
      void loadSticker(url).then((image) => {
        if (active)
          setLoaded((previous) =>
            previous.get(url) === image
              ? previous
              : new Map(previous).set(url, image),
          );
      });
    }
    return () => {
      active = false;
    };
  }, [key]);
  return (url: string) => loaded.get(url);
}
