import type { MyTicket, StickerInkBounds } from "@mind-do/shared";
import { AlphaType, ColorType } from "@shopify/react-native-skia";
import { loadImage } from "./skia-image";

export async function readStickerInkBounds(
  uri: string,
): Promise<StickerInkBounds | undefined> {
  const image = await loadImage(uri);
  if (!image) return;
  try {
    const width = image.width();
    const height = image.height();
    const pixels = image.readPixels(0, 0, {
      width,
      height,
      alphaType: AlphaType.Unpremul,
      colorType: ColorType.RGBA_8888,
    });
    if (!pixels || pixels.length !== width * height * 4) return;

    let left = width;
    let top = height;
    let right = 0;
    let bottom = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (pixels[(y * width + x) * 4 + 3] === 0) continue;
        left = Math.min(left, x);
        top = Math.min(top, y);
        right = Math.max(right, x + 1);
        bottom = Math.max(bottom, y + 1);
      }
    }
    if (left >= right || top >= bottom) return;

    // TicketRenderer의 contain과 같은 정사각형 좌표로 바꾼다.
    const size = Math.max(width, height);
    const insetX = (size - width) / 2;
    const insetY = (size - height) / 2;
    return {
      left: (left + insetX) / size,
      top: (top + insetY) / size,
      right: (right + insetX) / size,
      bottom: (bottom + insetY) / size,
    };
  } catch {
    return undefined;
  } finally {
    image.dispose();
  }
}

export function stickerUrisFromImages(images: MyTicket["stickerImages"]) {
  return Object.fromEntries(
    images.map(({ stickerId, url }) => [stickerId, url]),
  );
}
