import type { MyTicket } from "@mind-do/shared";

export function stickerUrisFromImages(images: MyTicket["stickerImages"]) {
  return Object.fromEntries(
    images.map(({ stickerId, url }) => [stickerId, url]),
  );
}
