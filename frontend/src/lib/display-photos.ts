import { Image as ExpoImage } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { useEffect, useState } from "react";

import { imageSize } from "./photo-upload";

// 화면에서 티켓을 그릴 때 쓰는 사진 사본의 긴 변·화질 (업로드·AI 분석에는 쓰지 않는다).
// 원본(4000×3000 등)을 그대로 풀면 장당 약 48MB라, 티켓이 여러 장 뜨는 초안·일괄 보기·보관함 화면에서
// 앱이 느려지거나 메모리가 모자라 꺼진다 (11/30)
const DISPLAY_PHOTO_MAX_SIDE = 1280;
const DISPLAY_PHOTO_QUALITY = 0.85;
// 보관함처럼 티켓이 한꺼번에 뜰 때 사진을 동시에 너무 많이 풀지 않도록 한 번에 줄이는 개수
const MAX_PARALLEL = 2;

// 같은 사진을 여러 티켓이 그려도 줄이는 작업은 앱이 켜져 있는 동안 한 번만 한다
const cache = new Map<string, Promise<string>>();

const isLocal = (uri: string) => /^(file|content|ph|assets-library):/.test(uri);
const isRemote = (uri: string) => /^https?:\/\//.test(uri);
// 서버 사진 주소(Presigned URL)는 받을 때마다 서명(쿼리)이 바뀌므로 경로만으로 같은 사진인지 본다
const cacheKey = (uri: string) => (isRemote(uri) ? uri.split("?")[0] : uri);

let running = 0;
const waiting: (() => void)[] = [];
async function limited<T>(job: () => Promise<T>): Promise<T> {
  if (running >= MAX_PARALLEL)
    await new Promise<void>((resolve) => waiting.push(resolve));
  running += 1;
  try {
    return await job();
  } finally {
    running -= 1;
    waiting.shift()?.();
  }
}

async function save(context: ReturnType<typeof ImageManipulator.manipulate>) {
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: DISPLAY_PHOTO_QUALITY,
  });
  return saved.uri;
}

async function shrinkLocal(uri: string): Promise<string> {
  const { width, height } = await imageSize(uri);
  if (Math.max(width, height) <= DISPLAY_PHOTO_MAX_SIDE) return uri;
  const context = ImageManipulator.manipulate(uri);
  context.resize(
    width >= height
      ? { width: DISPLAY_PHOTO_MAX_SIDE }
      : { height: DISPLAY_PHOTO_MAX_SIDE },
  );
  return save(context);
}

// manipulator는 서버 주소를 직접 받지 않는다. expo-image가 내려받으면서 줄여 푼 이미지를 넘겨 파일로 저장한다
async function shrinkRemote(uri: string): Promise<string> {
  const ref = await ExpoImage.loadAsync(uri, {
    maxWidth: DISPLAY_PHOTO_MAX_SIDE,
    maxHeight: DISPLAY_PHOTO_MAX_SIDE,
  });
  return save(ImageManipulator.manipulate(ref));
}

export function displayPhotoUri(uri: string): Promise<string> {
  if (!isLocal(uri) && !isRemote(uri)) return Promise.resolve(uri);
  const key = cacheKey(uri);
  let pending = cache.get(key);
  if (!pending) {
    pending = limited(() =>
      isRemote(uri) ? shrinkRemote(uri) : shrinkLocal(uri),
    ).catch(() => {
      // 실패한 결과를 기억하면 다음에 다시 시도하지 못하므로 지운다. 이번에는 원본으로라도 그린다
      cache.delete(key);
      return uri;
    });
    cache.set(key, pending);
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
