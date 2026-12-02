import { loadData, Skia } from "@shopify/react-native-skia";

export function loadImage(source: string | number) {
  return Promise.resolve()
    .then(() =>
      loadData(source, (data) => Skia.Image.MakeImageFromEncoded(data)),
    )
    .catch(() => null);
}
