import {
  TICKET_STICKER_MAX,
  TICKET_STICKER_SCALE_DEFAULT,
  stickerGeometry,
  type TicketDesign,
} from "@mind-do/shared";
import { Image } from "expo-image";
import { memo, useEffect, useRef, useState } from "react";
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
import AsyncStorage from "@react-native-async-storage/async-storage";
import { checkStickerPermissions, getMe, getStickerProducts } from "../lib/api";
import {
  stickerPack,
  stickerPackLabel,
  stickerPreviewBackground,
} from "../lib/sticker-packs";
import { readStickerInkBounds } from "../lib/ticket-stickers";

type StickerProduct = Awaited<
  ReturnType<typeof getStickerProducts>
>["items"][number];
export type StickerDraft = NonNullable<TicketDesign["stickers"]>[number] & {
  previewUrl: string;
  name: string;
};

const categories = ["최근", "즐겨찾기", "소품", "캐릭터"] as const;
const characterPacks = new Set(["bold-emoticons-v1", "pixel-chat-v1"]);
const columns = 3;
const stickerIconSize = 16;
export const coralAccent = "#FF7868";
export const ticketTabBorderColor = "#E7E8EC";

export function TicketEditorTab({
  label,
  selected = false,
  disabled,
  onPress,
  style,
  coral = false,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  coral?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.tab, coral && styles.coralTab, style]}
    >
      <Text
        style={[
          styles.tabLabel,
          selected && (coral ? styles.coralTabSelected : styles.tabActiveLabel),
        ]}
      >
        {label}
      </Text>
      {selected && !coral && <View style={styles.underline} />}
    </Pressable>
  );
}

const TicketStickerEditor = memo(function TicketStickerEditor({
  stickerCount,
  recentIds,
  onAdd,
  disabled,
  scrollEnabled,
}: {
  stickerCount: number;
  recentIds: number[];
  onAdd: (sticker: StickerDraft) => void;
  disabled: boolean;
  scrollEnabled: boolean;
}) {
  const [category, setCategory] = useState<(typeof categories)[number]>(() =>
    recentIds.length > 0 ? "최근" : "소품",
  );
  const [selectedPack, setSelectedPack] = useState<string | null>(null);
  const [products, setProducts] = useState<StickerProduct[]>();
  const [favorites, setFavorites] = useState<number[]>([]);
  const favoritesKey = useRef("");
  const saving = useRef(false);

  async function toggleFavorite(id: number) {
    if (saving.current) return;
    saving.current = true;
    const next = favorites.includes(id)
      ? favorites.filter((value) => value !== id)
      : [id, ...favorites];
    try {
      await AsyncStorage.setItem(favoritesKey.current, JSON.stringify(next));
      if (mounted.current) setFavorites(next);
    } catch {
      Alert.alert("즐겨찾기를 저장하지 못했어요.");
    } finally {
      saving.current = false;
    }
  }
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
    void Promise.all([getStickerProducts(), getMe()])
      .then(async ([{ items }, { userId }]) => {
        const key = "sticker-favorites:" + userId;
        const saved: unknown = JSON.parse(
          (await AsyncStorage.getItem(key)) ?? "[]",
        );
        if (!active) return;
        favoritesKey.current = key;
        setFavorites(
          Array.isArray(saved)
            ? [...new Set<number>(saved.filter(Number.isSafeInteger))]
            : [],
        );
        setProducts(items);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const orderedIds =
    category === "최근"
      ? recentIds
      : category === "즐겨찾기"
        ? favorites
        : null;
  const categoryProducts = orderedIds
    ? orderedIds.flatMap(
        (id) => products?.filter((item) => item.id === id) ?? [],
      )
    : (products?.filter((product) => {
        const pack = stickerPack(product);
        const character = pack !== null && characterPacks.has(pack);
        return category === "캐릭터" ? character : !character;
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
      stickerCount >= TICKET_STICKER_MAX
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
      const inkBounds = await readStickerInkBounds(product.previewUrl);
      if (!mounted.current) return;
      onAdd({
        stickerId: product.id,
        name: product.name,
        previewUrl: product.previewUrl,
        x: 0.5,
        y: 0.5,
        scale: TICKET_STICKER_SCALE_DEFAULT,
        rotation: 0,
        inkBounds,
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
            coral
            selected={category === item}
            onPress={() => {
              setCategory(item);
              setSelectedPack(null);
            }}
          />
        ))}
      </View>
      <ScrollView
        key={category}
        style={styles.stickerList}
        contentContainerStyle={styles.stickerListContent}
        scrollEnabled={scrollEnabled}
      >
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
                  {pack ? stickerPackLabel(pack) : "전체"}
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
                        stickerCount >= TICKET_STICKER_MAX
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
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{
                        checked: favorites.includes(item.id),
                      }}
                      accessibilityLabel={item.name + " 즐겨찾기"}
                      onPress={() => void toggleFavorite(item.id)}
                      style={styles.favorite}
                    >
                      <Text style={styles.star} allowFontScaling={false}>
                        {favorites.includes(item.id) ? "★" : "☆"}
                      </Text>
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
              : category === "즐겨찾기"
                ? "스티커 왼쪽 위의 별을 눌러 즐겨찾기에 추가해 보세요."
                : "이 분류에 등록된 스티커가 없어요."}
          </Text>
        )}
      </ScrollView>
    </View>
  );
});

