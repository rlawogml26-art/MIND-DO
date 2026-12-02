import { TICKET_STICKER_MAX, type TicketDesign } from "@mind-do/shared";
import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { checkStickerPermissions, getStickerProducts } from "../lib/api";

type StickerProduct = Awaited<
  ReturnType<typeof getStickerProducts>
>["items"][number];
export type StickerDraft = NonNullable<TicketDesign["stickers"]>[number] & {
  previewUrl: string;
  name: string;
};

const categories = ["최근", "소품", "캐릭터", "VIP"] as const;
const characterPacks = new Set(["bold-emoticons-v1", "pixel-chat-v1"]);
const packLabels = new Map([
  ["chrome-celestial-v1", "크롬 셀레스티얼"],
  ["gothic-crystal-v1", "고딕 크리스털"],
  ["marker-doodles-pink-v1", "핑크 마커 두들"],
  ["pastel-jelly-v1", "파스텔 젤리"],
  ["pixel-chat-v1", "픽셀 챗"],
  ["retro-tech-frames-v1", "레트로 테크 프레임"],
]);
const columns = 3;

function stickerPack(product: StickerProduct) {
  const separator = product.name.indexOf("/");
  return separator > 0 ? product.name.slice(0, separator) : null;
}

export function TicketEditorTab({
  label,
  selected = false,
  disabled,
  onPress,
  style,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.tab, style]}
    >
      <Text style={[styles.tabLabel, selected && styles.tabActiveLabel]}>
        {label}
      </Text>
      {selected && <View style={styles.underline} />}
    </Pressable>
  );
}

