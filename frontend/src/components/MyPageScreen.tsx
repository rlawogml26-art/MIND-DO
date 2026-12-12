import { useEffect, useRef, useState } from "react";
import {
  ErrorCode,
  PROFILE_BIO_MAX,
  PROFILE_NICKNAME_MAX,
  updateProfileRequestSchema,
  type MyTicket,
  type TicketTextValues,
} from "@mind-do/shared";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Image,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  ApiError,
  getGroupSharedTickets,
  getMyGroups,
  getMe,
  getPersonalTicket,
  getSharedTicketDetail,
  updateMyProfile,
} from "../lib/api";
import { PHOTO_TOO_LARGE, uploadProfilePhoto } from "../lib/photo-upload";
import { useArchivePhotoPreviews } from "../hooks/use-archive-photo-previews";
import { useMyTickets } from "../hooks/use-my-tickets";
import TicketRenderer, {
  ArchivePreview,
  createPreviewCache,
} from "./TicketRenderer";
import { stickerUrisFromImages } from "../lib/ticket-stickers";
import TicketFlipPreview from "./TicketFlipPreview";
import MonthPicker from "./MonthPicker";

const colors = {
  "background/canvas": "#FFFFFF",
  "background/surface": "#FFFFFF",
  "text/primary": "#282B33",
  "text/secondary": "#767A85",
  "brand/primary": "#0750ED",
  "accent/primary": "#FF7868",
  "accent/soft": "#FFF0EC",
  "border/default": "#DFE5EF",
};
import defaultProfileImage from "../../assets/memo-re-mascot.png";
import logo from "../../assets/memo-re-wordmark-transparent.png";
import MenuExperience, { type MenuRoute } from "./MenuScreens";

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
                bottomNavStyles.activeMarker,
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
  activeMarker: {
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
    borderColor: "#282B33",
    borderRadius: 4,
  },
  personBody: {
    position: "absolute",
    bottom: 2,
    width: 15,
    height: 9,
    borderWidth: 1.7,
    borderBottomWidth: 0,
    borderColor: "#282B33",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
});

type Profile = {
  nickname: string;
  introduction: string;
  email: string;
  photoUri: string | null;
};

type MyScreen = "profile" | "edit" | "tickets" | "following" | "followers";
type TicketViewMode = "all" | "month";
type TicketTypeFilter = "all" | "personal" | "shared";
type TicketListEntry = {
  key: string;
  visitDate: string;
  title: string;
  subtitle: string;
  thumbnail?: string;
  ticket?: MyTicket;
  values?: TicketTextValues;
  sharedTicketId?: number;
  segment: "full" | "shared" | "personal";
};