export default TicketStickerEditor;

export function StickerPlacementHandles({
  stickers,
  width,
  height,
  selectedIndex,
  onSelect,
  onDragChange,
  onChange,
}: {
  stickers: StickerDraft[];
  width: number;
  height: number;
  selectedIndex: number | undefined;
  onSelect: (index: number) => void;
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
        const { size, x, y, travelX, travelY } = stickerGeometry(
          width,
          height,
          sticker,
        );
        return (
          <View
            key={index}
            accessible
            accessibilityLabel={`${sticker.name} 스티커`}
            accessibilityState={{ selected: selectedIndex === index }}
            accessibilityActions={[
              { name: "activate" },
              { name: "delete", label: "스티커 삭제" },
            ]}
            onAccessibilityAction={({ nativeEvent }) => {
              if (nativeEvent.actionName === "activate") onSelect(index);
              if (nativeEvent.actionName === "delete") onChange(index, null);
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
              onSelect(index);
            }}
            onResponderMove={({ nativeEvent }) => {
              const start = drag.current;
              if (!start) return;
              onChange(index, {
                x: Math.max(
                  0,
                  Math.min(
                    1,
                    travelX > 0
                      ? start.x + (nativeEvent.pageX - start.pageX) / travelX
                      : start.x,
                  ),
                ),
                y: Math.max(
                  0,
                  Math.min(
                    1,
                    travelY > 0
                      ? start.y + (nativeEvent.pageY - start.pageY) / travelY
                      : start.y,
                  ),
                ),
              });
            }}
            onResponderRelease={endDrag}
            onResponderTerminate={endDrag}
            style={[
              styles.placement,
              selectedIndex === index && styles.selected,
              {
                left: x,
                top: y,
                width: size,
                height: size,
                transform: [{ rotate: `${sticker.rotation}deg` }],
              },
            ]}
          >
            {selectedIndex === index && (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="스티커 삭제"
                hitSlop={8}
                onPress={() => onChange(index, null)}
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
  coralTab: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: 4,
  },
  coralTabSelected: { color: coralAccent, fontWeight: "700" },
  underline: {
    height: 3,
    borderRadius: 1.5,
    backgroundColor: coralAccent,
    position: "absolute",
    bottom: 0,
    left: 12,
    right: 12,
  },
  catalog: { flex: 1, gap: 16 },
  stickerList: { flex: 1 },
  stickerListContent: { gap: 16 },
  categories: {
    flexDirection: "row",
    borderWidth: 1,
    borderColor: ticketTabBorderColor,
    borderRadius: 12,
  },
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
  favorite: {
    position: "absolute",
    left: 5,
    top: 0,
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 6,
  },
  star: { fontSize: stickerIconSize, lineHeight: 20, color: "#FFDA59" },
  tile: {
    backgroundColor: stickerPreviewBackground,
    paddingTop: 24,
    paddingBottom: 4,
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
