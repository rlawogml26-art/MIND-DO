import {
  TICKET_STICKER_MAX,
  TICKET_STICKER_SCALE_DEFAULT,
  stickerGeometry,
  type TicketDesign,
} from "@mind-do/shared";
import { Image } from "expo-image";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { stickerSource } from "../lib/sticker-images";
import {
  cachedStickerCatalog,
  loadStickerCatalog,
  clearStickerCatalog,
} from "../lib/sticker-catalog";
import { checkStickerPermissions, getMe } from "../lib/api";
import { SafeAreaView } from "react-native-safe-area-context";
import VipSubscriptionActions from "./VipSubscriptionActions";
import {
  canUseSticker,
  confirmStickerPurchase,
  priceLabel,
  type StickerProduct,
} from "../lib/sticker-library";
import {
  stickerPack,
  stickerPackLabel,
  stickerPreviewBackground,
} from "../lib/sticker-packs";
import { readStickerInkBounds } from "../lib/ticket-stickers";

export type StickerDraft = NonNullable<TicketDesign["stickers"]>[number] & {
  previewUrl: string;
  name: string;
};

const categories = ["최근", "즐겨찾기", "소품", "캐릭터"] as const;
const characterPacks = new Set(["bold-emoticons-v1", "pixel-chat-v1"]);
const columns = 3;
const stickerIconSize = 16;
const lockColor = "#D1D5DB";
export const coralAccent = "#FF7868";
export const ticketTabBorderColor = "#E7E8EC";

export function TicketEditorTab({
  label,
  selected = false,
  disabled,
  onPress,
  style,
  coral = false,
  underlineSelected = false,
}: {
  label: string;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  coral?: boolean;
  underlineSelected?: boolean;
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
      {selected &&
        (!coral || underlineSelected) &&
        (coral ? (
          <View style={[styles.underline, styles.coralUnderlineTrack]}>
            <View style={styles.coralUnderlineBar} />
          </View>
        ) : (
          <View style={styles.underline} />
        ))}
    </Pressable>
  );
}

