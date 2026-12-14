import {
  SLOT_STATUS_COMPLETED,
  SLOT_STATUS_EMPTY,
  type MyTicket,
  type SharedTicketSummary,
} from "@mind-do/shared";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useMyTickets } from "../hooks/use-my-tickets";
import {
  deletePersonalTicket,
  getGroupSharedTickets,
  getSharedTicketDetail,
} from "../lib/api";
import TicketRenderer from "./TicketRenderer";
import { stickerUrisFromImages } from "../lib/ticket-stickers";
import TicketFlipPreview, {
  PersonalPhotoTicket,
  TicketPortraitModal,
} from "./TicketFlipPreview";

import logo from "../../assets/memo-re-wordmark-transparent.png";

const colors = {
  canvas: "#FFFFFF",
  surface: "#FFFFFF",
  primary: "#303CB5",
  secondary: "#78819A",
  accent: "#EC806F",
  soft: "#DCE5F7",
  text: "#252B45",
  overlay: "rgba(28, 30, 44, 0.48)",
};

const weekdays = ["일", "월", "화", "수", "목", "금", "토"];
const homeTicketSlotWidth = 68;
const ticketDetailHeaderHeight = 54;
const ticketDetailMetaHeight = 36;
const ticketDetailInset = 18;

type BottomTab = "home" | "group" | "store" | "my";
function BottomNavigation({
  activeTab,
  onSelect,
}: {
  activeTab: BottomTab;
  onSelect: (tab: BottomTab) => void;
}) {
  return (
    <View style={bottomNavStyles.outer}>
      <View style={bottomNavStyles.bar}>
        {(
          [
            { key: "home", label: "홈" },
            { key: "group", label: "그룹" },
            { key: "store", label: "스토어" },
            { key: "my", label: "마이" },
          ] as const
        ).map((tab) => (
          <Pressable
            key={tab.key}
            accessibilityRole="button"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected: activeTab === tab.key }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [
              bottomNavStyles.item,
              pressed && bottomNavStyles.pressed,
            ]}
          >
            <BottomNavIcon tab={tab.key} />
            <Text
              style={[
                bottomNavStyles.label,
                activeTab === tab.key && bottomNavStyles.activeLabel,
              ]}
            >
              {tab.label}
            </Text>
            <View
              style={[
                bottomNavStyles.activeIndicator,
                activeTab !== tab.key && bottomNavStyles.indicatorHidden,
              ]}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}
function BottomNavIcon({ tab }: { tab: BottomTab }) {
  return (
    <View style={bottomNavStyles.icon}>
      {tab === "home" && (
        <>
          <View style={bottomNavStyles.homeRoof} />
          <View style={bottomNavStyles.homeBody}>
            <View style={bottomNavStyles.homeDoor} />
          </View>
        </>
      )}
      {tab === "group" && (
        <View style={bottomNavStyles.ticketIcon}>
          <View style={bottomNavStyles.ticketHoleLeft} />
          <View style={bottomNavStyles.ticketLine} />
          <View style={bottomNavStyles.ticketHoleRight} />
        </View>
      )}
      {tab === "store" && (
        <>
          <View style={bottomNavStyles.storeRoof}>
            <View style={bottomNavStyles.storeStripe} />
            <View style={bottomNavStyles.storeStripe} />
          </View>
          <View style={bottomNavStyles.storeBody}>
            <View style={bottomNavStyles.storeDoor} />
          </View>
        </>
      )}
      {tab === "my" && (
        <>
          <View style={bottomNavStyles.personHead} />
          <View style={bottomNavStyles.personBody} />
        </>
      )}
    </View>
  );
}
const bottomNavStyles = StyleSheet.create({
  outer: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 4,
    backgroundColor: "#FFFFFF",
  },
  bar: {
    height: 68,
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    shadowColor: "#282B33",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 6,
    elevation: 2,
  },
  item: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    borderRadius: 18,
  },
  pressed: { opacity: 0.65 },
  label: { color: "#767A85", fontSize: 11, lineHeight: 14, fontWeight: "500" },
  activeLabel: { color: "#0750ED", fontWeight: "700" },
  activeIndicator: {
    position: "absolute",
    bottom: 4,
    width: 18,
    height: 2,
    borderRadius: 2,
    backgroundColor: "#FF7868",
  },
  indicatorHidden: { opacity: 0 },
  icon: {
    width: 30,
    height: 24,
    alignItems: "center",
    justifyContent: "center",
  },
  homeRoof: {
    position: "absolute",
    top: 3,
    width: 11,
    height: 11,
    borderTopWidth: 1.8,
    borderLeftWidth: 1.8,
    borderColor: "#767A85",
    transform: [{ rotate: "45deg" }],
  },
  homeBody: {
    position: "absolute",
    bottom: 3,
    width: 14,
    height: 11,
    borderWidth: 1.8,
    borderTopWidth: 0,
    borderColor: "#767A85",
    borderBottomLeftRadius: 2,
    borderBottomRightRadius: 2,
    alignItems: "center",
    justifyContent: "flex-end",
  },
  homeDoor: {
    width: 3,
    height: 6,
    borderWidth: 1.3,
    borderBottomWidth: 0,
    borderColor: "#767A85",
  },
  ticketIcon: {
    width: 28,
    height: 18,
    borderWidth: 2,
    borderColor: "#767A85",
    borderRadius: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  ticketLine: {
    width: 0,
    height: 11,
    borderLeftWidth: 1.4,
    borderStyle: "dashed",
    borderColor: "#767A85",
  },
  ticketHoleLeft: {
    position: "absolute",
    left: -3,
    top: 5,
    width: 6,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  ticketHoleRight: {
    position: "absolute",
    right: -3,
    top: 5,
    width: 6,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#FFFFFF",
  },
  storeRoof: {
    position: "absolute",
    top: 3,
    width: 17,
    height: 6,
    borderWidth: 1.7,
    borderColor: "#767A85",
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
    flexDirection: "row",
    justifyContent: "space-evenly",
  },
  storeStripe: { width: 1, height: 5, backgroundColor: "#767A85" },
  storeBody: {
    position: "absolute",
    bottom: 3,
    width: 15,
    height: 10,
    borderWidth: 1.7,
    borderTopWidth: 0,
    borderColor: "#767A85",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  storeDoor: {
    width: 4,
    height: 6,
    borderWidth: 1.3,
    borderBottomWidth: 0,
    borderColor: "#767A85",
  },
  personHead: {
    position: "absolute",
    top: 2,
    width: 7,
    height: 7,
    borderWidth: 1.7,
    borderColor: "#767A85",
    borderRadius: 4,
  },
  personBody: {
    position: "absolute",
    bottom: 2,
    width: 15,
    height: 9,
    borderWidth: 1.7,
    borderBottomWidth: 0,
    borderColor: "#767A85",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
});

type HomeScreenProps = {
  isActive: boolean;
  issuedTickets?: { date: string };
  currentUserId: number;
  groups: readonly { id: string; name: string; isDefault: boolean }[];
  onOpenGroupSlot: (
    groupId: string,
    date: string,
    sharedTicketId: number | null,
  ) => void;
  onOpenStore: () => void;
  onOpenMy: () => void;
  onOpenGroup: () => void;
  onLogout?: () => void;
};
function currentMonth() {
  const today = new Date();
  return new Date(today.getFullYear(), today.getMonth(), 1);
}

// UTC 날짜 대신 사용자의 기기 날짜를 사용합니다.
function todayDateKey() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, "0");
  const day = String(today.getDate()).padStart(2, "0");
  return `${today.getFullYear()}-${month}-${day}`;
}

function formattedDate(date: string) {
  return date.replace(/-/g, ".");
}

function dateTitle(date: string) {
  const parts = date.split(/[-.]/);
  return `${Number(parts[1] ?? 0)}월 ${Number(parts[2] ?? 0)}일`;
}

function dateLongTitle(date: string) {
  const [year, month, day] = date.split(/[-.]/).map(Number);
  const weekday = [
    "일요일",
    "월요일",
    "화요일",
    "수요일",
    "목요일",
    "금요일",
    "토요일",
  ][new Date(year, month - 1, day).getDay()];
  return `${dateTitle(date)} ${weekday}`;
}

type HomeGroupTicket = {
  sharedTicketId: number;
  ticket: MyTicket;
  values: {
    title: string | null;
    date: string;
    groupName: string;
    participants: string[];
  };
};

// 공동 쪽에는 사진과 스티커가 보이지 않는다. 서명 링크만 바뀌면 기존 그림을 유지한다.
const HomeTicketStub = memo(
  function HomeTicketStub({ item }: { item: HomeGroupTicket }) {
    const design = item.ticket.design;
    if (!design) return null;
    return (
      <TicketRenderer
        designId={design.designId}
        photoUris={item.ticket.photos.map((photo) => photo.url)}
        values={item.values}
        width={homeTicketSlotWidth}
        part="stub"
        lieDown
      />
    );
  },
  ({ item: a }, { item: b }) =>
    a.sharedTicketId === b.sharedTicketId &&
    a.ticket.design?.designId === b.ticket.design?.designId &&
    a.ticket.photos.length === b.ticket.photos.length &&
    JSON.stringify(a.values) === JSON.stringify(b.values),
);

export default function HomeScreen({
  isActive,
  issuedTickets,
  currentUserId,
  groups,
  onOpenGroupSlot,
  onOpenMy,
  onOpenGroup,
  onOpenStore,
}: HomeScreenProps) {
  const [monthDate, setMonthDate] = useState(currentMonth);
  const [selectedDate, setSelectedDate] = useState(todayDateKey);
  const selectedMonth = selectedDate.slice(0, 7);
  const monthScope = `${currentUserId}:${selectedMonth}`;
  const dateScope = `${currentUserId}:${selectedDate}`;
  const [sharedTicketList, setSharedTicketList] = useState<{
    scope: string;
    byGroup: Record<string, SharedTicketSummary[]>;
  }>();
  const sharedTicketsByGroup = useMemo(
    () =>
      sharedTicketList?.scope === monthScope ? sharedTicketList.byGroup : {},
    [sharedTicketList, monthScope],
  );
  const [sharedTicketsFailed, setSharedTicketsFailed] = useState(false);
  const [sharedTicketsLoading, setSharedTicketsLoading] = useState(
    groups.length > 0,
  );
  const [sharedTicketsRetry, setSharedTicketsRetry] = useState(0);
  const orderedGroups = useMemo(
    () => [...groups].sort((a, b) => Number(b.isDefault) - Number(a.isDefault)),
    [groups],
  );
  // 그룹 목록을 새로 받아도 조회 대상이 같으면 월별 요청을 반복하지 않는다.
  const groupIds = orderedGroups
    .map(({ id }) => id)
    .sort()
    .join(",");
  useEffect(() => {
    if (!isActive) return;
    const ids = groupIds ? groupIds.split(",") : [];
    let active = true;
    setSharedTicketsFailed(false);
    setSharedTicketsLoading(ids.length > 0);
    void Promise.allSettled(
      ids.map(async (id) => {
        const { sharedTickets } = await getGroupSharedTickets(
          Number(id),
          selectedMonth,
        );
        return [id, sharedTickets] as const;
      }),
    ).then((results) => {
      if (!active) return;
      setSharedTicketList({
        scope: monthScope,
        byGroup: Object.fromEntries(
          results.flatMap((result) =>
            result.status === "fulfilled" ? [result.value] : [],
          ),
        ),
      });
      setSharedTicketsFailed(
        results.some((result) => result.status === "rejected"),
      );
      setSharedTicketsLoading(false);
    });
    return () => {
      active = false;
    };
  }, [isActive, groupIds, selectedMonth, monthScope, sharedTicketsRetry]);
  const [showAllTickets, setShowAllTickets] = useState(false);
  const [previewTicket, setPreviewTicket] = useState<HomeGroupTicket | null>(
    null,
  );
  const [ticketExpanded, setTicketExpanded] = useState(false);
  useEffect(() => {
    if (!issuedTickets) return;
    const { date } = issuedTickets;
    setSelectedDate(date);
    setMonthDate(
      new Date(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, 1),
    );
    setPreviewTicket(null);
    setTicketExpanded(false);
    setShowAllTickets(true);
  }, [issuedTickets]);
  const [ownGroupTickets, setOwnGroupTickets] = useState<{
    scope: string;
    bySharedTicketId: Record<number, HomeGroupTicket | null>;
  }>();
  const [detailFailed, setDetailFailed] = useState(false);
  const [detailRetry, setDetailRetry] = useState(0);
  const completedIds = orderedGroups
    .flatMap(({ id }) => {
      const summary = sharedTicketsByGroup[id]?.find(
        (entry) => entry.ticketDate === selectedDate,
      );
      return summary?.myStatus === SLOT_STATUS_COMPLETED
        ? [summary.sharedTicketId]
        : [];
    })
    .sort((a, b) => a - b)
    .join(",");
  useEffect(() => {
    if (!isActive) return;
    let active = true;
    setDetailFailed(false);
    const lookups = completedIds ? completedIds.split(",").map(Number) : [];
    void Promise.allSettled(
      lookups.map(async (sharedTicketId) => {
        const detail = await getSharedTicketDetail(sharedTicketId);
        const ownSlot = detail.slots.find(
          (slot) => slot.userId === currentUserId,
        );
        const ticket = ownSlot?.ticket;
        return [
          sharedTicketId,
          ticket
            ? {
                sharedTicketId,
                ticket: { ...ticket, visitDate: detail.ticketDate },
                values: {
                  title: detail.title,
                  date: detail.ticketDate,
                  groupName: detail.groupName,
                  participants: detail.slots.map((slot) => slot.name),
                },
              }
            : null,
        ] as const;
      }),
    ).then((results) => {
      if (!active) return;
      setOwnGroupTickets({
        scope: dateScope,
        bySharedTicketId: Object.fromEntries(
          results.flatMap((result) =>
            result.status === "fulfilled" ? [result.value] : [],
          ),
        ),
      });
      setDetailFailed(results.some((result) => result.status === "rejected"));
    });
    return () => {
      active = false;
    };
  }, [isActive, completedIds, currentUserId, dateScope, detailRetry]);

  function ownTicketFor(summary?: SharedTicketSummary) {
    if (
      ownGroupTickets?.scope !== dateScope ||
      summary?.myStatus !== SLOT_STATUS_COMPLETED
    ) {
      return undefined;
    }
    return ownGroupTickets.bySharedTicketId[summary.sharedTicketId];
  }
  const {
    tickets,
    loading: listLoading,
    failed: ticketLoadFailed,
    reload,
  } = useMyTickets(isActive);
  const groupTicketPage = previewTicket?.ticket;
  const [ticketActionPending, setTicketActionPending] = useState(false);
  const [ticketMenuOpen, setTicketMenuOpen] = useState(false);
  useEffect(() => {
    if (!ticketMenuOpen) return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setTicketMenuOpen(false);
        return true;
      },
    );
    return () => subscription.remove();
  }, [ticketMenuOpen]);
  const ticketSnapshot = useRef<(() => Promise<Uint8Array | null>) | null>(
    null,
  );
  const ticketCaptureView = useRef<View>(null);
  const ticketPhotosLoaded = useRef(false);
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const previewWidth = Math.min(screenWidth - 48, 390);
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const lastDay = new Date(year, month + 1, 0).getDate();
  const daysPerWeek = weekdays.length;
  const weeks = Array.from(
    { length: Math.ceil((firstDay + lastDay) / daysPerWeek) },
    (_, weekIndex) =>
      Array.from({ length: daysPerWeek }, (_, dayIndex) => {
        const day = weekIndex * daysPerWeek + dayIndex - firstDay + 1;
        return day >= 1 && day <= lastDay ? day : null;
      }),
  );
  const calendarHeight = Math.round(screenHeight * 0.51);
  const calendarDayCellHeight = Math.max(
    42,
    Math.floor((calendarHeight - 90) / weeks.length),
  );

  const markedDates = useMemo(
    () => new Set(tickets.map((ticket) => ticket.visitDate)),
    [tickets],
  );
  const recordCount = tickets.length;

  const openCalendarDate = (date: string) => {
    if (date > todayDateKey()) return;
    setSelectedDate(date);
    setShowAllTickets(false);
  };
  const todayKey = todayDateKey();

  function changeMonth(amount: number) {
    setMonthDate(
      (previous) =>
        new Date(previous.getFullYear(), previous.getMonth() + amount, 1),
    );
  }

  function confirmTicketDeletion(ticket: MyTicket) {
    setTicketMenuOpen(false);
    Alert.alert("티켓을 삭제할까요?", "내 보관함과 그룹에서 티켓이 삭제돼요.", [
      { text: "취소", style: "cancel" },
      {
        text: "삭제",
        style: "destructive",
        onPress: () => void removeTicket(ticket.ticketId),
      },
    ]);
  }

  async function removeTicket(ticketId: number) {
    setTicketActionPending(true);
    try {
      await deletePersonalTicket(ticketId);
      const sharedTicketId = previewTicket?.sharedTicketId;
      setSharedTicketList(
        (list) =>
          list && {
            ...list,
            byGroup: Object.fromEntries(
              Object.entries(list.byGroup).map(([groupId, entries]) => [
                groupId,
                entries.map((entry) =>
                  entry.sharedTicketId === sharedTicketId
                    ? { ...entry, myStatus: SLOT_STATUS_EMPTY }
                    : entry,
                ),
              ]),
            ),
          },
      );
      setPreviewTicket(null);
      reload();
      setSharedTicketsRetry((value) => value + 1);
    } catch {
      Alert.alert("티켓을 삭제하지 못했어요.", "다시 시도해 주세요.");
    } finally {
      setTicketActionPending(false);
    }
  }

  async function saveTicketImage(ticket: MyTicket) {
    if (Platform.OS !== "android" && Platform.OS !== "ios") {
      Alert.alert("모바일 앱에서 티켓 이미지를 저장할 수 있어요.");
      return;
    }
    setTicketActionPending(true);
    let cleanup: (() => void) | undefined;
    try {
      const { requestPermissionsAsync, saveToLibraryAsync } =
        await import("expo-media-library/legacy");
      // Android 11부터 앱이 만든 이미지를 갤러리에 추가할 때 읽기 권한이 필요 없다.
      if (Platform.OS === "ios" || Number(Platform.Version) < 30) {
        const { granted } = await requestPermissionsAsync(true, ["photo"]);
        if (!granted) {
          Alert.alert("사진 저장 권한을 허용해 주세요.");
          return;
        }
      }
      let imageUri: string;
      if (ticketSnapshot.current) {
        const bytes = await ticketSnapshot.current();
        if (!bytes) {
          Alert.alert("티켓 이미지가 아직 준비되지 않았어요.");
          return;
        }
        const { File, Paths } = await import("expo-file-system");
        const file = new File(
          Paths.cache,
          `memore-ticket-${ticket.ticketId}-${Date.now()}.png`,
        );
        cleanup = () => {
          if (file.exists) file.delete();
        };
        file.create();
        file.write(bytes);
        imageUri = file.uri;
      } else {
        if (
          !ticketCaptureView.current ||
          (ticket.photos.length > 0 && !ticketPhotosLoaded.current)
        ) {
          Alert.alert("티켓 이미지가 아직 준비되지 않았어요.");
          return;
        }
        const { captureRef, releaseCapture } =
          await import("react-native-view-shot");
        const uri = await captureRef(ticketCaptureView, { format: "png" });
        cleanup = () => releaseCapture(uri);
        imageUri = uri;
      }
      await saveToLibraryAsync(imageUri);
      Alert.alert("티켓 이미지를 갤러리에 저장했어요.");
    } catch {
      Alert.alert("티켓 이미지를 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setTicketActionPending(false);
      cleanup?.();
    }
  }

  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <View style={styles.page}>
        {groupTicketPage && previewTicket ? (
          <View style={styles.groupTicketPage}>
            <View style={styles.groupTicketHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="전체 보기로 돌아가기"
                disabled={ticketActionPending}
                onPress={() => setPreviewTicket(null)}
                style={styles.groupTicketBackButton}
              >
                <Text style={styles.fullListBackIcon}>‹</Text>
              </Pressable>
              <Text style={styles.groupTicketHeaderTitle}>내 티켓</Text>
              <View style={styles.groupTicketHeaderSpacer} />
            </View>
            <View style={styles.groupTicketMeta}>
              <Text style={styles.groupTicketDate}>
                {formattedDate(groupTicketPage.visitDate)}
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="내 티켓 메뉴"
                accessibilityState={{ expanded: ticketMenuOpen }}
                disabled={ticketActionPending}
                hitSlop={4}
                onPress={() => setTicketMenuOpen(true)}
                style={styles.ticketMenuTrigger}
              >
                <Text style={styles.groupTicketMenu}>•••</Text>
              </Pressable>
            </View>
            <View style={styles.groupTicketPreviewArea}>
              <TicketFlipPreview
                ticket={groupTicketPage}
                values={previewTicket.values}
                width={previewWidth}
                showingBack={false}
                opensPortrait
                onPress={() => {
                  if (!ticketActionPending) setTicketExpanded(true);
                }}
                snapshotRef={ticketSnapshot}
                captureViewRef={ticketCaptureView}
                onCaptureReady={(ready) => {
                  ticketPhotosLoaded.current = ready;
                }}
              />
            </View>
            {ticketExpanded && (
              <TicketPortraitModal
                ticket={groupTicketPage}
                values={previewTicket.values}
                onClose={() => setTicketExpanded(false)}
              />
            )}
            {ticketMenuOpen && (
              <View
                accessibilityViewIsModal
                style={[StyleSheet.absoluteFill, styles.ticketMenuLayer]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="내 티켓 메뉴 닫기"
                  style={StyleSheet.absoluteFill}
                  onPress={() => setTicketMenuOpen(false)}
                />
                <View style={styles.ticketActionMenu}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      setTicketMenuOpen(false);
                      void saveTicketImage(groupTicketPage);
                    }}
                    style={({ pressed }) => [
                      styles.ticketActionRow,
                      pressed && styles.ticketActionPressed,
                    ]}
                  >
                    <Text style={styles.ticketActionLabel}>이미지 저장</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => confirmTicketDeletion(groupTicketPage)}
                    style={({ pressed }) => [
                      styles.ticketActionRow,
                      pressed && styles.ticketActionPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.ticketActionLabel,
                        styles.ticketDeleteLabel,
                      ]}
                    >
                      삭제
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </View>
        ) : showAllTickets ? (
          <View style={styles.fullListPage}>
            <View style={styles.fullListHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="나의 기록으로 돌아가기"
                onPress={() => setShowAllTickets(false)}
                style={styles.fullListBackButton}
              >
                <Text style={styles.fullListBackIcon}>‹</Text>
              </Pressable>
              <Text style={styles.fullListDate}>{dateTitle(selectedDate)}</Text>
            </View>
            <ScrollView
              contentContainerStyle={styles.fullListContent}
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.fullListTitle}>오늘의 티켓</Text>
              {orderedGroups.map((group) => {
                const entries = sharedTicketsByGroup[group.id];
                const summary = entries?.find(
                  (entry) => entry.ticketDate === selectedDate,
                );
                const ownTicket = ownTicketFor(summary);
                const waitingForDetail =
                  summary?.myStatus === SLOT_STATUS_COMPLETED &&
                  ownTicket === undefined;
                const width = Math.min(screenWidth - 32, 390);
                return (
                  <View key={group.id} style={styles.fullGroupSection}>
                    <Text style={styles.fullListSectionLabel}>
                      {group.name}
                    </Text>
                    {ownTicket ? (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel={`${group.name} 내 티켓 보기`}
                        onPress={() => {
                          ticketPhotosLoaded.current = false;
                          setPreviewTicket(ownTicket);
                        }}
                      >
                        {ownTicket.ticket.design ? (
                          <TicketRenderer
                            designId={ownTicket.ticket.design.designId}
                            stickers={ownTicket.ticket.design.stickers}
                            stickerUris={stickerUrisFromImages(
                              ownTicket.ticket.stickerImages,
                            )}
                            photoUris={ownTicket.ticket.photos.map(
                              (photo) => photo.url,
                            )}
                            values={ownTicket.values}
                            width={width}
                            lieDown
                            showPhotoLoading
                          />
                        ) : (
                          <PersonalPhotoTicket
                            ticket={ownTicket.ticket}
                            width={width}
                          />
                        )}
                      </Pressable>
                    ) : (!entries || waitingForDetail) &&
                      (sharedTicketsLoading ||
                        (waitingForDetail && !detailFailed)) ? (
                      <ActivityIndicator
                        accessibilityLabel="티켓을 불러오는 중이에요."
                        color={colors.primary}
                      />
                    ) : !entries || waitingForDetail ? (
                      <Text style={styles.emptyTickets}>
                        티켓을 불러오지 못했어요.
                      </Text>
                    ) : (
                      <View style={styles.batchEmptyTicket}>
                        <Text style={styles.batchEmptyPlus}>+</Text>
                        <Text style={styles.batchEmptyText}>
                          이 날에 만든 내 티켓이 없어요.
                        </Text>
                      </View>
                    )}
                  </View>
                );
              })}
              {(sharedTicketsFailed || detailFailed) && (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (sharedTicketsFailed)
                      setSharedTicketsRetry((value) => value + 1);
                    else setDetailRetry((value) => value + 1);
                  }}
                >
                  <Text style={styles.emptyTickets}>
                    티켓 불러오기 다시 시도
                  </Text>
                </Pressable>
              )}
            </ScrollView>
            <BottomNavigation
              activeTab="home"
              onSelect={(tab) => {
                if (tab === "home") setShowAllTickets(false);
                else if (tab === "group") onOpenGroup();
                else if (tab === "my") onOpenMy();
                else onOpenStore();
              }}
            />
          </View>
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.content}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.header}>
                <Image
                  source={logo}
                  resizeMode="contain"
                  accessibilityLabel="MEMO:RE"
                  style={styles.logo}
                />
              </View>
              <View style={styles.recordsHeading}>
                <Text accessibilityRole="header" style={styles.recordsTitle}>
                  나의 기록
                </Text>
                <Text style={styles.recordsCount}>{recordCount}장</Text>
              </View>
              <View style={[styles.calendar, { minHeight: calendarHeight }]}>
                <View style={styles.calendarHeader}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="이전 달"
                    onPress={() => changeMonth(-1)}
                    style={styles.monthButton}
                  >
                    <Text style={styles.arrow}>‹</Text>
                  </Pressable>
                  <Text accessibilityRole="header" style={styles.monthTitle}>
                    {year}.{String(month + 1).padStart(2, "0")}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="다음 달"
                    onPress={() => changeMonth(1)}
                    style={styles.monthButton}
                  >
                    <Text style={styles.arrow}>›</Text>
                  </Pressable>
                </View>
                <View style={styles.weekdays}>
                  {weekdays.map((day) => (
                    <Text key={day} style={styles.weekday}>
                      {day}
                    </Text>
                  ))}
                </View>
                {weeks.map((week, weekIndex) => (
                  <View
                    key={`${year}-${month}-${weekIndex}`}
                    style={styles.weekRow}
                  >
                    {week.map((day, index) => (
                      <View
                        key={index}
                        style={[
                          styles.dayCell,
                          { height: calendarDayCellHeight },
                        ]}
                      >
                        {day !== null &&
                          (() => {
                            const date = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                            const issued = markedDates.has(date);
                            const isFutureDate = date > todayKey;
                            return (
                              <Pressable
                                accessibilityRole="button"
                                accessibilityLabel={`${year}년 ${month + 1}월 ${day}일 ${isFutureDate ? "미래 날짜, 선택 불가" : issued ? "발권한 티켓 목록" : "발권된 티켓 없음"}`}
                                accessibilityState={{ disabled: isFutureDate }}
                                disabled={
                                  isFutureDate ||
                                  (listLoading && tickets.length === 0)
                                }
                                onPress={() => void openCalendarDate(date)}
                                style={[
                                  styles.dateButton,
                                  isFutureDate && styles.futureDateButton,
                                ]}
                              >
                                {issued ? (
                                  <View style={styles.issuedDay}>
                                    <Text style={styles.issuedDayText}>
                                      {day}
                                    </Text>
                                  </View>
                                ) : (
                                  <Text style={styles.dayText}>{day}</Text>
                                )}
                              </Pressable>
                            );
                          })()}
                      </View>
                    ))}
                  </View>
                ))}
              </View>
              <View style={styles.selectedTicketsSection}>
                {ticketLoadFailed && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={listLoading}
                    onPress={reload}
                  >
                    <Text style={styles.emptyTickets}>
                      내 티켓을 불러오지 못했어요. 다시 시도
                    </Text>
                  </Pressable>
                )}
                <View style={styles.selectedTicketsHeading}>
                  <Text style={styles.selectedDateTitle}>
                    {dateLongTitle(selectedDate)}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="이 날짜 티켓 전체 보기"
                    onPress={() => setShowAllTickets(true)}
                    style={styles.fullViewButton}
                  >
                    <Text style={styles.fullViewText}>전체 보기</Text>
                  </Pressable>
                </View>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.ticketSlots}
                >
                  {orderedGroups.map((group) => {
                    const label = group.name;
                    const groupTickets = sharedTicketsByGroup[group.id];
                    const ticket = groupTickets?.find(
                      (entry) => entry.ticketDate === selectedDate,
                    );
                    const ownTicket = ownTicketFor(ticket);
                    const design = ownTicket?.ticket.design;
                    const waiting =
                      (!groupTickets && !sharedTicketsFailed) ||
                      (ticket?.myStatus === SLOT_STATUS_COMPLETED &&
                        ownTicket === undefined &&
                        !detailFailed);
                    return (
                      <Pressable
                        key={group.id}
                        accessibilityRole="button"
                        accessibilityLabel={
                          ticket
                            ? `${label} ${ticket.title ?? "공동 티켓"} 보기`
                            : `${label} 공동 티켓 만들기`
                        }
                        disabled={!groupTickets}
                        onPress={() =>
                          onOpenGroupSlot(
                            group.id,
                            selectedDate,
                            ticket?.sharedTicketId ?? null,
                          )
                        }
                        style={({ pressed }) => [
                          styles.ticketSlot,
                          styles.groupSlot,
                          group.isDefault && styles.personalGroupSlot,
                          ticket && styles.filledGroupSlot,
                          (design || waiting) && styles.designedGroupSlot,
                          pressed && styles.slotPressed,
                        ]}
                      >
                        {waiting ? (
                          <ActivityIndicator
                            accessibilityLabel="공동 티켓을 불러오는 중"
                            color={colors.primary}
                          />
                        ) : design && ownTicket ? (
                          <HomeTicketStub item={ownTicket} />
                        ) : ticket ? (
                          <>
                            <Text style={styles.slotDay}>
                              {selectedDate.slice(5, 7)}
                              {"\n"}
                              {selectedDate.slice(8)}
                            </Text>
                            <Text numberOfLines={2} style={styles.slotLabel}>
                              {ticket.title || label}
                            </Text>
                          </>
                        ) : (
                          <>
                            <Text style={styles.emptySlotPlus}>
                              {groupTickets ? "+" : "–"}
                            </Text>
                            <Text numberOfLines={1} style={styles.slotLabel}>
                              {label}
                            </Text>
                          </>
                        )}
                        {!waiting && !design && (
                          <>
                            <View
                              style={[styles.slotNotch, styles.slotNotchTop]}
                            />
                            <View
                              style={[styles.slotNotch, styles.slotNotchBottom]}
                            />
                          </>
                        )}
                      </Pressable>
                    );
                  })}
                </ScrollView>
                {sharedTicketsFailed && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => setSharedTicketsRetry((value) => value + 1)}
                  >
                    <Text style={styles.emptyTickets}>
                      그룹 티켓을 불러오지 못했어요. 다시 시도
                    </Text>
                  </Pressable>
                )}
              </View>
            </ScrollView>
            <BottomNavigation
              activeTab="home"
              onSelect={(tab) => {
                if (tab === "home") setMonthDate(currentMonth());
                else if (tab === "group") onOpenGroup();
                else if (tab === "my") onOpenMy();
                else onOpenStore();
              }}
            />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignItems: "center", backgroundColor: colors.canvas },
  page: { flex: 1, width: "100%", maxWidth: 420 },
  content: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  header: {
    height: 64,
    paddingHorizontal: 24,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  menuButton: {
    position: "absolute",
    top: 38,
    left: 20,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  menuText: { fontSize: 25, color: colors.primary },
  logo: {
    width: 132,
    height: 46,
    transform: [{ translateY: 6 }],
  },
  recordsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 30,
    marginTop: 6,
    marginBottom: 12,
  },
  recordsTitle: { color: colors.text, fontSize: 23, fontWeight: "700" },
  recordsCount: { color: colors.secondary, fontSize: 12, fontWeight: "600" },
  dateSelectionTitle: {
    color: colors.primary,
    fontSize: 18,
    fontWeight: "700",
  },
  dateSelectionHint: {
    color: colors.secondary,
    fontSize: 13,
    textAlign: "center",
    marginBottom: 12,
  },
  calendar: {
    marginHorizontal: 12,
    borderRadius: 0,
    borderWidth: 0,
    paddingTop: 12,
    paddingBottom: 8,
    paddingHorizontal: 8,
    backgroundColor: colors.surface,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    marginBottom: 13,
    justifyContent: "space-between",
  },
  monthButton: {
    width: 38,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  arrow: { fontSize: 28, color: colors.text },
  monthTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: "700",
    color: colors.text,
  },
  weekdays: { flexDirection: "row", marginBottom: 0 },
  weekday: {
    flex: 1,
    textAlign: "center",
    fontSize: 11,
    lineHeight: 16,
    color: colors.secondary,
  },
  weekRow: { flexDirection: "row" },
  dayCell: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  dateButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  futureDateButton: { opacity: 0.32 },
  dayText: { fontSize: 13, lineHeight: 18, color: colors.text },
  issuedDay: {
    width: 34,
    height: 28,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  issuedDayText: {
    fontSize: 13,
    lineHeight: 18,
    color: "#FFFFFF",
    fontWeight: "600",
  },
  // Group 화면의 하단 바와 통일: 4등분, 50 높이, 기본 안드로이드 글꼴.
  // 검은 하단 가로줄은 Android 시스템 제스처 표시줄이므로 별도로 그리지 않습니다.
  bottomNav: {
    height: 80,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: "#FFFFFF",
  },
  navButton: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  navText: {
    color: "#352722",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "400",
    textAlign: "center",
  },
  activeText: {
    color: colors.primary,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    textAlign: "center",
  },

  selectedTicketsSection: {
    marginTop: 18,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
  selectedTicketsHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  selectedDateTitle: { color: colors.text, fontSize: 15, fontWeight: "700" },
  fullViewButton: { paddingVertical: 6, paddingHorizontal: 8 },
  fullViewText: { color: "#3F63E9", fontSize: 11, fontWeight: "700" },
  ticketSlots: { gap: 12, paddingRight: 16, paddingBottom: 8 },
  ticketSlot: {
    width: homeTicketSlotWidth,
    height: homeTicketSlotWidth * 2,
    borderRadius: 13,
    overflow: "hidden",
    backgroundColor: "#E7E9EF",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 7,
  },
  slotPressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  personalGroupSlot: { backgroundColor: "#C3D8F2" },
  groupSlot: {
    backgroundColor: "#E5E6EA",
    justifyContent: "center",
    gap: 12,
  },
  filledGroupSlot: { backgroundColor: "#FFEEE9", gap: 3 },
  designedGroupSlot: { backgroundColor: "transparent", paddingBottom: 0 },
  slotDay: {
    color: colors.text,
    fontSize: 22,
    lineHeight: 27,
    fontWeight: "600",
    textAlign: "center",
  },
  slotNotch: {
    position: "absolute",
    right: -7,
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.surface,
  },
  slotNotchTop: { top: -7 },
  slotNotchBottom: { bottom: -7 },
  slotLabel: {
    width: "100%",
    color: colors.text,
    fontSize: 9,
    fontWeight: "600",
    textAlign: "center",
    paddingHorizontal: 3,
    paddingTop: 3,
  },
  emptySlot: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  emptySlotPlus: { color: colors.text, fontSize: 19, lineHeight: 23 },
  commonTicketSummary: {
    flex: 1,
    width: "100%",
    paddingHorizontal: 6,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: "#E7E9EF",
  },
  commonTicketDate: { color: colors.secondary, fontSize: 9, lineHeight: 12 },
  commonTicketTitle: {
    color: colors.text,
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "600",
    textAlign: "center",
  },

  groupTicketPage: { flex: 1, backgroundColor: "#FFFFFF" },
  groupTicketHeader: {
    height: ticketDetailHeaderHeight,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
  },
  groupTicketBackButton: {
    width: 38,
    height: 44,
    alignItems: "flex-start",
    justifyContent: "center",
  },
  groupTicketHeaderTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center",
  },
  groupTicketHeaderSpacer: { width: 38 },
  groupTicketMeta: {
    height: ticketDetailMetaHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: ticketDetailInset,
  },
  groupTicketDate: { color: colors.secondary, fontSize: 10 },
  groupTicketMenu: { color: colors.primary, fontSize: 16, letterSpacing: 2 },
  ticketMenuTrigger: {
    width: 38,
    height: ticketDetailMetaHeight,
    borderRadius: 12,
    backgroundColor: "#F2F4FC",
    alignItems: "center",
    justifyContent: "center",
  },
  ticketMenuLayer: { zIndex: 1 },
  ticketActionMenu: {
    position: "absolute",
    top: ticketDetailHeaderHeight + ticketDetailMetaHeight + 8,
    right: ticketDetailInset,
    minWidth: 156,
    padding: 5,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E6EAF4",
    backgroundColor: colors.surface,
    shadowColor: "#252B45",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 14,
    elevation: 6,
  },
  ticketActionRow: {
    minHeight: 46,
    paddingHorizontal: 13,
    paddingVertical: 10,
    justifyContent: "center",
    borderRadius: 10,
  },
  ticketActionPressed: { backgroundColor: "#F2F4FC" },
  ticketActionLabel: { color: colors.text, fontSize: 14, fontWeight: "600" },
  ticketDeleteLabel: { color: "#B42318" },
  groupTicketPreviewArea: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 76,
  },
  ticketImageSaveRow: {
    width: "100%",
    alignItems: "flex-end",
    paddingRight: 20,
    marginTop: 78,
  },
  ticketImageSaveButton: {
    minWidth: 112,
    height: 42,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: "#D7E1FF",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  ticketImageSaveText: { color: "#3F63E9", fontSize: 11, fontWeight: "600" },

  fullListPage: { flex: 1, backgroundColor: colors.surface },
  fullListHeader: {
    height: 66,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    gap: 16,
  },
  fullListBackButton: {
    width: 34,
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  fullListBackIcon: { color: colors.primary, fontSize: 30, lineHeight: 34 },
  fullListDate: { color: colors.text, fontSize: 15, fontWeight: "700" },
  fullListContent: { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 22 },
  fullListTitle: {
    color: colors.text,
    fontSize: 23,
    fontWeight: "700",
    marginBottom: 16,
  },
  fullListSectionLabel: {
    color: colors.accent,
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 8,
  },
  fullListGroupLabel: {
    color: "#3F63E9",
    fontSize: 12,
    fontWeight: "700",
    marginBottom: 8,
  },
  fullGroupSection: { marginTop: 18 },
  batchEmptyTicket: {
    height: 110,
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#DDE3ED",
    backgroundColor: "#F1F4F8",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
  },
  batchEmptyPlus: { color: colors.secondary, fontSize: 24, lineHeight: 28 },
  batchEmptyText: { color: colors.secondary, fontSize: 10 },

  // 날짜별 티켓 목록
  ticketListPage: { flex: 1, backgroundColor: colors.canvas },
  listHeader: {
    height: 114,
    paddingTop: 39,
    paddingHorizontal: 22,
    flexDirection: "row",
    alignItems: "center",
  },
  listBackButton: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#F5EEE7",
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 14,
  },
  listBackIcon: { color: colors.primary, fontSize: 28, lineHeight: 32 },
  listHeaderTitle: { color: "#352722", fontSize: 19, fontWeight: "700" },
  listScroll: { flex: 1 },
  listScrollContent: {
    paddingHorizontal: 8,
    paddingTop: 38,
    paddingBottom: 60,
    gap: 16,
  },
  listCount: {
    color: colors.secondary,
    fontSize: 12,
    fontWeight: "600",
    marginBottom: 2,
  },
  groupSourceNotice: {
    color: colors.secondary,
    fontSize: 12,
    lineHeight: 19,
    paddingHorizontal: 4,
    marginTop: 4,
  },
  listTicket: {
    width: "100%",
    aspectRatio: 2.5,
    flexDirection: "row",
    borderRadius: 13,
    backgroundColor: colors.surface,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#EEE5DD",
  },
  listTicketPressed: { opacity: 0.86 },
  listTicketStub: {
    width: "20%",
    backgroundColor: "#E8CAC2",
    paddingHorizontal: 7,
    paddingVertical: 8,
    justifyContent: "space-between",
  },
  stubCaption: { color: colors.secondary, fontSize: 7, lineHeight: 10 },
  stubTitle: {
    color: colors.primary,
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 14,
    flex: 1,
    marginTop: 7,
  },
  stubFooter: { gap: 5 },
  stubDate: { color: colors.secondary, fontSize: 7, lineHeight: 9 },
  stubLocation: { color: colors.secondary, fontSize: 8, lineHeight: 10 },
  stubDashedLine: {
    width: 2,
    borderLeftWidth: 1,
    borderStyle: "dashed",
    borderColor: "#FFF8EF",
  },
  listTicketPhoto: {
    flex: 1,
    position: "relative",
    backgroundColor: "#F1E9E1",
  },
  listTicketImage: { width: "100%", height: "100%" },
  listTicketImageEmpty: { flex: 1, backgroundColor: "#F1E9E1" },
  listTicketPhotoDate: {
    position: "absolute",
    left: 6,
    bottom: 4,
    color: colors.surface,
    fontSize: 7,
    textShadowColor: "rgba(0,0,0,0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  emptyTickets: { color: colors.secondary, textAlign: "center", marginTop: 40 },

  // 티켓 선택 후 앞/뒷면 세로 미리보기
  previewOverlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: "center",
    justifyContent: "center",
  },
  previewCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    paddingTop: 40,
  },
  verticalTicketHolder: {
    alignItems: "center",
    justifyContent: "center",
    // 이미지/스티커가 카드 밖으로 뻗더라도 모달 전체를 덮지 않도록 제한합니다.
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: colors.surface,
  },
  rotatedTicket: {
    position: "absolute",
    transform: [{ rotate: "90deg" }],
  },
  emptyTicketBack: {
    borderRadius: 12,
    backgroundColor: colors.canvas,
  },
  previewBottom: { width: "100%", paddingHorizontal: 22, paddingBottom: 36 },
  previewBackButton: {
    height: 49,
    width: "100%",
    backgroundColor: "#59453B",
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
  },
  previewBackText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
});
