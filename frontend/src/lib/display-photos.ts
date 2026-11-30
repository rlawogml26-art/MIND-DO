import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useEffect, useState } from "react";

import { imageSize } from "./photo-upload";

// 화면에서 티켓을 그릴 때 쓰는 사진 사본의 긴 변·화질 (업로드·AI 분석에는 쓰지 않는다).
// 원본(4000×3000 등)을 그대로 풀면 장당 약 48MB라, 티켓이 여러 장 뜨는 초안·일괄 보기 화면에서 앱이 느려진다 (11/30)
const DISPLAY_PHOTO_MAX_SIDE = 1280;
const DISPLAY_PHOTO_QUALITY = 0.85;

// 같은 사진을 여러 티켓이 그려도 줄이는 작업은 앱이 켜져 있는 동안 한 번만 한다
const cache = new Map<string, Promise<string>>();

// 기기 안의 사진만 줄인다. 서버 사진(Presigned URL)은 manipulator가 받지 않아 그대로 쓴다
const isLocal = (uri: string) => /^(file|content|ph|assets-library):/.test(uri);

async function shrink(uri: string): Promise<string> {
  const { width, height } = await imageSize(uri);
  if (Math.max(width, height) <= DISPLAY_PHOTO_MAX_SIDE) return uri;
  const context = ImageManipulator.manipulate(uri);
  context.resize(
    width >= height
      ? { width: DISPLAY_PHOTO_MAX_SIDE }
      : { height: DISPLAY_PHOTO_MAX_SIDE },
  );
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: DISPLAY_PHOTO_QUALITY,
  });
  return saved.uri;
}

export function displayPhotoUri(uri: string): Promise<string> {
  if (!isLocal(uri)) return Promise.resolve(uri);
  let pending = cache.get(uri);
  if (!pending) {
    // 줄이기에 실패하면 원본으로라도 그린다
    pending = shrink(uri).catch(() => uri);
    cache.set(uri, pending);
  }
  return pending;
}

// 사진 사본이 준비되기 전에는 null을 돌려준다 (그 사이 원본을 풀지 않게)
export function useDisplayPhotos(uris: readonly string[]): (string | null)[] {
  const key = uris.join("\n");
  const [ready, setReady] = useState<{ key: string; uris: string[] }>({
    key: "",
    uris: [],
  });
  useEffect(() => {
    const list = key ? key.split("\n") : [];
    let alive = true;
    void Promise.all(list.map(displayPhotoUri)).then((shown) => {
      if (alive) setReady({ key, uris: shown });
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return ready.key === key ? ready.uris : uris.map(() => null);
}
