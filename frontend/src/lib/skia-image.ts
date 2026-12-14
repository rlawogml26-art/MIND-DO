import { loadData, Skia, type SkImage } from "@shopify/react-native-skia";

export function loadImage(source: string | number) {
  return Promise.resolve()
    .then(() =>
      loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data)),
    )
    .catch(() => null);
}

export function createImageCache<T extends { image: SkImage }>(limit: number) {
  const entries = new Map<string, T>();
  let bytes = 0;
  const size = (image: SkImage) => image.width() * image.height() * 4;
  function remove(key: string) {
    const entry = entries.get(key);
    if (!entry) return;
    bytes -= size(entry.image);
    entries.delete(key);
  }
  return {
    get: (key: string) => entries.get(key),
    put(key: string, entry: T) {
      if (size(entry.image) > limit) return;
      remove(key);
      entries.set(key, entry);
      bytes += size(entry.image);
      for (const oldest of entries.keys()) {
        if (bytes <= limit) break;
        remove(oldest);
      }
    },
    clear() {
      entries.clear();
      bytes = 0;
    },
  };
}