function ArchiveTicketDetail({
  ticketId,
  width,
  onClose,
}: {
  ticketId: number;
  width: number;
  onClose: () => void;
}) {
  const [ticket, setTicket] = useState<Awaited<
    ReturnType<typeof getPersonalTicket>
  > | null>(null);
  const [error, setError] = useState<"notFound" | "failed" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [showingBack, setShowingBack] = useState(false);

  useEffect(() => {
    let active = true;
    void getPersonalTicket(ticketId).then(
      (detail) => {
        if (active) setTicket(detail);
      },
      (failure: unknown) => {
        if (active) {
          setError(
            failure instanceof ApiError && failure.status === 404
              ? "notFound"
              : "failed",
          );
        }
      },
    );
    return () => {
      active = false;
    };
  }, [ticketId, attempt]);

  return (
    <Modal visible onRequestClose={onClose}>
      <SafeAreaView style={styles.screen}>
        <View style={styles.app}>
          <View style={styles.ticketListHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="내 티켓 목록으로 돌아가기"
              onPress={onClose}
              style={styles.ticketListBackButton}
            >
              <Text style={styles.ticketListBackText}>‹</Text>
            </Pressable>
            <Text style={styles.ticketListTitle}>내 티켓</Text>
          </View>
          <View style={styles.ticketListLoading}>
            {ticket ? (
              <TicketFlipPreview
                ticket={ticket}
                values={{
                  date: ticket.visitDate,
                  groupName: "",
                  participants: [],
                }}
                width={width}
                showingBack={showingBack}
                onPress={() => setShowingBack((previous) => !previous)}
              />
            ) : error === "notFound" ? (
              <Text style={styles.ticketListEmpty}>티켓을 찾을 수 없어요.</Text>
            ) : error ? (
              <Pressable
                accessibilityRole="button"
                onPress={() => {
                  setError(null);
                  setAttempt((previous) => previous + 1);
                }}
              >
                <Text style={styles.ticketListEmpty}>
                  티켓을 불러오지 못했어요. 다시 시도
                </Text>
              </Pressable>
            ) : (
              <>
                <ActivityIndicator
                  size="small"
                  color={colors["brand/primary"]}
                />
                <Text
                  accessibilityLiveRegion="polite"
                  style={styles.ticketListLoadingText}
                >
                  티켓을 불러오는 중이에요.
                </Text>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export default function MyPageScreen({
  onOpenHome,
  onOpenGroup,
  onOpenStore,
  onLogout,
}: {
  onOpenHome: () => void;
  onOpenGroup?: () => void;
  onOpenStore: () => void;
  onLogout?: () => void;
}) {
  const [screen, setScreen] = useState<MyScreen>("profile");
  const [detailTicketId, setDetailTicketId] = useState<number | null>(null);
  const { width: windowWidth } = useWindowDimensions();
  const {
    tickets,
    loading: ticketLoading,
    failed: ticketLoadError,
    reload,
  } = useMyTickets();
  const [previewCache] = useState(createPreviewCache);
  useEffect(() => {
    if (screen !== "tickets" || ticketLoading || ticketLoadError)
      previewCache.clear();
  }, [previewCache, screen, ticketLoading, ticketLoadError]);
  const archivePhotos = useArchivePhotoPreviews(
    tickets.flatMap((ticket) => ticket.photos.map((photo) => photo.url)),
    screen === "tickets" && !ticketLoading && !ticketLoadError,
  );
  const [savedProfile, setSavedProfile] = useState<Profile | null>(null);
  const [draftProfile, setDraftProfile] = useState<Profile | null>(null);
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);
  const [profileAttempt, setProfileAttempt] = useState(0);
  const [profileBusy, setProfileBusy] = useState(false);
  const profileBusyRef = useRef(false);

  useEffect(() => {
    let active = true;
    void getMe().then(
      ({ name, bio, email, profileImageUrl }) => {
        if (active) {
          setSavedProfile({
            nickname: name,
            introduction: bio ?? "",
            email,
            photoUri: profileImageUrl,
          });
        }
      },
      () => {
        if (active) setProfileLoadFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [profileAttempt]);
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuRoute, setMenuRoute] = useState<MenuRoute>("settings");
  const [profilePhotoExpanded, setProfilePhotoExpanded] = useState(false);
  const [ticketTypeFilter, setTicketTypeFilter] =
    useState<TicketTypeFilter>("all");
  const [sharedTickets, setSharedTickets] = useState<TicketListEntry[]>([]);
  const [sharedTicketStatus, setSharedTicketStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [sharedTicketAttempt, setSharedTicketAttempt] = useState(0);
  const [ticketViewMode, setTicketViewMode] = useState<TicketViewMode>("all");
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [selectedYearMonth, setSelectedYearMonth] = useState(() => {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}`;
  });

  useEffect(() => {
    if (screen !== "tickets" || ticketTypeFilter !== "shared") return;
    let active = true;
    setSharedTicketStatus("loading");
    void getMyGroups()
      .then(({ groups }) =>
        Promise.all(
          groups
            .filter((group) => !group.isDefault)
            .map(async (group) => {
              const { sharedTickets } = await getGroupSharedTickets(
                group.groupId,
              );
              return { group, sharedTickets };
            }),
        ),
      )
      .then(async (results) => {
        if (!active) return;
        const entries = results.flatMap(({ group, sharedTickets }) =>
          sharedTickets
            .filter((ticket) => ticket.isInvited)
            .map((ticket): TicketListEntry => ({
              key: `shared-${ticket.sharedTicketId}`,
              visitDate: ticket.ticketDate,
              title: ticket.title || "공동 티켓",
              subtitle: group.name,
              thumbnail: ticket.coverPhotoUrl ?? undefined,
              segment: "shared",
              sharedTicketId: ticket.sharedTicketId,
            })),
        );
        setSharedTickets(entries);
        setSharedTicketStatus("ready");
        const decoratedEntries = await Promise.all(
          entries.map(async (entry): Promise<TicketListEntry> => {
            if (!entry.sharedTicketId || !entry.thumbnail) return entry;
            const detail = await getSharedTicketDetail(
              entry.sharedTicketId,
            ).catch(() => null);
            if (!active || !detail) return entry;
            const representative = detail.slots.find(
              (slot) => slot.ticket?.design,
            )?.ticket;
            if (!representative?.design) return entry;
            return {
              ...entry,
              ticket: {
                ticketId: representative.ticketId,
                visitDate: detail.ticketDate,
                photos: entry.thumbnail
                  ? [{ url: entry.thumbnail, sortOrder: 1 }]
                  : [],
                memo: representative.memo,
                design: representative.design,
                stickerImages: representative.stickerImages,
              },
              values: {
                title: detail.title ?? "",
                date: detail.ticketDate,
                groupName: detail.groupName,
                participants: detail.slots.map((slot) => slot.name),
              },
            };
          }),
        );
        if (active) setSharedTickets(decoratedEntries);
      })
      .catch(() => {
        if (!active) return;
        setSharedTickets([]);
        setSharedTicketStatus("error");
      });
    return () => {
      active = false;
    };
  }, [screen, ticketTypeFilter, sharedTicketAttempt]);

  const editingProfile = screen === "edit" ? draftProfile : null;
  const isEditing = editingProfile !== null;

  function openEditor() {
    if (!savedProfile) return;
    setDraftProfile(savedProfile);
    setScreen("edit");
  }

  function deleteProfilePhoto() {
    setDraftProfile((previous) => previous && { ...previous, photoUri: null });
  }
  async function chooseProfilePhoto() {
    if (profileBusyRef.current) return;
    profileBusyRef.current = true;
    setProfileBusy(true);
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "사진 접근 권한 필요",
          "프로필 사진을 선택하려면 사진 접근을 허용해 주세요.",
        );
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });
      if (result.canceled || !result.assets[0]?.uri) return;
      const photoUri = result.assets[0].uri;
      setDraftProfile((previous) => previous && { ...previous, photoUri });
    } catch {
      Alert.alert(
        "사진 선택 오류",
        "사진을 불러오지 못했어요. 다시 시도해 주세요.",
      );
    } finally {
      profileBusyRef.current = false;
      setProfileBusy(false);
    }
  }

  async function saveProfile() {
    if (!savedProfile || !draftProfile || profileBusyRef.current) return;
    const parsed = updateProfileRequestSchema.safeParse({
      nickname: draftProfile.nickname,
      bio: draftProfile.introduction.trim() || null,
    });
    if (!parsed.success) {
      Alert.alert("입력 확인", "닉네임과 소개를 확인해 주세요.");
      return;
    }

    profileBusyRef.current = true;
    setProfileBusy(true);
    Keyboard.dismiss();
    try {
      const { photoUri } = draftProfile;
      const input = parsed.data;
      if (photoUri !== savedProfile.photoUri) {
        input.profileImageKey = photoUri
          ? await uploadProfilePhoto(photoUri)
          : null;
      }
      const { nickname, bio, email, profileImageUrl } =
        await updateMyProfile(input);
      setSavedProfile({
        nickname,
        introduction: bio ?? "",
        email,
        photoUri: profileImageUrl,
      });
      setScreen("profile");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        Alert.alert("로그인 필요", "다시 로그인한 뒤 프로필을 수정해 주세요.");
        onLogout?.();
      } else {
        const message =
          error instanceof ApiError && error.code === PHOTO_TOO_LARGE
            ? "용량이 작은 사진으로 다시 시도해 주세요."
            : error instanceof ApiError &&
                error.code === ErrorCode.INVALID_PROFILE_IMAGE
              ? "다른 사진을 선택한 뒤 다시 저장해 주세요."
              : "입력한 내용은 편집 화면에 남아 있어요. 다시 시도해 주세요.";
        Alert.alert("프로필 저장 실패", message);
      }
    } finally {
      profileBusyRef.current = false;
      setProfileBusy(false);
    }
  }

  function returnToMy() {
    if (profileBusyRef.current) return;
    Keyboard.dismiss();
    setDraftProfile(savedProfile);
    setScreen("profile");
  }

  function showPendingFeature() {
    Alert.alert("안내", "아직 연결되지 않은 기능이에요.");
  }
  function openMenuRoute(route: MenuRoute) {
    setMenuRoute(route);
    setMenuOpen(true);
  }
  if (screen === "following" || screen === "followers") {
    return (
      <View style={styles.screen}>
        <View style={styles.app}>
          <View style={styles.friendHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="마이페이지로 돌아가기"
              onPress={returnToMy}
              style={styles.friendBackButton}
            >
              <Text style={styles.friendBackText}>‹</Text>
            </Pressable>

            <Text style={styles.friendTitle}>
              {screen === "following" ? "팔로잉" : "팔로워"}
            </Text>
          </View>
        </View>
      </View>
    );
  }
  if (screen === "tickets") {
    const sharedTicketColumns = 4;
    const sharedTicketGap = 10;
    const sharedTicketGaps = (sharedTicketColumns - 1) * sharedTicketGap;
    const sharedTicketWidth = Math.min(
      80,
      Math.floor(
        (Math.min(windowWidth, 420) - 16 - sharedTicketGaps) /
          sharedTicketColumns,
      ),
    );
    const personalEntries: TicketListEntry[] = tickets.map((ticket) => ({
      key: String(ticket.ticketId),
      visitDate: ticket.visitDate,
      title: "나의 티켓",
      subtitle: "내 티켓",
      thumbnail: ticket.photos[0]?.url,
      ticket,
      values: undefined,
      segment: ticketTypeFilter === "personal" ? "personal" : "full",
    }));
    const ticketEntries =
      ticketTypeFilter === "shared" ? sharedTickets : personalEntries;
    const monthFilteredEntries =
      ticketViewMode === "month"
        ? ticketEntries.filter(
            (ticket) => ticket.visitDate.slice(0, 7) === selectedYearMonth,
          )
        : ticketEntries;
    const visibleTickets = [...monthFilteredEntries].sort((a, b) =>
      b.visitDate.localeCompare(a.visitDate),
    );
    const monthGroups = Array.from(
      visibleTickets.reduce((groups, ticket) => {
        const month = ticket.visitDate.slice(0, 7);
        const group = groups.get(month) ?? [];
        group.push(ticket);
        groups.set(month, group);
        return groups;
      }, new Map<string, TicketListEntry[]>()),
    );
    const [selectedYear, selectedMonth] = selectedYearMonth.split("-");
    const selectedPeriod = `${selectedYear}년 ${Number(selectedMonth)}월`;
    const listRows = monthGroups.flatMap(([month, monthTickets], index) => [
      ...(ticketViewMode === "all" && index > 0 ? [{ key: month, month }] : []),
      ...monthTickets.map((ticket) => ({ key: ticket.key, ticket })),
    ]);
    const loadingTicketList =
      ticketTypeFilter === "shared"
        ? sharedTicketStatus === "loading"
        : ticketLoading || archivePhotos.loading;
    const showTicketRows =
      ticketTypeFilter !== "shared" && !ticketLoadError && !ticketLoading;
    const ticketLoadingIndicator = (
      <View style={styles.ticketListLoading}>
        <ActivityIndicator size="small" color={colors["brand/primary"]} />
        <Text
          accessibilityLiveRegion="polite"
          style={styles.ticketListLoadingText}
        >
          티켓을 불러오는 중이에요.
        </Text>
      </View>
    );
    const renderTicketCard = (ticket: TicketListEntry) => {
      const savedTicket = ticket.ticket;
      if (savedTicket?.design) {
        const part =
          ticket.segment === "shared"
            ? "stub"
            : ticket.segment === "personal"
              ? "body"
              : undefined;
        const fullWidth = Math.min(windowWidth, 420) - 16;
        const cacheKey = [ticket.key, ticket.segment, fullWidth].join("-");
        const Preview = part === "stub" ? TicketRenderer : ArchivePreview;
        return (
          <View
            key={ticket.key}
            style={
              (part === "body" || part === "stub") && styles.savedPersonalCard
            }
          >
            <Preview
              key={cacheKey}
              cache={previewCache}
              cacheKey={cacheKey}
              designId={savedTicket.design.designId}
              stickers={savedTicket.design.stickers}
              stickerUris={stickerUrisFromImages(savedTicket.stickerImages)}
              photoUris={savedTicket.photos.map((photo) => photo.url)}
              values={
                ticket.values ?? {
                  date: savedTicket.visitDate,
                  groupName: "",
                  participants: [],
                }
              }
              width={
                part === "stub"
                  ? sharedTicketWidth
                  : part === "body"
                    ? fullWidth * 0.8
                    : fullWidth
              }
              part={part}
              lieDown
              preparedPhotoUris={savedTicket.photos.map(
                (photo) => archivePhotos.previews?.get(photo.url) ?? null,
              )}
            />
          </View>
        );
      }
      const title = ticket.title;
      const subtitle = ticket.subtitle;
      const date = ticket.visitDate.replace(/-/g, ".");
      const thumbnail = ticket.thumbnail
        ? archivePhotos.previews?.get(ticket.thumbnail)
        : null;
      return (
        <View
          key={ticket.key}
          style={[
            styles.ticketCard,
            ticket.segment === "shared" && [
              styles.sharedTicketCard,
              { width: sharedTicketWidth },
            ],
            ticket.segment === "personal" && styles.personalTicketCard,
          ]}
        >
          {ticket.segment !== "personal" && (
            <View
              style={[
                styles.ticketStub,
                ticket.segment === "shared" && styles.sharedTicketStub,
              ]}
            >
              <Text style={styles.ticketStubLogo}>MEMO:RE</Text>
              <Text style={styles.ticketStubTitle} numberOfLines={3}>
                {title}
              </Text>
              <View style={styles.ticketStubFooter}>
                <Text style={styles.ticketStubDate} numberOfLines={1}>
                  {date}
                </Text>
                <Text style={styles.ticketStubLocation} numberOfLines={1}>
                  {subtitle}
                </Text>
              </View>
            </View>
          )}
          {ticket.segment === "full" && (
            <View style={styles.ticketDashedLine} />
          )}
          {ticket.segment !== "shared" && (
            <View style={styles.ticketPhoto}>
              {thumbnail ? (
                <Image
                  source={{ uri: thumbnail }}
                  style={styles.ticketImage}
                  resizeMode="cover"
                />
              ) : (
                <View style={styles.ticketImageEmpty} />
              )}
              <Text style={styles.ticketPhotoDate}>{date}</Text>
            </View>
          )}
        </View>
      );
    };

    return (
      <View style={styles.screen}>
        <View style={styles.app}>
          <View style={styles.ticketListHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="마이페이지로 돌아가기"
              onPress={returnToMy}
              style={styles.ticketListBackButton}
            >
              <Text style={styles.ticketListBackText}>‹</Text>
            </Pressable>

            <Text style={styles.ticketListTitle}>내 티켓 모아보기</Text>
          </View>

          <View style={styles.ticketViewTabs}>
            {(
              [
                { key: "all", label: "전체 그룹" },
                { key: "month", label: "월별 보기" },
              ] as const
            ).map((tab) => (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                accessibilityState={{ selected: ticketViewMode === tab.key }}
                onPress={() => setTicketViewMode(tab.key)}
                style={styles.ticketViewTab}
              >
                <Text
                  style={[
                    styles.ticketViewTabText,
                    ticketViewMode === tab.key &&
                      styles.ticketViewTabTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
                <View
                  style={[
                    styles.ticketViewIndicator,
                    ticketViewMode === tab.key &&
                      styles.ticketViewIndicatorActive,
                  ]}
                />
              </Pressable>
            ))}
          </View>

          <View style={styles.ticketTypeTabs}>
            {(
              [
                { key: "all", label: "전체" },
                { key: "personal", label: "개인 티켓" },
                { key: "shared", label: "공동 티켓" },
              ] as const
            ).map((tab) => (
              <Pressable
                key={tab.key}
                accessibilityRole="button"
                accessibilityState={{ selected: ticketTypeFilter === tab.key }}
                onPress={() => setTicketTypeFilter(tab.key)}
                style={styles.ticketTypeTab}
              >
                <Text
                  style={[
                    styles.ticketTypeTabText,
                    ticketTypeFilter === tab.key &&
                      styles.ticketTypeTabTextActive,
                  ]}
                >
                  {tab.label}
                </Text>
                {ticketTypeFilter === tab.key && (
                  <View style={styles.ticketTypeIndicator} />
                )}
              </Pressable>
            ))}
          </View>

          <FlatList
            style={styles.scroll}
            contentContainerStyle={styles.ticketListContent}
            showsVerticalScrollIndicator={false}
            data={showTicketRows ? listRows : []}
            keyExtractor={(row) => row.key}
            removeClippedSubviews={false}
            initialNumToRender={3}
            maxToRenderPerBatch={3}
            windowSize={3}
            renderItem={({ item }) =>
              "month" in item ? (
                <Text style={styles.ticketMonthDivider}>
                  {item.month.slice(0, 4)}년 {Number(item.month.slice(5, 7))}월
                </Text>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${item.ticket.visitDate} 내 티켓 상세 보기`}
                  onPress={() => {
                    if (item.ticket.ticket)
                      setDetailTicketId(item.ticket.ticket.ticketId);
                  }}
                >
                  {renderTicketCard(item.ticket)}
                </Pressable>
              )
            }
            ListHeaderComponent={
              <>
                <View style={styles.ticketPeriodRow}>
                  {ticketViewMode === "all" ? (
                    <Text style={styles.ticketPeriodTitle}>전체 기간</Text>
                  ) : (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={selectedPeriod}
                      onPress={() => setMonthPickerOpen(true)}
                      style={styles.monthPeriodButton}
                    >
                      <Text style={styles.ticketPeriodTitle}>
                        {selectedPeriod}
                      </Text>
                      <Text style={styles.monthPeriodChevron}>⌄</Text>
                    </Pressable>
                  )}
                </View>
                {loadingTicketList && ticketLoadingIndicator}
                {ticketTypeFilter !== "shared" &&
                  !loadingTicketList &&
                  archivePhotos.failed && (
                    <Pressable accessibilityRole="button" onPress={reload}>
                      <Text style={styles.ticketListEmpty}>
                        일부 사진을 불러오지 못했어요. 다시 시도
                      </Text>
                    </Pressable>
                  )}
              </>
            }
            ListEmptyComponent={
              ticketTypeFilter === "shared" &&
              sharedTicketStatus === "error" ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    setSharedTicketAttempt((attempt) => attempt + 1)
                  }
                >
                  <Text style={styles.ticketListEmpty}>
                    공동 티켓을 불러오지 못했어요. 다시 시도
                  </Text>
                </Pressable>
              ) : ticketTypeFilter !== "shared" && ticketLoadError ? (
                <Pressable accessibilityRole="button" onPress={reload}>
                  <Text style={styles.ticketListEmpty}>
                    내 티켓을 불러오지 못했어요. 다시 시도
                  </Text>
                </Pressable>
              ) : loadingTicketList ? null : visibleTickets.length === 0 ? (
                <Text style={styles.ticketListEmpty}>
                  {ticketTypeFilter === "shared"
                    ? "공동 티켓이 없어요."
                    : "아직 발권한 티켓이 없어요."}
                </Text>
              ) : ticketTypeFilter === "shared" ? (
                <View
                  style={[
                    styles.sharedTicketGrid,
                    {
                      width:
                        sharedTicketWidth * sharedTicketColumns +
                        sharedTicketGaps,
                      gap: sharedTicketGap,
                      rowGap: 14,
                    },
                  ]}
                >
                  {visibleTickets.map(renderTicketCard)}
                </View>
              ) : null
            }
          />
          {detailTicketId !== null && (
            <ArchiveTicketDetail
              key={detailTicketId}
              ticketId={detailTicketId}
              width={Math.min(windowWidth - 32, 390)}
              onClose={() => setDetailTicketId(null)}
            />
          )}
          {monthPickerOpen && (
            <MonthPicker
              selectedMonth={selectedYearMonth}
              initialYear={Number(selectedYear)}
              onApply={setSelectedYearMonth}
              onClose={() => setMonthPickerOpen(false)}
            />
          )}
        </View>
      </View>
    );
  }
  return (
    <SafeAreaView style={styles.screen} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.keyboardRoot}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <View style={styles.app}>
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.content,
              !isEditing && styles.profileContent,
            ]}
            keyboardShouldPersistTaps="handled"
          >
            <View style={[styles.header, isEditing && styles.editHeader]}>
              {isEditing ? (
                <>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="마이페이지로 돌아가기"
                    onPress={returnToMy}
                    style={styles.editBackButton}
                  >
                    <Text style={styles.editBackText}>‹</Text>
                  </Pressable>
                  <Text style={styles.title}>프로필 편집</Text>
                </>
              ) : (
                <>
                  <Image
                    source={logo}
                    resizeMode="contain"
                    accessibilityLabel="MEMO:RE"
                    style={styles.brandLogo}
                  />
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="알림"
                    onPress={showPendingFeature}
                    style={styles.notificationButton}
                  >
                    <View style={styles.bellIcon}>
                      <View style={styles.bellHandle} />
                      <View style={styles.bellBody} />
                      <View style={styles.bellBase} />
                      <View style={styles.bellClapper} />
                    </View>
                  </Pressable>
                </>
              )}
            </View>

            {editingProfile ? (
              <>
                <View style={styles.editPhotoSection}>
                  <View style={[styles.avatar, styles.largeAvatar]}>
                    <Image
                      source={
                        editingProfile.photoUri
                          ? { uri: editingProfile.photoUri }
                          : defaultProfileImage
                      }
                      resizeMode="cover"
                      accessibilityLabel="프로필 사진"
                      style={styles.profileImage}
                    />
                  </View>
                  <View style={styles.photoActions}>
                    <Pressable
                      accessibilityRole="button"
                      disabled={profileBusy}
                      onPress={() => void chooseProfilePhoto()}
                      style={({ pressed }) => [
                        styles.photoActionButton,
                        styles.photoChangeButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.photoChangeText}>사진 변경</Text>
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="프로필 사진 삭제"
                      disabled={profileBusy}
                      onPress={deleteProfilePhoto}
                      style={({ pressed }) => [
                        styles.photoActionButton,
                        styles.photoRemoveButton,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.photoRemoveText}>사진 삭제</Text>
                    </Pressable>
                  </View>
                </View>

                <View style={styles.form}>
                  <View style={styles.field}>
                    <Text style={styles.label}>닉네임</Text>
                    <TextInput
                      accessibilityLabel="닉네임"
                      maxLength={PROFILE_NICKNAME_MAX}
                      editable={!profileBusy}
                      value={editingProfile.nickname}
                      onChangeText={(nickname) => {
                        setDraftProfile(
                          (previous) => previous && { ...previous, nickname },
                        );
                      }}
                      placeholder="닉네임 입력"
                      placeholderTextColor={colors["text/secondary"]}
                      autoCorrect={false}
                      style={[styles.input, styles.nicknameInput]}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.label}>소개</Text>
                    <TextInput
                      accessibilityLabel="소개"
                      maxLength={PROFILE_BIO_MAX}
                      editable={!profileBusy}
                      value={editingProfile.introduction}
                      onChangeText={(introduction) => {
                        setDraftProfile(
                          (previous) =>
                            previous && { ...previous, introduction },
                        );
                      }}
                      placeholder="소개 입력"
                      placeholderTextColor={colors["text/secondary"]}
                      style={[styles.input, styles.nicknameInput]}
                    />
                  </View>
                  <View style={styles.field}>
                    <Text style={styles.label}>이메일</Text>
                    <TextInput
                      accessibilityLabel="이메일"
                      value={editingProfile.email}
                      editable={false}
                      style={[styles.input, styles.usernameInput]}
                    />
                  </View>
                </View>

                <Pressable
                  accessibilityRole="button"
                  disabled={profileBusy}
                  accessibilityState={{
                    disabled: profileBusy,
                    busy: profileBusy,
                  }}
                  onPress={() => void saveProfile()}
                  style={({ pressed }) => [
                    styles.saveButton,
                    pressed && styles.pressed,
                  ]}
                >
                  {profileBusy ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveText}>저장</Text>
                  )}
                </Pressable>
              </>
            ) : (
              <>
                {savedProfile ? (
                  <View style={styles.profileRow}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="프로필 사진 크게 보기"
                      onPress={() => setProfilePhotoExpanded(true)}
                      style={styles.avatar}
                    >
                      <Image
                        source={
                          savedProfile.photoUri
                            ? { uri: savedProfile.photoUri }
                            : defaultProfileImage
                        }
                        resizeMode="cover"
                        accessibilityLabel="프로필 사진"
                        style={styles.profileImage}
                      />
                    </Pressable>
                    <View style={styles.profileInfo}>
                      <Text style={styles.nickname}>
                        {savedProfile.nickname.trim() || "닉네임"}
                      </Text>
                      {savedProfile.introduction ? (
                        <Text style={styles.username}>
                          {savedProfile.introduction}
                        </Text>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        onPress={openEditor}
                      >
                        <Text style={styles.editProfileLink}>프로필 편집</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : (
                  <View style={styles.profileFeedback}>
                    {profileLoadFailed ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() => {
                          setProfileLoadFailed(false);
                          setProfileAttempt((attempt) => attempt + 1);
                        }}
                      >
                        <Text style={styles.editProfileLink}>
                          프로필을 불러오지 못했어요. 다시 시도
                        </Text>
                      </Pressable>
                    ) : (
                      <ActivityIndicator accessibilityLabel="프로필 불러오는 중" />
                    )}
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  onPress={() => openMenuRoute("subscription")}
                  style={styles.vipLink}
                >
                  <Text style={styles.vipText}>VIP 이용권</Text>
                </Pressable>

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="내 티켓 모아보기"
                  onPress={() => setScreen("tickets")}
                  style={({ pressed }) => [
                    styles.archiveCard,
                    pressed && styles.pressed,
                  ]}
                >
                  <View>
                    <Text style={styles.archiveTitle}>내 티켓 모아보기</Text>
                    <Text style={styles.archiveCount}>
                      {ticketLoadError || ticketLoading ? "-" : tickets.length}
                      장
                    </Text>
                  </View>
                  <Text style={styles.archiveArrow}>›</Text>
                </Pressable>

                <View style={styles.settingsList}>
                  {[
                    { label: "환경설정", route: "settings" },
                    { label: "구독 및 구매", route: "subscription" },
                    { label: "자주 묻는 질문", route: "faq" },
                    { label: "1:1 문의하기", route: "inquiry" },
                    { label: "공지사항", route: "notice" },
                  ].map(({ label, route }) => (
                    <Pressable
                      key={route}
                      accessibilityRole="button"
                      onPress={() => openMenuRoute(route as MenuRoute)}
                      style={({ pressed }) => [
                        styles.settingsItem,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={styles.settingsItemText}>{label}</Text>
                      <Text style={styles.settingsArrow}>›</Text>
                    </Pressable>
                  ))}
                </View>

                <View style={styles.accountActions}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openMenuRoute("logout")}
                    style={styles.accountAction}
                  >
                    <Text style={styles.accountActionText}>로그아웃</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => openMenuRoute("withdraw")}
                    style={styles.accountAction}
                  >
                    <Text style={styles.accountActionText}>회원 탈퇴</Text>
                  </Pressable>
                </View>
              </>
            )}
          </ScrollView>
          {!isEditing && (
            <BottomNavigation
              activeTab="my"
              onSelect={(tab) => {
                if (tab === "home") onOpenHome();
                else if (tab === "group") {
                  if (onOpenGroup) onOpenGroup();
                  else {
                    Alert.alert(
                      "그룹 화면 연결 필요",
                      "App.tsx의 MyPageScreen에 onOpenGroup={openGroups}를 전달해 주세요.",
                    );
                  }
                } else if (tab === "store") onOpenStore();
                else returnToMy();
              }}
            />
          )}
          <MenuExperience
            visible={menuOpen}
            initialPage={menuRoute}
            onClose={() => setMenuOpen(false)}
            onLogout={onLogout}
          />
          <Modal
            visible={profilePhotoExpanded && savedProfile !== null}
            transparent
            animationType="fade"
            statusBarTranslucent
            onRequestClose={() => setProfilePhotoExpanded(false)}
          >
            <View style={styles.profilePhotoOverlay}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="프로필 사진 확대 닫기"
                onPress={() => setProfilePhotoExpanded(false)}
                style={styles.profilePhotoBackdrop}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="닫기"
                onPress={() => setProfilePhotoExpanded(false)}
                style={styles.profilePhotoClose}
              >
                <Text style={styles.profilePhotoCloseText}>×</Text>
              </Pressable>
              <View style={styles.profilePhotoLargeWrap}>
                <Image
                  source={
                    savedProfile?.photoUri
                      ? { uri: savedProfile.photoUri }
                      : defaultProfileImage
                  }
                  resizeMode="contain"
                  accessibilityLabel="확대된 프로필 사진"
                  style={styles.profilePhotoLarge}
                />
              </View>
            </View>
          </Modal>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  profileFeedback: {
    minHeight: 72,
    alignItems: "center",
    justifyContent: "center",
  },
  profileImage: {
    width: "100%",
    height: "100%",
    borderRadius: 60,
  },
  photoActions: {
    alignSelf: "center",
    flexDirection: "row",
    gap: 10,
    marginTop: 32,
  },
  photoActionButton: {
    minHeight: 20,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 0,
    borderRadius: 0,
    borderWidth: 0,
  },
  photoChangeButton: {
    backgroundColor: "transparent",
    borderColor: "transparent",
  },
  photoRemoveButton: {
    backgroundColor: "transparent",
    borderColor: "transparent",
  },
  photoActionIcon: {
    color: colors["text/primary"],
    fontSize: 19,
    lineHeight: 21,
  },
  photoChangeText: {
    color: colors["brand/primary"],
    fontSize: 13,
    fontWeight: "500",
  },
  photoRemoveIcon: {
    color: colors["text/secondary"],
    fontSize: 19,
    lineHeight: 21,
  },
  photoRemoveText: {
    color: colors["text/secondary"],
    fontSize: 13,
    fontWeight: "500",
  },
  screen: {
    flex: 1,
    backgroundColor: colors["background/canvas"],
    alignItems: "center",
  },
  keyboardRoot: { flex: 1, width: "100%", alignItems: "center" },
  app: { flex: 1, width: "100%", maxWidth: 420 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 32, paddingBottom: 32 },
  profileContent: { paddingHorizontal: 24, paddingTop: 0, paddingBottom: 18 },
  header: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  editHeader: { justifyContent: "center" },
  title: { fontSize: 14, fontWeight: "500", color: colors["text/primary"] },
  brandLogo: { width: 132, height: 46, transform: [{ translateY: 6 }] },
  notificationButton: {
    width: 32,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  bellIcon: {
    width: 20,
    height: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  bellHandle: {
    position: "absolute",
    top: 1,
    width: 4,
    height: 3,
    borderTopWidth: 1.6,
    borderLeftWidth: 1.6,
    borderRightWidth: 1.6,
    borderColor: "#282B33",
    borderTopLeftRadius: 3,
    borderTopRightRadius: 3,
  },
  bellBody: {
    position: "absolute",
    top: 4,
    width: 14,
    height: 13,
    borderWidth: 1.6,
    borderBottomWidth: 0,
    borderColor: "#282B33",
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
  },
  bellBase: {
    position: "absolute",
    bottom: 3,
    width: 18,
    height: 1.6,
    borderRadius: 1,
    backgroundColor: "#282B33",
  },
  bellClapper: {
    position: "absolute",
    bottom: 0,
    width: 3,
    height: 2,
    borderRadius: 2,
    backgroundColor: "#282B33",
  },
  editBackButton: {
    position: "absolute",
    left: -4,
    width: 28,
    height: 40,
    borderWidth: 0,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  editBackText: { fontSize: 24, color: colors["text/primary"] },
  profilePhotoOverlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  profilePhotoBackdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  profilePhotoClose: {
    position: "absolute",
    top: 34,
    left: 8,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  profilePhotoCloseText: {
    color: colors["background/surface"],
    fontSize: 30,
    fontWeight: "300",
  },
  profilePhotoLargeWrap: {
    width: 148,
    height: 148,
    borderRadius: 74,
    overflow: "hidden",
    backgroundColor: colors["background/surface"],
    borderWidth: 2,
    borderColor: colors["background/surface"],
  },
  profilePhotoLarge: { width: "100%", height: "100%", borderRadius: 74 },
  subtitle: { marginTop: 24, fontSize: 12, color: colors["text/secondary"] },
  profileRow: {
    flexDirection: "row",
    alignItems: "center",
    height: 102,
    marginTop: 16,
    marginBottom: 0,
    gap: 16,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: "#F4F5F7",
    alignItems: "center",
    justifyContent: "center",
  },
  largeAvatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
  },
  avatarText: { fontSize: 28, color: colors["accent/primary"] },
  profileInfo: { flex: 1, gap: 5 },
  nickname: {
    fontSize: 26,
    lineHeight: 38,
    fontWeight: "500",
    color: colors["text/primary"],
  },
  username: { fontSize: 11, lineHeight: 16, color: colors["text/secondary"] },
  editProfileLink: {
    fontSize: 11,
    lineHeight: 16,
    color: colors["brand/primary"],
  },
  vipLink: { height: 42, justifyContent: "flex-start", paddingTop: 2 },
  vipText: { fontSize: 12, lineHeight: 18, color: colors["brand/primary"] },
  archiveCard: {
    minHeight: 86,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 12,
    backgroundColor: colors["accent/soft"],
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  archiveTitle: {
    fontSize: 16,
    lineHeight: 23,
    fontWeight: "500",
    color: colors["text/primary"],
  },
  archiveCount: {
    marginTop: 3,
    fontSize: 20,
    lineHeight: 29,
    fontWeight: "500",
    color: colors["text/primary"],
  },
  archiveArrow: { fontSize: 30, lineHeight: 32, color: colors["text/primary"] },
  stats: {
    flexDirection: "row",
    paddingVertical: 20,
    marginBottom: 28,
    borderWidth: 1,
    borderColor: colors["border/default"],
    borderRadius: 12,
    backgroundColor: colors["background/surface"],
  },
  stat: { flex: 1, alignItems: "center", gap: 10 },
  statValue: { fontSize: 16, color: colors["text/primary"] },
  statLabel: { fontSize: 11, color: colors["text/secondary"] },
  outlineButton: {
    minHeight: 48,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors["border/default"],
    borderRadius: 12,
    backgroundColor: colors["background/surface"],
    alignItems: "center",
    justifyContent: "center",
  },
  buttonText: { fontSize: 13, color: colors["text/primary"] },
  textMenuButton: {
    minHeight: 48,
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  textMenuLabel: { fontSize: 13, color: colors["text/primary"] },
  ticketSection: { gap: 8 },
  profileAction: {
    minHeight: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    backgroundColor: colors["background/surface"],
  },
  profileActionText: { fontSize: 16, color: colors["text/primary"] },
  ticketCount: {
    fontSize: 15,
    fontWeight: "600",
    color: colors["text/primary"],
  },
  settingsList: { marginTop: 8 },
  settingsItem: {
    height: 64,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  settingsItemText: {
    fontSize: 14,
    lineHeight: 20,
    color: colors["text/primary"],
  },
  settingsArrow: { fontSize: 24, lineHeight: 28, color: "#7C8799" },
  accountActions: {
    marginTop: 8,
    flexDirection: "row",
    gap: 12,
    paddingBottom: 8,
  },
  accountAction: { minHeight: 28, justifyContent: "center" },
  accountActionText: { fontSize: 11, color: colors["text/secondary"] },
  ticketPlaceholder: {
    minHeight: 130,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 12,
    backgroundColor: colors["background/surface"],
  },
  placeholderText: { fontSize: 12, color: colors["text/secondary"] },
  editPhotoSection: { alignItems: "center", marginTop: 8 },
  photoButton: { width: "70%" },
  form: { marginTop: 52, gap: 20 },
  field: { gap: 5 },
  label: { fontSize: 12, lineHeight: 18, color: colors["text/primary"] },
  input: {
    minHeight: 48,
    paddingHorizontal: 0,
    paddingVertical: 6,
    borderWidth: 0,
    borderBottomWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 0,
    backgroundColor: "transparent",
    fontSize: 14,
    color: colors["text/primary"],
  },
  nicknameInput: { color: colors["text/primary"] },
  usernameInput: { color: colors["text/secondary"] },
  saveButton: {
    width: 132,
    minHeight: 48,
    marginTop: 48,
    alignSelf: "flex-end",
    borderRadius: 24,
    backgroundColor: "#4354F0",
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: {
    fontSize: 13,
    fontWeight: "500",
    color: colors["background/surface"],
  },
  pressed: { opacity: 0.8 },
  bottomNav: {
    height: 80,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: colors["accent/soft"],
  },
  navButton: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  navText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#352722",
    fontWeight: "400",
    textAlign: "center",
  },
  activeTabText: {
    color: "#FFFDF8",
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    textAlign: "center",
  },
  ticketListHeader: {
    position: "relative",
    height: 58,
    paddingHorizontal: 20,
    justifyContent: "center",
  },
  ticketListBackButton: {
    position: "absolute",
    left: 16,
    top: 8,
    zIndex: 1,
    width: 32,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  ticketListBackText: {
    fontSize: 26,
    color: colors["text/primary"],
  },
  ticketListTitle: {
    position: "absolute",
    left: 0,
    right: 0,
    fontSize: 16,
    fontWeight: "500",
    color: colors["text/primary"],
    textAlign: "center",
  },
  ticketViewTabs: {
    height: 42,
    flexDirection: "row",
    paddingHorizontal: 20,
  },
  ticketViewTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  ticketViewTabText: { fontSize: 12, color: colors["text/secondary"] },
  ticketViewTabTextActive: { color: colors["text/primary"], fontWeight: "600" },
  ticketViewIndicator: {
    position: "absolute",
    bottom: 0,
    width: 54,
    height: 2,
    borderRadius: 2,
    backgroundColor: "transparent",
  },
  ticketViewIndicatorActive: { backgroundColor: colors["accent/primary"] },
  ticketTypeTabs: {
    height: 44,
    flexDirection: "row",
    paddingHorizontal: 20,
  },
  ticketTypeTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  ticketTypeTabText: { fontSize: 12, color: colors["text/secondary"] },
  ticketTypeTabTextActive: { color: colors["text/primary"], fontWeight: "600" },
  ticketTypeIndicator: {
    position: "absolute",
    bottom: 0,
    width: 32,
    height: 2,
    borderRadius: 2,
    backgroundColor: colors["accent/primary"],
  },
  ticketPeriodRow: {
    minHeight: 38,
    marginTop: 6,
    marginBottom: 4,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  ticketPeriodTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: colors["text/primary"],
  },
  monthPeriodButton: { flexDirection: "row", alignItems: "center", gap: 6 },
  monthPeriodChevron: {
    marginTop: -4,
    fontSize: 17,
    color: colors["text/secondary"],
  },
  ticketMonthDivider: {
    paddingHorizontal: 14,
    paddingTop: 2,
    fontSize: 11,
    color: colors["text/secondary"],
  },
  ticketListContent: {
    flexGrow: 1,
    gap: 14,
    paddingHorizontal: 8,
    paddingBottom: 24,
  },
  ticketCard: {
    width: "100%",
    aspectRatio: 2.5,
    flexDirection: "row",
    borderRadius: 14,
    backgroundColor: colors["background/surface"],
    overflow: "hidden",
    borderWidth: 1,
    borderColor: "#EEE5DD",
  },
  sharedTicketCard: { aspectRatio: 0.5 },
  personalTicketCard: { width: "80%", aspectRatio: 2, alignSelf: "center" },
  savedPersonalCard: { alignSelf: "center" },
  sharedTicketRowViewport: { width: "100%", height: 154, flexGrow: 0 },
  sharedTicketRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    paddingRight: 8,
  },
  sharedTicketGrid: {
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-start",
    alignItems: "flex-start",
  },
  ticketStub: {
    width: "20%",
    backgroundColor: "#E8CAC2",
    paddingHorizontal: 7,
    paddingVertical: 8,
    justifyContent: "space-between",
  },
  sharedTicketStub: { width: "100%" },
  ticketStubLogo: {
    color: colors["text/secondary"],
    fontSize: 7,
    lineHeight: 10,
  },
  ticketStubTitle: {
    flex: 1,
    color: colors["text/primary"],
    fontSize: 11,
    fontWeight: "600",
    lineHeight: 14,
    marginTop: 7,
  },
  ticketStubFooter: { gap: 5 },
  ticketStubDate: {
    color: colors["text/secondary"],
    fontSize: 7,
    lineHeight: 9,
  },
  ticketStubLocation: {
    color: colors["text/secondary"],
    fontSize: 8,
    lineHeight: 10,
  },
  ticketDashedLine: {
    width: 2,
    borderLeftWidth: 1,
    borderStyle: "dashed",
    borderColor: "#FFF8EF",
  },
  ticketPhoto: { flex: 1, position: "relative", backgroundColor: "#F1E9E1" },
  ticketImage: { width: "100%", height: "100%" },
  ticketImageEmpty: { flex: 1, backgroundColor: "#F1E9E1" },
  ticketPhotoDate: {
    position: "absolute",
    left: 6,
    bottom: 4,
    color: colors["background/surface"],
    fontSize: 7,
    textShadowColor: "rgba(0,0,0,0.65)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  ticketListLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 4,
  },
  ticketListLoadingText: {
    color: colors["text/secondary"],
    fontSize: 12,
  },
  ticketListEmpty: {
    color: colors["text/secondary"],
    textAlign: "center",
    marginTop: 40,
    fontSize: 14,
  },
  friendHeader: {
    paddingTop: 40,
    paddingBottom: 10,
    paddingHorizontal: 20,
    flexDirection: "row",
    alignItems: "center",
    gap: 13,
  },
  friendBackButton: {
    width: 40,
    height: 42,
    borderRadius: 12,
    backgroundColor: colors["background/surface"],
    alignItems: "center",
    justifyContent: "center",
  },
  friendBackText: {
    fontSize: 24,
    lineHeight: 32,
    color: colors["text/primary"],
  },
  friendTitle: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
    letterSpacing: 0.15,
    color: colors["text/primary"],
  },
});
