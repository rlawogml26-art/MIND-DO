import {
  DESIGNS,
  DESIGN_LAYOUTS,
  type DesignFile,
  type DesignOrientation,
  type TicketTextValues,
} from "@mind-do/shared";
import { memo, useCallback } from "react";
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
import TicketRenderer from "./TicketRenderer";

const ink = "#282B33";
const muted = "#767A85";
const gap = 12;
const sidePadding = 20;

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
        values={values}
        width={cellWidth}
        height={cellHeight}
        recommended={recommendedIds.includes(item.id)}
        selected={selectedId === item.id}
        onPick={onPick}
      />
    ),
    [photos, values, cellWidth, cellHeight, recommendedIds, selectedId, onPick],
  );

  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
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
        <FlatList
          key={columns}
          data={designs}
          keyExtractor={(design) => design.id}
          numColumns={columns}
          renderItem={renderItem}
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.list}
          // 여러 열 목록에서는 아래 숫자가 행 단위다. 칸마다 배경·장식 그림을 따로 읽어서
          // 한꺼번에 많이 그리면 메모리가 커진다
          initialNumToRender={vertical ? 2 : 5}
          maxToRenderPerBatch={2}
          windowSize={3}
          removeClippedSubviews
        />
      </SafeAreaView>
    </Modal>
  );
}

const DesignCell = memo(function DesignCell({
  design,
  photos,
  values,
  width,
  height,
  recommended,
  selected,
  onPick,
}: {
  design: DesignFile;
  photos: string[];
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
        <TicketRenderer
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
