import { Alert } from "react-native";
import type { getStickerProducts } from "./api";
import { stickerPack, stickerPackLabel } from "./sticker-packs";

export type StickerProduct = Awaited<
  ReturnType<typeof getStickerProducts>
>["items"][number];

export function canUseSticker(product: StickerProduct) {
  return product.isOwned || (product.price === 0 && !product.vipIncluded);
}

const stickerPrice = new Intl.NumberFormat("ko-KR", {
  style: "currency",
  currency: "KRW",
});
export const priceLabel = (price: number) =>
  price === 0 ? "무료" : stickerPrice.format(price);

export function confirmStickerPurchase(product: StickerProduct) {
  const pack = stickerPack(product);
  const name = pack ? stickerPackLabel(pack) + " 스티커 팩" : product.name;
  Alert.alert("결제 확인", name + "\n결제 금액 " + priceLabel(product.price), [
    { text: "취소", style: "cancel" },
    {
      text: "결제하기",
      onPress: () =>
        Alert.alert("구매", name + " 결제 기능을 준비하고 있어요."),
    },
  ]);
}
