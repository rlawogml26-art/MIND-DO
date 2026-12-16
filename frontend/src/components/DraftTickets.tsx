import { Canvas, Path } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import type { TicketTextValues } from "@mind-do/shared";
import { getSharedTicketDetail } from "../lib/api";
import {
  restoreDraft,
  type SavedDraft,
  type RestoredDraft,
} from "../lib/ticket-drafts";
import { groupTicketPath } from "./BottomNavigation";
import TicketRenderer from "./TicketRenderer";
import { BRAND_PRIMARY } from "../lib/brand-color";
import { useCanvasResumeKey } from "../hooks/use-canvas-resume-key";

export function DraftButton({
  count,
  onPress,
}: {
  count: number;
  onPress: () => void;
}) {
  const resumeKey = useCanvasResumeKey();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`임시저장 티켓 ${count}개`}
      style={styles.button}
      onPress={onPress}
    >
      <Canvas key={resumeKey} style={{ width: 24, height: 24 }}>
        <Path
          path={groupTicketPath}
          style="stroke"
          strokeWidth={1.6}
          strokeCap="round"
          color={ink}
        />
      </Canvas>
      {count > 0 && (
        <View style={styles.badge}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.count}>
            {count}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

type Entry = { draft: SavedDraft; groupName: string };
type Props = {
  userId: number;
  width: number;
  onOpen: (id: number) => void;
  selectionMode: boolean;
  selectedIds: number[];
  onToggleSelection: (id: number) => void;
};
type Preview = { ticket: RestoredDraft; values: TicketTextValues };

async function preview(userId: number, draft: SavedDraft): Promise<Preview> {
  const detail = await getSharedTicketDetail(draft.sharedTicketId);
  const slot = detail.slots.find(
    (item) => item.userId === userId && item.isCurrentMember,
  );
  if (detail.groupId !== draft.groupId || !slot || slot.ticket)
    throw new Error("Draft unavailable");
  return {
    ticket: await restoreDraft(userId, draft),
    values: {
      title: detail.title,
      date: detail.ticketDate,
      groupName: detail.groupName,
      participants: detail.slots.map((item) => item.name),
    },
  };
}

function DraftCard({
  entry,
  userId,
  width,
  onOpen,
  selectionMode,
  selectedIds,
  onToggleSelection,
}: Props & { entry: Entry }) {
  const { draft, groupName } = entry;
  const selected = selectedIds.includes(draft.sharedTicketId);
  const [item, setItem] = useState<Preview | null>();
  useEffect(() => {
    let active = true;
    void preview(userId, draft).then(
      (result) => {
        if (active) setItem(result);
      },
      () => {
        if (active) setItem(null);
      },
    );
    return () => {
      active = false;
    };
  }, [draft, userId]);
  return (
    <View style={[styles.card, { width }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          selectionMode
            ? `${groupName} ${draft.date} 임시저장 ${selected ? "선택됨" : "선택"}`
            : `${groupName} ${draft.date} 임시저장 이어서 만들기`
        }
        accessibilityState={selectionMode ? { selected } : undefined}
        onPress={() =>
          selectionMode
            ? onToggleSelection(draft.sharedTicketId)
            : onOpen(draft.sharedTicketId)
        }
        style={({ pressed }) => [{ opacity: pressed ? 0.7 : 1 }]}
      >
        <View style={[styles.row, styles.groupRow]}>
          <Text style={styles.name} numberOfLines={1}>
            {groupName}
          </Text>
          {selectionMode && (
            <View style={[styles.check, selected && styles.checkSelected]}>
              {selected && <Text style={styles.checkmark}>✓</Text>}
            </View>
          )}
        </View>
        <View style={styles.ticket}>
          {item ? (
            <TicketRenderer
              width={width}
              lieDown
              showPhotoLoading
              designId={item.ticket.selected.design.designId}
              photoUris={item.ticket.photos}
              stickers={item.ticket.stickers}
              values={item.values}
            />
          ) : item === null ? (
            <Text style={styles.date}>미리보기를 불러오지 못했어요</Text>
          ) : (
            <ActivityIndicator color={BRAND_PRIMARY} />
          )}
        </View>
        <View style={styles.footer}>
          <Text style={styles.date}>
            {draft.stage === "memo" ? "뒷면 메모" : "앞면 꾸미기"}
          </Text>
          <Text style={styles.resume}>이어서 만들기 ›</Text>
        </View>
      </Pressable>
    </View>
  );
}

export default function DraftTickets({
  entries,
  ...props
}: Props & { entries: Entry[] }) {
  return (
    <FlatList
      data={entries}
      keyExtractor={({ draft }) =>
        [props.userId, draft.sharedTicketId, draft.revision].join("-")
      }
      contentContainerStyle={styles.list}
      showsVerticalScrollIndicator={false}
      renderItem={({ item }) => <DraftCard {...props} entry={item} />}
      ListEmptyComponent={
        <Text style={styles.empty}>임시저장한 티켓이 없어요.</Text>
      }
    />
  );
}

const ink = "#282B33";
const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    marginRight: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: 0,
    right: -3,
    minWidth: 18,
    maxWidth: 32,
    height: 18,
    paddingHorizontal: 3,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: "#FFFFFF",
    backgroundColor: BRAND_PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  count: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: "700",
    color: "#FFFFFF",
    textAlign: "center",
  },

  list: { flexGrow: 1, paddingBottom: 36 },
  card: {
    alignSelf: "center",
    gap: 8,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "#DDE1E8",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  groupRow: { marginBottom: 8 },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 8,
    paddingHorizontal: 2,
    minHeight: 36,
  },
  ticket: {
    width: "100%",
    aspectRatio: 2.5,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F4F6FA",
    borderRadius: 10,
    overflow: "hidden",
  },
  name: { fontSize: 17, fontWeight: "600", color: ink, flexShrink: 1 },
  date: { fontSize: 13, color: "#686F7E" },
  resume: { fontSize: 14, fontWeight: "600", color: BRAND_PRIMARY },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: "#A8AFBC",
    alignItems: "center",
    justifyContent: "center",
  },
  checkSelected: { backgroundColor: BRAND_PRIMARY, borderColor: BRAND_PRIMARY },
  checkmark: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
  },
  empty: { textAlign: "center", paddingVertical: 72, color: "#686F7E" },
});
