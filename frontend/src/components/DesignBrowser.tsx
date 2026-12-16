import {
  DESIGNS,
  DESIGN_LAYOUTS,
  type DesignFile,
  type DesignOrientation,
  type TicketTextValues,
} from "@mind-do/shared";
import { memo, useCallback, useState } from "react";
import {
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { BRAND_PRIMARY } from "../lib/brand-color";
import { ArchivePreview, createPreviewCache } from "./TicketRenderer";

const ink = "#282B33";
const muted = "#767A85";
const gap = 12;
const sidePadding = 20;

// 한 번 그린 칸은 작은 그림 한 장으로 남겨, 스크롤로 다시 보일 때 디자인 그림을 다시 읽고
// 합성하지 않는다. 다시 열어도 같은 사진이면 그대로 쓴다
const previews = createPreviewCache();
let previewPhotosKey = "";

type Props = {
  orientation: DesignOrientation;
  photos: string[];
  values: TicketTextValues;
  // AI가 추천한 디자인 (목록에서 "추천" 표시)
  recommendedIds: readonly string[];
  selectedId: string | null;
  onPick: (designId: string) => void;
  onClose: () => void;
};

// 초안 화면의 "디자인 전체 보기" (12/15). AI 추천 3개 말고도 같은 방향의 디자인 전체를
// 내 사진으로 미리 보고 고를 수 있다. 저장할 때 서버가 디자인 목록 기준으로 다시 검사한다
export default function DesignBrowser({
  orientation,
  photos,
  values,
  recommendedIds,
  selectedId,
  onPick,
  onClose,
}: Props) {
  const { width } = useWindowDimensions();
  // 열리는 동안 칸을 그리면 올라오는 화면이 끊긴다. 다 열린 뒤에 목록을 그린다
  const [shown, setShown] = useState(false);
  const photosKey = photos.join("|");
  if (photosKey !== previewPhotosKey) {
    previews.clear();
    previewPhotosKey = photosKey;
  }
  const designs = DESIGNS.filter(
    (design) => design.orientation === orientation,
  );
  const vertical = orientation === "vertical";
  // 가로형은 2열, 세로형은 3열. 화면에 보이는 것만 그려서 디자인이 많아도 가볍게 한다
  const columns = vertical ? 3 : 2;
  const cellWidth = Math.max(
    1,
    (width - sidePadding * 2 - gap * (columns - 1)) / columns,
  );
  const ticket = DESIGN_LAYOUTS[orientation].ticket;
  // 세로형도 눕히지 않고 세운 채로 보여 준다
  const cellHeight = (cellWidth * ticket.h) / ticket.w;

  const renderItem = useCallback(
    ({ item }: { item: DesignFile }) => (
      <DesignCell
        design={item}
        photos={photos}
        photosKey={photosKey}
        values={values}
        width={cellWidth}
        height={cellHeight}
        recommended={recommendedIds.includes(item.id)}
        selected={selectedId === item.id}
        onPick={onPick}
      />
    ),
    [
      photos,
      photosKey,
      values,
      cellWidth,
      cellHeight,
      recommendedIds,
      selectedId,
      onPick,
    ],
  );

  return (
    <Modal
      visible
      animationType="slide"
      onShow={() => setShown(true)}
      onRequestClose={onClose}
    >
      <SafeAreaView style={styles.screen}>
        <View style={styles.header}>
          <Text style={styles.title}>디자인 전체 보기</Text>
          <Text style={styles.count}>{designs.length}개</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="디자인 전체 보기 닫기"
            onPress={onClose}
            hitSlop={12}
            style={styles.close}
          >
            <Text style={styles.closeText}>닫기</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>
          내 사진이 들어간 모습이에요. 마음에 드는 디자인을 눌러 고르세요.
        </Text>
        {shown && (
          <FlatList
            key={columns}
            data={designs}
            keyExtractor={(design) => design.id}
            numColumns={columns}
            renderItem={renderItem}
            columnWrapperStyle={styles.row}
            contentContainerStyle={styles.list}
            // 여러 열 목록에서는 아래 숫자가 행 단위다. 처음 그릴 때만 디자인 그림을 읽고
            // 다 그린 칸은 작은 그림으로 바뀌어 가벼우므로, 앞뒤를 넉넉히 미리 그려 둔다
            initialNumToRender={vertical ? 2 : 5}
            maxToRenderPerBatch={2}
            windowSize={7}
            removeClippedSubviews
          />
        )}
      </SafeAreaView>
    </Modal>
  );
}

const DesignCell = memo(function DesignCell({
  design,
  photos,
  photosKey,
  values,
  width,
  height,
  recommended,
  selected,
  onPick,
}: {
  design: DesignFile;
  photos: string[];
  photosKey: string;
  values: TicketTextValues;
  width: number;
  height: number;
  recommended: boolean;
  selected: boolean;
  onPick: (designId: string) => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`디자인 ${design.name} 고르기`}
      accessibilityState={{ selected }}
      onPress={() => onPick(design.id)}
      style={[styles.cell, { width }]}
    >
      <View style={{ width, height }}>
        <ArchivePreview
          cache={previews}
          cacheKey={`${design.id}:${width}:${photosKey}:${JSON.stringify(values)}`}
          designId={design.id}
          photoUris={photos}
          width={width}
          values={values}
        />
      </View>
      {/* 테두리를 위에 겹쳐 그려서 티켓 너비를 줄이거나 오른쪽을 자르지 않는다 */}
      <View
        pointerEvents="none"
        style={[styles.frame, selected && styles.frameSelected]}
      />
      {recommended && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>AI 추천</Text>
        </View>
      )}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: sidePadding,
    paddingTop: 12,
    paddingBottom: 4,
  },
  title: { color: ink, fontSize: 18, fontWeight: "700" },
  count: { color: muted, fontSize: 14, flex: 1 },
  close: { paddingHorizontal: 4, paddingVertical: 6 },
  closeText: { color: BRAND_PRIMARY, fontSize: 15, fontWeight: "600" },
  hint: {
    color: muted,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: sidePadding,
    paddingBottom: 12,
  },
  list: { paddingHorizontal: sidePadding, paddingBottom: 32, gap },
  row: { gap },
  cell: { borderRadius: 8, overflow: "hidden" },
  frame: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
  },
  frameSelected: { borderColor: BRAND_PRIMARY },
  badge: {
    position: "absolute",
    top: 6,
    left: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: BRAND_PRIMARY,
  },
  badgeText: { color: "#FFFFFF", fontSize: 10, fontWeight: "700" },
});