export default function TicketStickerEditor({
  stickers,
  recentIds,
  onAdd,
  disabled,
}: {
  stickers: StickerDraft[];
  recentIds: number[];
  onAdd: (sticker: StickerDraft) => void;
  disabled: boolean;
}) {
  const [category, setCategory] = useState<(typeof categories)[number]>(() =>
    recentIds.length > 0 ? "최근" : "소품",
  );
  const [selectedPack, setSelectedPack] = useState<string | null>(null);
  const [products, setProducts] = useState<StickerProduct[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [checking, setChecking] = useState(false);
  const mounted = useRef(false);
  const checkingPermission = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    void getStickerProducts()
      .then(({ items }) => {
        if (active) setProducts(items);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const categoryProducts =
    category === "최근"
      ? recentIds.flatMap(
          (id) => products?.filter((product) => product.id === id) ?? [],
        )
      : (products?.filter((product) => {
          if (category === "VIP") return product.vipIncluded;
          const pack = stickerPack(product);
          const character = pack !== null && characterPacks.has(pack);
          return (
            !product.vipIncluded &&
            (category === "캐릭터" ? character : !character)
          );
        }) ?? []);
  const packs = new Set(categoryProducts.map(stickerPack));
  packs.delete(null);
  const visible = selectedPack
    ? categoryProducts.filter(
        (product) => stickerPack(product) === selectedPack,
      )
    : categoryProducts;
  const rows = Array.from(
    { length: Math.ceil(visible.length / columns) },
    (_, index) => visible.slice(index * columns, (index + 1) * columns),
  );

  async function addSticker(product: StickerProduct) {
    if (
      disabled ||
      checkingPermission.current ||
      stickers.length >= TICKET_STICKER_MAX
    )
      return;
    checkingPermission.current = true;
    setChecking(true);
    try {
      const permission = await checkStickerPermissions([product.id]);
      if (!mounted.current) return;
      if (!permission.allowed) {
        Alert.alert("이 스티커를 사용할 수 없어요.");
        return;
      }
      onAdd({
        stickerId: product.id,
        name: product.name,
        previewUrl: product.previewUrl,
        x: 0.5,
        y: 0.5,
        scale: 0.25,
        rotation: 0,
      });
    } catch {
      if (mounted.current) Alert.alert("스티커 사용 권한을 확인하지 못했어요.");
    } finally {
      checkingPermission.current = false;
      if (mounted.current) setChecking(false);
    }
  }

  return (
    <View style={styles.catalog}>
      <View style={styles.categories}>
        {categories.map((item) => (
          <TicketEditorTab
            key={item}
            label={item}
            selected={category === item}
            onPress={() => {
              setCategory(item);
              setSelectedPack(null);
            }}
          />
        ))}
      </View>
      {(category === "소품" || category === "캐릭터") && packs.size > 0 && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filters}
        >
          {[null, ...packs].map((pack) => (
            <Pressable
              key={pack ?? "all"}
              accessibilityRole="button"
              accessibilityState={{ selected: selectedPack === pack }}
              onPress={() => setSelectedPack(pack)}
              style={[
                styles.filter,
                selectedPack === pack && styles.filterActive,
              ]}
            >
              <Text
                style={[
                  styles.filterLabel,
                  selectedPack === pack && styles.tabActiveLabel,
                ]}
              >
                {pack
                  ? (packLabels.get(pack) ??
                    pack.replace(/-v\d+$/, "").replaceAll("-", " "))
                  : "전체"}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      )}
      {failed ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            setFailed(false);
            setAttempt((count) => count + 1);
          }}
        >
          <Text style={styles.message}>스티커를 다시 불러오기</Text>
        </Pressable>
      ) : !products ? (
        <ActivityIndicator
          accessibilityLabel="스티커를 불러오는 중"
          color="#0750ED"
        />
      ) : visible.length ? (
        <View style={styles.tiles}>
          {rows.map((row) => (
            <View key={row[0].id} style={styles.tileRow}>
              {row.map((item) => (
                <View key={item.id} style={styles.tileColumn}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${item.name} 스티커 추가`}
                    disabled={
                      disabled ||
                      checking ||
                      stickers.length >= TICKET_STICKER_MAX
                    }
                    onPress={() => void addSticker(item)}
                    style={styles.tile}
                  >
                    <Image
                      source={item.previewUrl}
                      cachePolicy="memory"
                      contentFit="contain"
                      style={styles.sticker}
                    />
                  </Pressable>
                </View>
              ))}
            </View>
          ))}
        </View>
      ) : (
        <Text style={styles.message}>
          {category === "최근"
            ? "최근에 사용한 스티커가 없어요."
            : "이 분류에 등록된 스티커가 없어요."}
        </Text>
      )}
    </View>
  );
}

export function StickerPlacementHandles({
  stickers,
  width,
  height,
  onDragChange,
  onChange,
}: {
  stickers: StickerDraft[];
  width: number;
  height: number;
  onDragChange: (dragging: boolean) => void;
  onChange: (
    index: number,
    position: Pick<StickerDraft, "x" | "y"> | null,
  ) => void;
}) {
  const drag = useRef<{
    pageX: number;
    pageY: number;
    x: number;
    y: number;
  } | null>(null);
  const [active, setActive] = useState<number>();

  useEffect(() => {
    return () => {
      if (drag.current) onDragChange(false);
    };
  }, [onDragChange]);

  const endDrag = () => {
    drag.current = null;
    onDragChange(false);
  };

  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {stickers.map((sticker, index) => {
        const size = Math.min(width, height) * sticker.scale;
        const travelX = width - size;
        const travelY = height - size;
        return (
          <View
            key={index}
            accessible
            accessibilityLabel={`${sticker.name} 스티커`}
            accessibilityActions={[{ name: "delete", label: "스티커 삭제" }]}
            onAccessibilityAction={() => {
              onChange(index, null);
              setActive(undefined);
            }}
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={({ nativeEvent }) => {
              drag.current = {
                pageX: nativeEvent.pageX,
                pageY: nativeEvent.pageY,
                x: sticker.x,
                y: sticker.y,
              };
              onDragChange(true);
              setActive(index);
            }}
            onResponderMove={({ nativeEvent }) => {
              const start = drag.current;
              if (!start) return;
              onChange(index, {
                x: Math.max(
                  0,
                  Math.min(
                    1,
                    start.x + (nativeEvent.pageX - start.pageX) / travelX,
                  ),
                ),
                y: Math.max(
                  0,
                  Math.min(
                    1,
                    start.y + (nativeEvent.pageY - start.pageY) / travelY,
                  ),
                ),
              });
            }}
            onResponderRelease={endDrag}
            onResponderTerminate={endDrag}
            style={[
              styles.placement,
              active === index && styles.selected,
              {
                left: sticker.x * travelX,
                top: sticker.y * travelY,
                width: size,
                height: size,
              },
            ]}
          >
            {active === index && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="스티커 삭제"
                hitSlop={8}
                onPress={() => {
                  onChange(index, null);
                  setActive(undefined);
                }}
                style={styles.remove}
              >
                <Text style={styles.removeText}>×</Text>
              </Pressable>
            )}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  tab: {
    minWidth: 56,
    height: 34,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 16,
    color: "#767A85",
  },
  tabActiveLabel: { color: "#282B33" },
  underline: {
    height: 3,
    borderRadius: 1.5,
    backgroundColor: "#FF7868",
    position: "absolute",
    bottom: 0,
    left: 12,
    right: 12,
  },
  catalog: { gap: 16 },
  categories: { flexDirection: "row", gap: 12 },
  filters: { flexDirection: "row", gap: 8 },
  filter: {
    minHeight: 36,
    paddingHorizontal: 12,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#E7E8EC",
    borderRadius: 18,
  },
  filterActive: { backgroundColor: "#FFF1EF", borderColor: "#FF7868" },
  filterLabel: { color: "#767A85", fontSize: 12, fontWeight: "500" },
  tiles: {
    rowGap: 10,
    width: "100%",
    maxWidth: 342,
    alignSelf: "center",
  },
  tileRow: { flexDirection: "row" },
  tileColumn: {
    width: `${100 / columns}%`,
    alignItems: "center",
    paddingHorizontal: 5,
  },
  tile: {
    width: "100%",
    maxWidth: 100,
    aspectRatio: 1,
    borderRadius: 16,
    overflow: "hidden",
  },
  sticker: { width: "100%", height: "100%" },
  message: {
    color: "#767A85",
    fontSize: 12,
    paddingHorizontal: 12,
    minHeight: 40,
  },
  placement: { position: "absolute", borderRadius: 4 },
  selected: { borderColor: "#0750ED", borderWidth: 1 },
  remove: {
    position: "absolute",
    right: -7,
    top: -7,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  removeText: { color: "#282B33", fontSize: 16, lineHeight: 18 },
});