const TicketStickerEditor = memo(function TicketStickerEditor({
  stickerCount,
  recentIds,
  onAdd,
  disabled,
  scrollEnabled,
  onRowHeight,
  designPack = null,
}: {
  stickerCount: number;
  recentIds: number[];
  onAdd: (sticker: StickerDraft) => void;
  disabled: boolean;
  scrollEnabled: boolean;
  onRowHeight?: (height: number) => void;
  // 고른 디자인에 연결된 스티커 팩 (디자인 파일의 stickerPack, AGENTS.md "티켓 디자인")
  designPack?: string | null;
}) {
  const [categoriesHeight, setCategoriesHeight] = useState(34);
  const [filterHeight, setFilterHeight] = useState(0);
  const [rowHeight, setRowHeight] = useState(0);
  // 디자인에 연결된 팩이 있으면 그 팩이 있는 탭에서 시작한다
  const [category, setCategory] = useState<(typeof categories)[number]>(() =>
    designPack
      ? characterPacks.has(designPack)
        ? "캐릭터"
        : "소품"
      : recentIds.length > 0
        ? "최근"
        : "소품",
  );
  const [selectedPack, setSelectedPack] = useState<string | null>(null);
  const [products, setProducts] = useState<StickerProduct[] | undefined>(
    () => cachedStickerCatalog()?.items,
  );
  const [locked, setLocked] = useState<StickerProduct>();
  const [favorites, setFavorites] = useState<number[]>([]);
  const favoritesKey = useRef("");
  const saving = useRef(false);

  async function toggleFavorite(id: number) {
    if (saving.current || !favoritesKey.current) return;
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
    void Promise.all([loadStickerCatalog(), getMe()])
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
  const showFilters =
    (category === "소품" || category === "캐릭터") && packs.size > 0;
  const visible = selectedPack
    ? categoryProducts.filter(
        (product) => stickerPack(product) === selectedPack,
      )
    : categoryProducts;
  // 디자인에 연결된 팩의 스티커를 맨 앞에, 그다음 쓸 수 있는 스티커를 앞에 둔다
  const fromDesignPack = (product: StickerProduct) =>
    designPack !== null && stickerPack(product) === designPack;
  const sorted = [...visible].sort(
    (a, b) =>
      Number(fromDesignPack(b)) - Number(fromDesignPack(a)) ||
      Number(canUseSticker(b)) - Number(canUseSticker(a)),
  );
  const packChips = [...packs].sort(
    (a, b) => Number(b === designPack) - Number(a === designPack),
  );
  const rows = Array.from(
    { length: Math.ceil(visible.length / columns) },
    (_, index) => sorted.slice(index * columns, (index + 1) * columns),
  );

  useEffect(() => {
    if (!onRowHeight || !rowHeight) return;
    onRowHeight(
      categoriesHeight + 16 + (showFilters ? filterHeight : 0) + rowHeight,
    );
  }, [categoriesHeight, filterHeight, onRowHeight, rowHeight, showFilters]);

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
        clearStickerCatalog();
        setAttempt((value) => value + 1);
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
      <View
        style={styles.categories}
        onLayout={({ nativeEvent }) =>
          setCategoriesHeight(nativeEvent.layout.height)
        }
      >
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
        {showFilters && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
            onLayout={({ nativeEvent }) =>
              setFilterHeight(nativeEvent.layout.height)
            }
          >
            {[null, ...packChips].map((pack) => (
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
              <View
                key={row[0].id}
                style={styles.tileRow}
                onLayout={
                  rows[0] === row
                    ? ({ nativeEvent }) =>
                        setRowHeight(nativeEvent.layout.height)
                    : undefined
                }
              >
                {row.map((item) => (
                  <View key={item.id} style={styles.tileColumn}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={
                        item.name +
                        (canUseSticker(item)
                          ? " 스티커 추가"
                          : " 잠김, 이용 방법 보기")
                      }
                      disabled={
                        disabled ||
                        checking ||
                        (canUseSticker(item) &&
                          stickerCount >= TICKET_STICKER_MAX)
                      }
                      onPress={() =>
                        canUseSticker(item)
                          ? void addSticker(item)
                          : setLocked(item)
                      }
                      style={styles.tile}
                    >
                      <Image
                        source={stickerSource(item.previewUrl)}
                        cachePolicy="memory-disk"
                        contentFit="contain"
                        style={styles.sticker}
                      />
                      {!canUseSticker(item) && (
                        <View style={styles.lock} pointerEvents="none">
                          <View style={styles.lockShackle} />
                          <View style={styles.lockBody} />
                        </View>
                      )}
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
      {locked && (
        <StickerOffer
          item={locked}
          products={products ?? []}
          onClose={() => setLocked(undefined)}
          onChanged={() => {
            setLocked(undefined);
            setAttempt((value) => value + 1);
          }}
        />
      )}
    </View>
  );
});

export default TicketStickerEditor;

function StickerOffer({
  item,
  products,
  onClose,
  onChanged,
}: {
  item: StickerProduct;
  products: StickerProduct[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const [vip, setVip] = useState(false);
  const pack = stickerPack(item);
  const previews = [
    item,
    ...products.filter(
      (other) => pack && other.id !== item.id && stickerPack(other) === pack,
    ),
  ];
  const back = () => (vip ? setVip(false) : onClose());
  return (
    <Modal transparent animationType="slide" onRequestClose={back}>
      <View style={styles.overlay}>
        <Pressable
          accessibilityLabel="닫기"
          accessibilityRole="button"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <SafeAreaView edges={["bottom"]} style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.sheetBody}>
            <View style={styles.sheetHeader}>
              <Text style={styles.sheetTitle}>
                {vip
                  ? "MEMO:RE VIP"
                  : pack
                    ? stickerPackLabel(pack)
                    : item.name}
              </Text>
              <Pressable accessibilityRole="button" hitSlop={10} onPress={back}>
                <Text>{vip ? "이전" : "닫기"}</Text>
              </Pressable>
            </View>
            {vip ? (
              <>
                <Text>
                  구독 기간 동안 모든 VIP 스티커와 폰트를 사용할 수 있어요.
                </Text>
                <VipSubscriptionActions onSubscriptionChanged={onChanged} />
              </>
            ) : (
              <>
                <Text>스티커 {previews.length}개</Text>
                <ScrollView horizontal contentContainerStyle={styles.previews}>
                  {previews.map((product) => (
                    <Image
                      key={product.id}
                      source={stickerSource(product.previewUrl)}
                      cachePolicy="memory-disk"
                      contentFit="contain"
                      style={styles.preview}
                    />
                  ))}
                </ScrollView>
                {item.price > 0 && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.buy}
                    onPress={() => confirmStickerPurchase(item)}
                  >
                    <Text style={styles.buyLabel}>
                      {priceLabel(item.price)} 구매하기
                    </Text>
                  </Pressable>
                )}
                {item.vipIncluded && (
                  <Pressable
                    accessibilityRole="button"
                    style={styles.vipButton}
                    onPress={() => setVip(true)}
                  >
                    <Text style={styles.vipLabel}>VIP 알아보기</Text>
                  </Pressable>
                )}
              </>
            )}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

export function StickerPlacementHandles({
  stickers,
  width,
  height,
  selectedIndex,
  onSelect,
  onDragStart,
  onDragChange,
  onChange,
  zoomScale,
}: {
  stickers: StickerDraft[];
  width: number;
  height: number;
  selectedIndex: number | undefined;
  onSelect: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragChange: (dragging: boolean) => void;
  zoomScale: SharedValue<number>;
  onChange: (
    index: number,
    position: Pick<StickerDraft, "x" | "y"> | null,
  ) => void;
}) {
  return (
    <View pointerEvents="box-none" style={StyleSheet.absoluteFill}>
      {stickers.map((sticker, index) => {
        return (
          <StickerPlacementHandle
            key={index}
            sticker={sticker}
            index={index}
            width={width}
            height={height}
            selected={selectedIndex === index}
            zoomScale={zoomScale}
            onSelect={onSelect}
            onDragStart={onDragStart}
            onDragChange={onDragChange}
            onChange={onChange}
          />
        );
      })}
    </View>
  );
}

const StickerPlacementHandle = memo(function StickerPlacementHandle({
  sticker,
  index,
  width,
  height,
  selected,
  zoomScale,
  onSelect,
  onDragStart,
  onDragChange,
  onChange,
}: {
  sticker: StickerDraft;
  index: number;
  width: number;
  height: number;
  selected: boolean;
  zoomScale: SharedValue<number>;
  onSelect: (index: number) => void;
  onDragStart: (index: number) => void;
  onDragChange: (dragging: boolean) => void;
  onChange: (
    index: number,
    position: Pick<StickerDraft, "x" | "y"> | null,
  ) => void;
}) {
  const { size, x, y, travelX, travelY } = stickerGeometry(
    width,
    height,
    sticker,
  );
  const startX = useSharedValue(sticker.x);
  const startY = useSharedValue(sticker.y);
  const positionX = useSharedValue(sticker.x);
  const positionY = useSharedValue(sticker.y);
  const originX = x - sticker.x * travelX;
  const originY = y - sticker.y * travelY;
  const gesture = useMemo(() => {
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(2)
      .hitSlop({ top: 20, right: 20, bottom: 20, left: 20 })
      .onStart(() => {
        startX.value = sticker.x;
        startY.value = sticker.y;
        positionX.value = sticker.x;
        positionY.value = sticker.y;
        scheduleOnRN(onDragStart, index);
      })
      .onUpdate((event) => {
        const scale = Math.max(1, zoomScale.value);
        positionX.value = Math.max(
          0,
          Math.min(
            1,
            travelX > 0
              ? startX.value + event.translationX / (travelX * scale)
              : startX.value,
          ),
        );
        positionY.value = Math.max(
          0,
          Math.min(
            1,
            travelY > 0
              ? startY.value + event.translationY / (travelY * scale)
              : startY.value,
          ),
        );
      })
      .onEnd(() => {
        scheduleOnRN(onChange, index, {
          x: positionX.value,
          y: positionY.value,
        });
      })
      .onFinalize(() => {
        scheduleOnRN(onDragChange, false);
      });
    const tap = Gesture.Tap()
      .maxDuration(300)
      .onEnd(() => scheduleOnRN(onSelect, index));
    return Gesture.Race(pan, tap);
  }, [
    index,
    onDragStart,
    onChange,
    onDragChange,
    onSelect,
    positionX,
    positionY,
    startX,
    startY,
    sticker.x,
    sticker.y,
    travelX,
    travelY,
    zoomScale,
  ]);
  const animatedStyle = useAnimatedStyle(() => ({
    left: originX + positionX.value * travelX,
    top: originY + positionY.value * travelY,
  }));

  return (
    <GestureDetector gesture={gesture}>
      <Animated.View
        collapsable={false}
        accessible
        accessibilityLabel={`${sticker.name} 스티커`}
        accessibilityState={{ selected }}
        style={[
          styles.placement,
          { left: x, top: y, width: size, height: size },
          animatedStyle,
        ]}
      >
        <View
          pointerEvents="none"
          style={[
            styles.placementFace,
            { transform: [{ rotate: `${sticker.rotation}deg` }] },
            selected && styles.selected,
          ]}
        >
          <Image
            source={stickerSource(sticker.previewUrl)}
            cachePolicy="memory-disk"
            contentFit="contain"
            style={StyleSheet.absoluteFill}
          />
        </View>
        {selected && (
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
      </Animated.View>
    </GestureDetector>
  );
});

const styles = StyleSheet.create({
  lock: {
    position: "absolute",
    top: 6,
    right: 9,
    width: stickerIconSize,
    height: stickerIconSize,
    alignItems: "center",
    justifyContent: "center",
  },
  lockShackle: {
    width: 8,
    height: 5,
    borderWidth: 1.3,
    borderBottomWidth: 0,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    borderColor: lockColor,
  },
  lockBody: {
    width: 12,
    height: 9,
    borderWidth: 1.3,
    borderRadius: 2,
    borderColor: lockColor,
  },
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "#10182866",
  },
  sheet: {
    maxHeight: "85%",
    backgroundColor: "white",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  sheetBody: { padding: 22, gap: 12 },
  sheetHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  sheetTitle: { flex: 1, fontWeight: "700", fontSize: 18, color: "#282B33" },
  previews: { gap: 8, paddingVertical: 6 },
  preview: {
    width: 84,
    height: 84,
    borderRadius: 14,
    backgroundColor: stickerPreviewBackground,
  },
  buy: {
    backgroundColor: "#0750ED",
    borderRadius: 16,
    padding: 16,
    alignItems: "center",
  },
  buyLabel: { color: "white", fontWeight: "600" },
  vipButton: {
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: "#C6D6FF",
    alignItems: "center",
  },
  vipLabel: { color: "#0750ED", fontWeight: "600" },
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
  coralUnderlineTrack: {
    left: 0,
    right: 0,
    backgroundColor: "transparent",
    alignItems: "center",
  },
  coralUnderlineBar: {
    width: 34,
    height: 3,
    borderRadius: 1.5,
    backgroundColor: coralAccent,
  },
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
  placementFace: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 4,
  },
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
