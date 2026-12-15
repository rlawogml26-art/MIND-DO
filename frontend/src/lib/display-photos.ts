import { Directory, File, Paths } from "expo-file-system";
import { Image as ExpoImage } from "expo-image";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import type { SkImage } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";

import { imageSize } from "./photo-upload";
import { createImageCache, loadImage } from "./skia-image";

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

// 서버 사진의 줄인 사본은 기기 캐시 폴더에도 남겨, 앱을 다시 켜도 내려받지 않고 바로 그린다 (12/1).
// 저장하는 건 사진 파일이고 링크가 아니다. 어떤 사진을 보여 줄지는 매번 서버 응답이 정한다.
// 사본의 크기·화질을 바꾸면 이름이 바뀌어 예전 사본을 쓰지 않는다
const DISK_CACHE_VERSION = `v1-${DISPLAY_PHOTO_MAX_SIDE}-${DISPLAY_PHOTO_QUALITY}`;
const diskCacheDir = () => new Directory(Paths.cache, "display-photos");

// 경로를 파일 이름으로 쓸 수 있게 짧은 해시로 바꾼다 (cyrb53, 53비트라 겹칠 일이 사실상 없다)
function hashKey(key: string) {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < key.length; i++) {
    const ch = key.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507);
  h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507);
  h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const diskCacheFile = (key: string) =>
  new File(diskCacheDir(), `${DISK_CACHE_VERSION}-${hashKey(key)}.jpg`);

// 줄인 사본을 화면에 그릴 수 있게 푼 그림. 초안 미리보기·후보처럼 같은 사진을 여러 티켓이 동시에 그릴 때
// 티켓마다 따로 풀면(4개 × 4장 = 16번) 앱이 멈칫해서 한 번 푼 그림을 같이 쓴다. 1280px 사본 약 6.5MB씩
const PHOTO_IMAGE_CACHE_BYTES = 48 * 1024 * 1024;
const photoImages = createImageCache<{ image: SkImage }>(
  PHOTO_IMAGE_CACHE_BYTES,
);
const pendingPhotoImages = new Map<string, Promise<SkImage | null>>();
// 로그아웃(캐시 비우기)할 때마다 바뀐다
let cacheSession = 0;

export function cachedPhotoImage(uri: string) {
  return photoImages.get(uri)?.image;
}

export function loadPhotoImage(uri: string): Promise<SkImage | null> {
  const cached = photoImages.get(uri);
  if (cached) return Promise.resolve(cached.image);
  const pending = pendingPhotoImages.get(uri);
  if (pending) return pending;
  const loading = loadImage(uri).then((image) => {
    if (pendingPhotoImages.get(uri) === loading) {
      pendingPhotoImages.delete(uri);
      if (image) photoImages.put(uri, { image });
    }
    return image;
  });
  pendingPhotoImages.set(uri, loading);
  return loading;
}

// 사진을 고른 직후(AI를 기다리는 동안) 줄인 사본과 푼 그림을 미리 만들어, 초안이 오면 바로 그리게 한다
export function prepareDisplayPhotos(uris: readonly string[]) {
  const session = cacheSession;
  for (const uri of uris) {
    void displayPhotoUri(uri).then((shown) => {
      // 준비하는 사이 로그아웃했으면 앞 사람 사진을 캐시에 다시 넣지 않는다
      if (session === cacheSession) void loadPhotoImage(shown);
    });
  }
}

// 로그아웃할 때 지운다. 같은 기기에서 다른 계정으로 들어와도 앞 사람 사진 파일이 남지 않게
export function clearDisplayPhotoCache() {
  cache.clear();
  photoImages.clear();
  pendingPhotoImages.clear();
  cacheSession += 1;
  try {
    const dir = diskCacheDir();
    if (dir.exists) dir.delete();
  } catch {
    // 지우지 못해도 기기 캐시 폴더라 OS가 정리한다
  }
}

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
  const target = diskCacheFile(cacheKey(uri));
  if (target.exists && target.size > 0) return target.uri;

  const ref = await ExpoImage.loadAsync(uri, {
    maxWidth: DISPLAY_PHOTO_MAX_SIDE,
    maxHeight: DISPLAY_PHOTO_MAX_SIDE,
  });
  const saved = await save(ImageManipulator.manipulate(ref));
  try {
    diskCacheDir().create({ intermediates: true, idempotent: true });
    await new File(saved).move(target, { overwrite: true });
    return target.uri;
  } catch {
    // 캐시에 못 남겨도 이번에는 방금 줄인 사본으로 그린다
    return saved;
  }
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
