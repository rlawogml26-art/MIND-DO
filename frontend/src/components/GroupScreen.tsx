import TicketHeader from "./TicketHeader";
import DraftTickets, { DraftButton } from "./DraftTickets";
import {
  clearDraft,
  readDrafts,
  restoreDraft,
  type RestoredDraft,
} from "../lib/ticket-drafts";
import { BRAND_PRIMARY } from "../lib/brand-color";
import BottomNavigation, { BottomNavigationSpacer } from "./BottomNavigation";
import {
  ErrorCode,
  GROUP_ROLE_LEADER,
  type GroupDetailResponse,
  type InviteInfoResponse,
  type SharedTicketDetailResponse,
  type SharedTicketListResponse,
  type TicketTextValues,
  SLOT_STATUS_COMPLETED,
  GROUP_NAME_MAX,
  USER_GROUP_MAX,
  JOINT_TITLE_MAX,
  MEMO_FONT_IDS,
  groupNameSchema,
  jointTitleSchema,
  type DesignFontId,
} from "@mind-do/shared";
import logo from "../../assets/memo-re-wordmark-transparent.png";
import groupDefaultMascot from "../../assets/memo-re-mascot.png";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  ActivityIndicator,
  Alert,
  AppState,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextStyle,
} from "react-native";
import * as ImagePicker from "expo-image-picker";
import {
  SafeAreaView,
  useSafeAreaInsets,
} from "react-native-safe-area-context";
import TicketRenderer from "./TicketRenderer";
import { stickerUrisFromImages } from "../lib/ticket-stickers";
import { TicketPortraitModal } from "./TicketFlipPreview";
import SharedTicketEditor from "./SharedTicketEditor";
import { inviteTokenFromPath } from "../lib/invite-link";
import {
  ApiError,
  createGroup as createServerGroup,
  createGroupInvite,
  createSharedTicket,
  getGroupDetail,
  getGroupSharedTickets,
  getInvite,
  getSharedTicketDetail,
  joinGroupByInvite,
  leaveGroup,
  removeGroupMember,
  replaceSharedTicketInvitees,
  unlinkFormerMemberTicket,
  transferGroupLeader,
  unlinkFormerMemberTickets,
} from "../lib/api";
import { sharedTicketTextValues } from "../lib/ticket-text-values";
import SharedTicketFontPicker, {
  usePreviewFontFamily,
} from "./SharedTicketFontPicker";

export type JointTicket = {
  date: string;
  title: string;
  completed: number;
  invitees: number;
  sharedTicketId?: number;
  myStatus?: SharedTicketListResponse["sharedTickets"][number]["myStatus"];
};

function sortJointTicketsByDate(tickets: JointTicket[]): JointTicket[] {
  const dateKey = (date: string) => date.replace(/[^0-9]/g, "");
  return [...tickets].sort((a, b) =>
    dateKey(a.date).localeCompare(dateKey(b.date)),
  );
}

export type DemoGroup = {
  id: string;
  name: string;
  isDefault: boolean;
  members: number;
  maxMembers: number;
  tickets: JointTicket[];
  createdAt?: string;
  leaderId?: number;
  memberNames?: Record<string, string>;
  formerMembers?: GroupDetailResponse["formerMembers"];
};

const AUTO_REFRESH_MS = 5000;

type GroupScreenProps = {
  onOpenHome: () => void;
  onOpenGroups: () => void;
  onOpenTodaysTickets: (date: string) => void;
  onOpenStore: () => void;
  onOpenMy: () => void;
  groups: DemoGroup[];
  currentUserId: number;
  homeTicket?: {
    groupId: string;
    date: string;
    sharedTicketId: number | null;
  } | null;
  onGroupsChange: Dispatch<SetStateAction<DemoGroup[]>>;
  onGroupLeft: (groupId: string) => void;
  // 초대 링크로 앱이 열렸을 때 받은 토큰. 참여 화면을 열고 나면 onInviteHandled로 비운다
  inviteToken?: string | null;
  onInviteHandled?: () => void;
};

type Page =
  | "groups"
  | "drafts"
  | "group"
  | "join"
  | "newGroup"
  | "inviteLink"
  | "renameGroup"
  | "newJoint"
  | "jointDone"
  | "ticketMembers"
  | "personalTicket"
  | "duplicate"
  | "firstTicket"
  | "groupCreated"
  | "groupFail"
  | "leaveOptions"
  | "leaveDone"
  | "kickSelect"
  | "kickOptions"
  | "kickDone";
type Popup =
  | "none"
  | "more"
  | "invite"
  | "leaveConfirm"
  | "participants"
  | "memberAction"
  | "formerMemberAction"
  | "kickConfirm"
  | "kickSuccess";
type RecordChoice = "keep" | "remove";
const recordChoices: RecordChoice[] = ["keep", "remove"];
const GROUP_COVER_IMAGES_KEY = "@memore/group_cover_images_v1";

const C = {
  canvas: "#FFFFFF",
  surface: "#FFFFFF",
  primary: BRAND_PRIMARY,
  text: "#252B45",
  muted: "#7C8292",
  detailMuted: "#7C8292",
  border: "#DDE3ED",
  pink: "#F4E5DF",
  nav: "#FFFFFF",
  button: BRAND_PRIMARY,
  accent: "#EC806F",
  input: "#F5F7FB",
};

const avatarColors = [
  "#F2F3F6",
  "#F2F3F6",
  "#F2F3F6",
  "#F2F3F6",
  "#F2F3F6",
  "#F2F3F6",
];
const avatarTextColors = [
  "#303CB5",
  "#303CB5",
  "#303CB5",
  "#303CB5",
  "#303CB5",
  "#303CB5",
];
const avatarLetters = ["나", "A", "B", "C", "D", "E"];

function dateToday(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}
export function kstDate(iso: string) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(iso));
}

function fmtDate(date: string) {
  return date.replace(/-/g, ".");
}
function validDate(text: string): string | null {
  const match = /^(\d{4})[.-](\d{2})[.-](\d{2})$/.exec(text.trim());
  if (!match) return null;
  const [y, m, d] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d)
    return null;
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function JointTicketPreview({
  date,
  title,
  font,
  large = false,
}: {
  date: string;
  title?: string | null;
  font?: DesignFontId | null;
  large?: boolean;
}) {
  const previewDate = validDate(date) || dateToday();
  // 고른 공동 티켓 글꼴을 바로 보여 준다 (만든 뒤에는 바꿀 수 없어서 고를 때 확인해야 한다)
  const fontFamily = usePreviewFontFamily(font);
  const fontStyle = fontFamily
    ? ({ fontFamily, fontWeight: "normal" } satisfies TextStyle)
    : undefined;
  const dateStyle = [
    styles.jointTicketStubDate,
    large && styles.jointTicketStubDateLarge,
    fontStyle,
  ];
  return (
    <View
      style={[styles.jointTicketStub, large && styles.jointTicketStubLarge]}
    >
      <Text style={dateStyle}>{previewDate.slice(5, 7)}</Text>
      <Text style={dateStyle}>{previewDate.slice(8, 10)}</Text>
      {title ? (
        <Text
          numberOfLines={1}
          style={[
            styles.jointTicketStubCaption,
            large && styles.jointTicketStubCaptionLarge,
            fontStyle,
          ]}
        >
          {title}
        </Text>
      ) : null}
      <Text
        style={[
          styles.jointTicketStubCaption,
          large && styles.jointTicketStubCaptionLarge,
          fontStyle,
        ]}
      >
        MEMO:RE
      </Text>
    </View>
  );
}

function TextButton({
  text,
  onPress,
  disabled = false,
  outlined = false,
  compact = false,
  blue = false,
}: {
  text: string;
  onPress: () => void;
  disabled?: boolean;
  outlined?: boolean;
  compact?: boolean;
  blue?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={text}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.primaryButton,
        outlined && styles.outlinedButton,
        compact && styles.compactButton,
        blue && styles.blueButton,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text
        style={[
          styles.primaryLabel,
          outlined && styles.outlinedLabel,
          compact && styles.compactLabel,
          blue && styles.blueLabel,
        ]}
      >
        {text}
      </Text>
    </Pressable>
  );
}

function FormInput({
  label,
  value,
  onChangeText,
  placeholder,
  maxLength,
  onPress,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder: string;
  maxLength?: number;
  onPress?: () => void;
}) {
  return (
    <View style={{ gap: 8 }}>
      <Text style={styles.formLabel}>{label}</Text>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${label} 달력에서 선택`}
          onPress={onPress}
          style={[styles.formInput, styles.dateInput]}
        >
          <Text style={styles.dateInputText}>{value || placeholder}</Text>
          <Text style={styles.dateInputIcon}>▦</Text>
        </Pressable>
      ) : (
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={onChangeText}
          maxLength={maxLength}
          autoCorrect={false}
          placeholder={placeholder}
          placeholderTextColor={C.muted}
          style={styles.formInput}
        />
      )}
    </View>
  );
}

type GroupTicketDesign = { designId: string; values: TicketTextValues };

function IssuedTicketPhotos({
  uris,
  width,
}: {
  uris: string[];
  width: number;
}) {
  const [finished, setFinished] = useState<Record<number, boolean>>({});
  const pending = uris.some((_, index) => finished[index] === undefined);
  return (
    <View>
      {uris.map((uri, index) => (
        <View key={index}>
          <Image
            source={{ uri }}
            style={{ width, aspectRatio: 2.5, opacity: pending ? 0 : 1 }}
            resizeMode="contain"
            onLoad={() => setFinished((old) => ({ ...old, [index]: true }))}
            onError={() => setFinished((old) => ({ ...old, [index]: false }))}
          />
          {!pending && finished[index] === false && (
            <Text>티켓 사진을 불러오지 못했어요.</Text>
          )}
        </View>
      ))}
      {pending && (
        <ActivityIndicator
          accessibilityLabel="티켓 사진을 불러오는 중이에요."
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
}

const groupTicketMaxWidth = 68;
const groupTicketCellPadding = 4;

function TicketStub({
  ticket,
  groupName,
  index,
  onPress,
  design,
  designPending,
  width,
}: {
  ticket: JointTicket;
  groupName: string;
  index: number;
  onPress: () => void;
  design?: GroupTicketDesign | null;
  designPending: boolean;
  width: number;
}) {
  const [, month = "", day = ""] = ticket.date.split(/[.-]/);
  const colors = ["#E98270", "#9FD4BB", "#B39FE3"];
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${ticket.title || "제목 없음"} 공동 티켓 전체 보기`}
      onPress={onPress}
      style={({ pressed }) => [styles.ticketCard, pressed && styles.pressed]}
    >
      {design && width > 0 ? (
        <TicketRenderer
          designId={design.designId}
          photoUris={[]}
          values={design.values}
          width={width}
          part="stub"
          lieDown
        />
      ) : design || designPending ? (
        <View style={styles.ticketCardPlaceholder} />
      ) : (
        <View
          style={[
            styles.ticketCardFace,
            { backgroundColor: colors[index % colors.length] },
          ]}
        >
          <Text style={styles.ticketCardDate}>
            {String(Number(month)).padStart(2, "0")}.
            {String(Number(day)).padStart(2, "0")}
          </Text>
          <Text numberOfLines={1} style={styles.ticketGroupName}>
            {groupName}
          </Text>
        </View>
      )}
      <Text numberOfLines={1} style={styles.ticketCardTitle}>
        {ticket.title || "제목 없음"}
      </Text>
      <Text style={styles.ticketCardParticipants}>
        참여 {ticket.invitees}명
      </Text>
    </Pressable>
  );
}

function MemberProfiles({
  members,
  maxMembers,
  onInvite,
  letters,
}: {
  members: number;
  maxMembers: number;
  onInvite: () => void;
  letters?: string[];
}) {
  const currentLetters =
    letters ?? avatarLetters.slice(1, Math.min(members, maxMembers));
  const visibleLetters = ["나", ...currentLetters].slice(0, maxMembers);
  const count = visibleLetters.length;
  return (
    <View style={styles.membersWrap}>
      {visibleLetters.map((letter, i) => {
        const colorIndex = Math.max(0, avatarLetters.indexOf(letter));
        return (
          <View key={`member-${letter}`} style={styles.memberCell}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: avatarColors[colorIndex] },
              ]}
            >
              <Text
                style={[
                  styles.avatarLetter,
                  { color: avatarTextColors[colorIndex] },
                ]}
              >
                {letter}
              </Text>
            </View>
            <Text style={styles.avatarCaption}>
              {i === 0 ? "나" : `멤버 ${letter}`}
            </Text>
          </View>
        );
      })}
      {count < maxMembers && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="초대 링크 생성"
          onPress={onInvite}
          style={({ pressed }) => [
            styles.memberCell,
            pressed && styles.pressed,
          ]}
        >
          <View style={styles.emptyAvatar}>
            <Text style={styles.plusText}>＋</Text>
          </View>
          <Text style={styles.avatarCaption}> </Text>
        </Pressable>
      )}
    </View>
  );
}

function renderParticipantPicker({
  members,
  selectedIds,
  onToggle,
  onConfirm,
  onClose,
  pending = false,
  confirmDisabled = false,
}: {
  members: { id: string; name: string }[];
  selectedIds: string[];
  onToggle: (id: string) => void;
  onConfirm: () => void;
  onClose: () => void;
  pending?: boolean;
  confirmDisabled?: boolean;
}) {
  return (
    <View style={styles.inviteOverlay}>
      <Pressable
        onPress={onClose}
        style={StyleSheet.absoluteFill}
        accessibilityLabel="참여 멤버 선택 닫기"
      />
      <View style={styles.participantDialog}>
        <Text style={styles.participantDialogHeading}>티켓 참여 멤버 추가</Text>
        <Text style={styles.participantDialogDescription}>
          이 티켓에 함께할 멤버를 선택해 주세요.
        </Text>
        <View style={styles.participantList}>
          {members.map(({ id, name }) => {
            const selected = selectedIds.includes(id);
            return (
              <Pressable
                key={id}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                disabled={pending}
                onPress={() => onToggle(id)}
                style={[
                  styles.participantRow,
                  selected && styles.participantSelected,
                ]}
              >
                <View style={[styles.jointAvatar, styles.participantAvatar]}>
                  <Text
                    style={[
                      styles.jointAvatarText,
                      styles.participantAvatarText,
                    ]}
                  >
                    {name.slice(0, 1)}
                  </Text>
                </View>
                <Text style={styles.participantMemberText}>{name}</Text>
                <Text style={styles.participantCheck}>
                  {selected ? "✓" : ""}
                </Text>
              </Pressable>
            );
          })}
          {members.length === 0 && (
            <Text style={styles.hintText}>추가 가능한 멤버가 없어요.</Text>
          )}
        </View>
        <TextButton
          text="확인"
          onPress={onConfirm}
          disabled={pending || confirmDisabled}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="취소"
          disabled={pending}
          onPress={onClose}
          style={styles.closeDialog}
        >
          <Text style={styles.closeDialogText}>취소</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function GroupScreen({
  onOpenHome,
  onOpenGroups,
  onOpenTodaysTickets,
  onOpenMy,
  onOpenStore,
  groups,
  onGroupsChange: setGroups,
  onGroupLeft,
  currentUserId,
  homeTicket,
  inviteToken,
  onInviteHandled,
}: GroupScreenProps) {
  const [page, setPage] = useState<Page>("groups");
  const [saved, setSaved] = useState(() => readDrafts(currentUserId));
  const [fromDrafts, setFromDrafts] = useState(false);
  const [initial, setInitial] = useState<RestoredDraft>();
  const entries = saved.flatMap((d) => {
    const group = groups.find((item) => item.id === String(d.groupId));
    return group ? [{ draft: d, groupName: group.name }] : [];
  });
  function discardDraft(id: number) {
    setSaved((old) => old.filter((d) => d.sharedTicketId !== id));
    try {
      clearDraft(currentUserId, id);
    } catch {
      Alert.alert("기기에 남은 임시저장 파일을 정리하지 못했어요.");
    }
  }
  function resumeDate(date: string) {
    const d = saved.find(
      (item) =>
        String(item.groupId) === selectedGroup?.id && item.date === date,
    );
    if (!d) return false;
    void openSharedTicketMembers(d.sharedTicketId, undefined, true);
    return true;
  }
  async function editPersonal(
    detail: SharedTicketDetailResponse,
    version: number,
  ) {
    const d = saved.find(
      (item) =>
        item.sharedTicketId === detail.sharedTicketId &&
        item.groupId === detail.groupId,
    );
    try {
      const value = d ? await restoreDraft(currentUserId, d) : undefined;
      if (version !== requestVersion.current) return;
      setFromDrafts(page === "drafts");
      setInitial(value);
      setPage("personalTicket");
    } catch {
      if (version === requestVersion.current) {
        Alert.alert(
          "임시저장을 불러올 수 없어요",
          "저장된 사진을 찾을 수 없어요. 임시저장을 삭제하고 새로 만들까요?",
          [
            { text: "취소", style: "cancel" },
            {
              text: "새로 만들기",
              onPress: () => {
                if (version !== requestVersion.current) return;
                if (d) discardDraft(d.sharedTicketId);
                setFromDrafts(page === "drafts");
                setInitial(undefined);
                setPage("personalTicket");
              },
            },
          ],
        );
      }
    }
  }
  const [selectedGroupId, setSelectedGroupId] = useState("");
  const [popup, setPopup] = useState<Popup>("none");
  const [shareLink, setShareLink] = useState("");
  const [datePickerTarget, setDatePickerTarget] = useState<
    "first" | "joint" | null
  >(null);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const today = new Date();
    return new Date(today.getFullYear(), today.getMonth(), 1);
  });
  const [groupName, setGroupName] = useState("");
  const [inviteLink, setInviteLink] = useState("");
  const [firstDate, setFirstDate] = useState(fmtDate(dateToday()));
  const [firstTitle, setFirstTitle] = useState("");
  const [createdGroup, setCreatedGroup] = useState<DemoGroup | null>(null);
  const [jointDate, setJointDate] = useState(fmtDate(dateToday()));
  const [jointTitle, setJointTitle] = useState("");
  const [jointFont, setJointFont] = useState<
    (typeof MEMO_FONT_IDS)[number] | null
  >(null);
  const [selectedSlotUserId, setSelectedSlotUserId] = useState<number | null>(
    null,
  );
  const [selectedJointMembers, setSelectedJointMembers] = useState<string[]>(
    [],
  );
  const [pendingJointMembers, setPendingJointMembers] = useState<string[]>([]);
  const [duplicateDate, setDuplicateDate] = useState("");
  const [invite, setInvite] = useState<{
    token: string;
    info: InviteInfoResponse;
  } | null>(null);
  const [ticketDetail, setTicketDetail] =
    useState<SharedTicketDetailResponse | null>(null);
  const requestVersion = useRef(0);
  const [loadingTicketVersion, setLoadingTicketVersion] = useState<number>();
  const inviteeRequestPending = useRef(false);
  const [inviteePending, setInviteePending] = useState(false);
  const [inviteeEditor, setInviteeEditor] = useState<{
    sharedTicketId: number;
    candidates: GroupDetailResponse["members"];
    selected: number[];
  } | null>(null);
  const submitting = useRef(false);
  useEffect(
    () => () => {
      requestVersion.current += 1;
    },
    [],
  );
  const [leaveRecordChoice, setLeaveRecordChoice] =
    useState<RecordChoice>("keep");
  const [kickRecordChoice, setKickRecordChoice] =
    useState<RecordChoice>("keep");
  const [selectedKickMember, setSelectedKickMember] = useState<string | null>(
    null,
  );
  const [memberTab, setMemberTab] = useState<"active" | "removed">("active");
  const [groupCoverImages, setGroupCoverImages] = useState<
    Record<string, string>
  >({});
  const [newGroupCoverUri, setNewGroupCoverUri] = useState<string | null>(null);
  const leavingGroup = useRef(false);
  const [isLeavingGroup, setIsLeavingGroup] = useState(false);
  const [leftGroupDeleted, setLeftGroupDeleted] = useState(false);
  const [newLeaderName, setNewLeaderName] = useState<string | null>(null);
  const memberMenuAnchors = useRef<Record<string, View | null>>({});
  const [memberMenuPosition, setMemberMenuPosition] = useState({
    top: 0,
    left: 0,
  });
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const safeInsets = useSafeAreaInsets();
  const [removingMember, setRemovingMember] = useState(false);
  const [removingFormerRecords, setRemovingFormerRecords] = useState(false);
  const [unlinkableSharedTicketId, setUnlinkableSharedTicketId] = useState<
    number | null
  >(null);
  const removingSingleTicket = useRef(false);
  const [singleTicketRemovalPending, setSingleTicketRemovalPending] =
    useState(false);
  const transferringLeader = useRef(false);
  const [leaderTransferPending, setLeaderTransferPending] = useState(false);
  const [formerRecordTarget, setFormerRecordTarget] = useState<{
    groupId: number;
    member: GroupDetailResponse["formerMembers"][number];
  } | null>(null);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(GROUP_COVER_IMAGES_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        const parsed: unknown = JSON.parse(raw);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
          return;
        const images = Object.fromEntries(
          Object.entries(parsed).filter(
            ([id, uri]) => typeof id === "string" && typeof uri === "string",
          ),
        ) as Record<string, string>;
        setGroupCoverImages(images);
      })
      .catch(() => {
        // 이미지 캐시를 읽지 못해도 기본 마스코트로 그룹 목록을 표시합니다.
      });
    return () => {
      active = false;
    };
  }, []);

  const selectedGroup =
    groups.find((g) => g.id === selectedGroupId) ?? groups[0];
  const regularGroups = groups.filter((group) => !group.isDefault);
  const defaultGroup = groups.find((group) => group.isDefault);
  const regularGroupCount = regularGroups.length;

  async function pickGroupCoverImage(): Promise<string | null> {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "사진 권한 필요",
          "그룹 이미지를 바꾸려면 사진 접근을 허용해 주세요.",
        );
        return null;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.9,
      });
      if (result.canceled) return null;
      return result.assets[0]?.uri ?? null;
    } catch {
      Alert.alert(
        "그룹 이미지 오류",
        "이미지를 불러오지 못했어요. 다시 시도해 주세요.",
      );
      return null;
    }
  }
  async function saveGroupCoverImage(groupId: string, uri: string) {
    let storedImages: Record<string, string> = {};
    try {
      const raw = await AsyncStorage.getItem(GROUP_COVER_IMAGES_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          storedImages = Object.fromEntries(
            Object.entries(parsed).filter(
              ([, value]) => typeof value === "string",
            ),
          ) as Record<string, string>;
        }
      }
    } catch {
      // 현재 메모리 값으로 저장을 계속합니다.
    }
    const nextImages = { ...storedImages, ...groupCoverImages, [groupId]: uri };
    setGroupCoverImages(nextImages);
    await AsyncStorage.setItem(
      GROUP_COVER_IMAGES_KEY,
      JSON.stringify(nextImages),
    );
  }
  async function changeGroupCover(group: DemoGroup) {
    // 고정 그룹은 그룹 목록에서 편집 가능한 이미지 카드로 표시하지 않습니다.
    if (group.isDefault) return;
    const uri = await pickGroupCoverImage();
    if (!uri) return;
    try {
      await saveGroupCoverImage(group.id, uri);
    } catch {
      Alert.alert(
        "그룹 이미지 저장 오류",
        "이미지를 저장하지 못했어요. 다시 시도해 주세요.",
      );
    }
  }
  async function chooseNewGroupCover() {
    const uri = await pickGroupCoverImage();
    if (uri) setNewGroupCoverUri(uri);
  }
  useEffect(() => {
    const hasUnsortedTickets = groups.some((group) => {
      const sorted = sortJointTicketsByDate(group.tickets);
      return group.tickets.some((ticket, index) => ticket !== sorted[index]);
    });
    if (!hasUnsortedTickets) return;
    setGroups((current) =>
      current.map((group) => ({
        ...group,
        tickets: sortJointTicketsByDate(group.tickets),
      })),
    );
  }, [groups, setGroups]);

  const isGroupLeader =
    selectedGroup?.leaderId === currentUserId && !selectedGroup.isDefault;
  const currentMemberLetters = Object.keys(selectedGroup?.memberNames ?? {});
  const selectedKickMemberName = selectedKickMember
    ? selectedGroup?.memberNames?.[selectedKickMember]
    : undefined;
  const groupTicketsForDisplay = useMemo(
    () => selectedGroup?.tickets ?? [],
    [selectedGroup],
  );
  const formerMembers = selectedGroup?.formerMembers ?? [];
  const sortedTickets = useMemo(() => {
    return [...groupTicketsForDisplay].sort((a, b) => {
      if (a.sharedTicketId !== undefined && b.sharedTicketId !== undefined) {
        return b.sharedTicketId - a.sharedTicketId;
      }
      return b.date.localeCompare(a.date);
    });
  }, [groupTicketsForDisplay]);
  const [ticketGridWidth, setTicketGridWidth] = useState(0);
  const designScope = JSON.stringify([currentUserId, selectedGroup?.id]);
  const [ticketDesigns, setTicketDesigns] = useState<{
    scope: string;
    entries: Partial<Record<number, GroupTicketDesign | null>>;
  }>({ scope: "", entries: {} });
  useEffect(() => {
    if (page !== "group") return;
    let active = true;
    async function loadTicketDesigns() {
      for (const ticket of sortedTickets) {
        if (!active) return;
        if (!ticket.sharedTicketId || ticket.myStatus !== SLOT_STATUS_COMPLETED)
          continue;
        const detail = await getSharedTicketDetail(ticket.sharedTicketId).catch(
          () => null,
        );
        if (!active) return;
        const design = detail?.slots.find(
          (slot) => slot.userId === currentUserId,
        )?.ticket?.design;
        const sharedTicketId = ticket.sharedTicketId;
        const entry =
          design && detail
            ? {
                designId: design.designId,
                values: sharedTicketTextValues(detail),
              }
            : null;
        setTicketDesigns((current) => {
          const entries = current.scope === designScope ? current.entries : {};
          if (!detail && entries[sharedTicketId] !== undefined) return current;
          return {
            scope: designScope,
            entries: { ...entries, [sharedTicketId]: entry },
          };
        });
      }
    }
    void loadTicketDesigns();
    return () => {
      active = false;
    };
  }, [page, sortedTickets, currentUserId, designScope]);
  const calendarYear = calendarMonth.getFullYear();
  const calendarMonthIndex = calendarMonth.getMonth();
  const calendarDaysInMonth = new Date(
    calendarYear,
    calendarMonthIndex + 1,
    0,
  ).getDate();
  const calendarFirstWeekday = new Date(
    calendarYear,
    calendarMonthIndex,
    1,
  ).getDay();
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: calendarFirstWeekday }, () => null),
    ...Array.from({ length: calendarDaysInMonth }, (_, index) => index + 1),
  ];
  while (calendarCells.length % 7 !== 0) calendarCells.push(null);
  const currentMonthStart = new Date(
    new Date().getFullYear(),
    new Date().getMonth(),
    1,
  );
  const canAdvanceCalendar =
    calendarMonth.getTime() < currentMonthStart.getTime();

  async function loadGroup(id: number) {
    const [detail, list] = await Promise.all([
      getGroupDetail(id),
      getGroupSharedTickets(id),
    ]);
    const group: DemoGroup = {
      id: String(id),
      name: detail.name,
      isDefault: detail.isDefault,
      members: detail.memberCount,
      maxMembers: detail.maxMembers,
      createdAt: kstDate(detail.createdAt),
      leaderId: detail.leaderId,
      formerMembers: detail.formerMembers,
      memberNames: Object.fromEntries(
        detail.members
          .filter((member) => member.userId !== currentUserId)
          .map((member) => [String(member.userId), member.name]),
      ),
      tickets: list.sharedTickets.map((ticket) => ({
        date: ticket.ticketDate,
        title: ticket.title ?? "",
        completed: ticket.completedCount,
        invitees: ticket.slotCount,
        sharedTicketId: ticket.sharedTicketId,
        myStatus: ticket.myStatus,
      })),
    };
    return group;
  }

  // 다른 멤버의 참여·새 공동 티켓·발권은 서버가 알려 주지 않는다. 그룹 상세와 전체 보기(티켓 확대 포함)가
  // 떠 있는 동안 주기적으로, 그리고 앱으로 돌아올 때(카톡 공유 후 등) 바로 다시 받는다
  const refreshGroupId = page === "group" ? selectedGroupId : "";
  const refreshTicketId =
    page === "ticketMembers" || page === "personalTicket"
      ? (ticketDetail?.sharedTicketId ?? null)
      : null;
  const openedFromHome = homeTicket != null;
  const accessGroupId =
    refreshGroupId || (refreshTicketId ? selectedGroupId : "");
  useEffect(() => {
    if (!refreshGroupId && refreshTicketId === null) return;
    let active = true;
    // 응답이 주기보다 늦으면 같은 대상에 요청이 겹쳐 늦게 온 옛 응답이 새 내용을 덮을 수 있어 하나씩만 보낸다
    let groupPending = false;
    let ticketPending = false;
    const lostAccess = (error: unknown) =>
      error instanceof ApiError && error.status === 404;
    // 강퇴 등으로 볼 권한이 없어지면 서버가 404를 준다. 보고 있던 사진·정보를 닫고 그룹 목록으로 돌아간다
    const closeLostGroup = () => {
      active = false;
      requestVersion.current += 1;
      if (accessGroupId) onGroupLeft(accessGroupId);
      setSelectedGroupId("");
      setTicketDetail(null);
      setSelectedSlotUserId(null);
      setUnlinkableSharedTicketId(null);
      setPopup("none");
      // 홈에서 공동 티켓으로 들어왔으면 그룹 목록이 아니라 홈으로 돌아간다 (그룹 목록 + homeTicket이면 로딩 화면에 머문다)
      if (openedFromHome) onOpenHome();
      else setPage("groups");
      Alert.alert("그룹을 볼 수 없어요", "이 그룹의 멤버가 아니에요.");
    };
    const refresh = () => {
      if (!active || AppState.currentState !== "active") return;
      const version = requestVersion.current;
      const current = () => active && version === requestVersion.current;
      if (refreshGroupId && !groupPending) {
        groupPending = true;
        void loadGroup(Number(refreshGroupId))
          .then(
            (group) => {
              if (!current()) return;
              setGroups((previous) => {
                const before = previous.find((entry) => entry.id === group.id);
                if (!before) return previous;
                // 바뀐 게 없으면 그대로 두어 화면을 다시 그리지 않는다
                if (JSON.stringify(before) === JSON.stringify(group))
                  return previous;
                return previous.map((entry) =>
                  entry.id === group.id ? group : entry,
                );
              });
            },
            (error: unknown) => {
              // 일시적인 오류는 다음 주기에 다시 시도한다
              if (current() && lostAccess(error)) closeLostGroup();
            },
          )
          .finally(() => {
            groupPending = false;
          });
      }
      if (refreshTicketId !== null && !ticketPending) {
        ticketPending = true;
        void getSharedTicketDetail(refreshTicketId)
          .then(async (detail) => {
            if (!current()) return;
            setTicketDetail((before) =>
              before?.sharedTicketId !== detail.sharedTicketId ||
              JSON.stringify(before) === JSON.stringify(detail)
                ? before
                : detail,
            );
            // 탈퇴 멤버 기록이 새로 생기거나 그룹장이 바뀌면 연결 제거 버튼 표시도 다시 정한다
            if (
              !detail.slots.some((slot) => !slot.isCurrentMember && slot.ticket)
            ) {
              setUnlinkableSharedTicketId(null);
              return;
            }
            const { myRole } = await getGroupDetail(detail.groupId);
            if (!current()) return;
            setUnlinkableSharedTicketId(
              myRole === GROUP_ROLE_LEADER ? detail.sharedTicketId : null,
            );
          })
          .catch((error: unknown) => {
            if (current() && lostAccess(error)) closeLostGroup();
          })
          .finally(() => {
            ticketPending = false;
          });
      }
    };
    const timer = setInterval(refresh, AUTO_REFRESH_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") refresh();
    });
    return () => {
      active = false;
      clearInterval(timer);
      subscription.remove();
    };
    // loadGroup·onGroupLeft·onOpenHome은 렌더마다 새로 만들어지지만 바깥 값(currentUserId·setGroups·부모 상태 변경)만 쓰므로 대상이 바뀔 때만 다시 건다
  }, [refreshGroupId, refreshTicketId, accessGroupId, openedFromHome]);

  function updateGroup(group: DemoGroup) {
    setGroups((previous) =>
      previous.some((entry) => entry.id === group.id)
        ? previous.map((entry) => (entry.id === group.id ? group : entry))
        : [...previous, group],
    );
  }

  async function openGroup(
    id: string,
    entry?: NonNullable<GroupScreenProps["homeTicket"]>,
  ) {
    if (entry?.sharedTicketId) {
      requestVersion.current += 1;
      setSelectedGroupId(id);
      setPopup("none");
      await openSharedTicketMembers(entry.sharedTicketId, onOpenHome, true);
      return;
    }
    const version = ++requestVersion.current;
    try {
      const group = await loadGroup(Number(id));
      if (version !== requestVersion.current) return;
      updateGroup(group);
      setSelectedGroupId(id);
      setPopup("none");
      if (!entry) {
        setPage("group");
        return;
      }
      const sharedTicketId =
        entry.sharedTicketId ??
        group.tickets.find((ticket) => ticket.date === entry.date)
          ?.sharedTicketId;
      if (sharedTicketId) {
        await openSharedTicketMembers(sharedTicketId, onOpenHome, true);
      } else {
        startNewJoint(entry.date);
      }
    } catch {
      if (version === requestVersion.current) {
        Alert.alert("그룹 불러오기 오류", "그룹 정보를 불러오지 못했어요.");
        if (entry) onOpenHome();
      }
    }
  }
  function returnFromJoint() {
    if (homeTicket) onOpenHome();
    else setPage("group");
  }

  function back() {
    if (removingMember || leavingGroup.current) return;
    requestVersion.current += 1;
    if (popup !== "none") {
      setPopup("none");
      return;
    }
    if (page === "groups") {
      onOpenHome();
      return;
    }
    if (
      page === "drafts" ||
      page === "newGroup" ||
      page === "inviteLink" ||
      page === "group"
    ) {
      setPage("groups");
      return;
    }
    if (page === "renameGroup") {
      setPage("group");
      return;
    }
    if (page === "firstTicket") {
      setPage("newGroup");
      return;
    }
    if (page === "groupCreated" || page === "groupFail") {
      setPage("groups");
      return;
    }
    if (
      page === "newJoint" ||
      page === "jointDone" ||
      page === "ticketMembers"
    ) {
      returnFromJoint();
      return;
    }
    if (page === "duplicate") {
      setPage("newJoint");
      return;
    }
    if (page === "kickOptions") {
      setPage("kickSelect");
      return;
    }
    if (page === "kickSelect" || page === "leaveOptions") {
      setPage("group");
      return;
    }
    if (page === "leaveDone" || page === "kickDone") {
      setPage("groups");
      return;
    }
    setPage("group");
  }
  function getDate(raw: string): string | null {
    const date = validDate(raw);
    if (!date) {
      Alert.alert("날짜 확인", "날짜를 YYYY.MM.DD 형식으로 입력해 주세요.");
      return null;
    }
    if (date > dateToday()) {
      Alert.alert("미래 날짜는 선택할 수 없어요");
      return null;
    }
    return date;
  }
  function newGroup() {
    if (regularGroupCount >= USER_GROUP_MAX) {
      Alert.alert(
        "그룹 수 제한",
        `기본 그룹을 제외하고 최대 ${USER_GROUP_MAX}개까지 참여할 수 있어요.`,
      );
      return;
    }
    setGroupName("");
    setNewGroupCoverUri(null);
    setFirstDate(fmtDate(dateToday()));
    setFirstTitle("");
    setCreatedGroup(null);
    setPage("newGroup");
  }
  function openInviteLink() {
    setInviteLink("");
    setPage("inviteLink");
  }
  async function confirmInviteLink() {
    let token: string | null = null;
    try {
      const link = new URL(inviteLink.trim());
      if (link.protocol === "https:")
        token = inviteTokenFromPath(link.pathname);
    } catch {
      token = null;
    }
    if (!token) {
      Alert.alert("초대 링크를 확인해 주세요");
      return;
    }
    await openInviteToken(token);
  }
  // 붙여넣기 참여와 링크로 열린 경우가 같이 쓴다: 초대 정보를 불러와 참여 화면("그룹 참여하기")을 연다
  async function openInviteToken(token: string) {
    if (submitting.current) return;
    const version = requestVersion.current;
    submitting.current = true;
    try {
      const info = await getInvite(token);
      if (version !== requestVersion.current) return;
      if (info.alreadyMember) {
        Alert.alert(
          "이미 참여 중인 그룹이에요",
          `${info.groupName} 그룹에 이미 들어와 있어요.`,
        );
        return;
      }
      setInvite({ token, info });
      setPage("join");
    } catch {
      if (version === requestVersion.current)
        Alert.alert("유효한 초대 링크를 확인해 주세요");
    } finally {
      submitting.current = false;
    }
  }
  function startRenameGroup() {
    if (!selectedGroup || selectedGroup.isDefault) return;
    setGroupName(selectedGroup.name);
    setPopup("none");
    setPage("renameGroup");
  }
  function saveGroupName() {
    if (!selectedGroup) return;
    const nextName = groupNameSchema.safeParse(groupName.trim());
    if (!nextName.success) {
      Alert.alert(
        "그룹 이름을 확인해 주세요",
        `그룹 이름은 1~${GROUP_NAME_MAX}자까지 입력할 수 있어요.`,
      );
      return;
    }
    setGroups((old) =>
      old.map((group) =>
        group.id === selectedGroup.id
          ? { ...group, name: nextName.data }
          : group,
      ),
    );
    setPage("group");
  }
  async function createGroup() {
    if (createdGroup || submitting.current) return;
    const name = groupNameSchema.safeParse(groupName);
    if (!name.success) {
      Alert.alert(
        "그룹 이름을 확인해 주세요",
        `그룹 이름은 1~${GROUP_NAME_MAX}자까지 입력할 수 있어요.`,
      );
      return;
    }
    if (regularGroupCount >= USER_GROUP_MAX) {
      setPage("groupFail");
      return;
    }
    submitting.current = true;
    let item: DemoGroup;
    try {
      const group = await createServerGroup({ name: name.data });
      item = {
        id: String(group.groupId),
        name: group.name,
        createdAt: kstDate(group.createdAt),
        isDefault: group.isDefault,
        members: group.memberCount,
        maxMembers: group.maxMembers,
        leaderId: group.leaderId,
        tickets: [],
      };
    } catch {
      Alert.alert("그룹 만들기 오류", "그룹을 만들지 못했어요.");
      return;
    } finally {
      submitting.current = false;
    }
    if (newGroupCoverUri) {
      try {
        await saveGroupCoverImage(item.id, newGroupCoverUri);
      } catch {
        Alert.alert(
          "그룹 이미지 저장 오류",
          "그룹은 만들지만 이미지는 저장하지 못했어요.",
        );
      }
    }
    setGroups((old) => [...old, item]);
    setCreatedGroup(item);
    setPage("groupCreated");
  }
  async function createJoint() {
    if (!selectedGroup || submitting.current) return;
    const date = getDate(jointDate);
    if (!date) return;
    if (resumeDate(date)) return;
    const title = jointTitleSchema.safeParse(jointTitle);
    if (!title.success) {
      Alert.alert(
        "제목 확인",
        `제목은 최대 ${JOINT_TITLE_MAX}자까지 입력할 수 있어요.`,
      );
      return;
    }
    if (selectedGroup.tickets.some((t) => t.date === date)) {
      setDuplicateDate(date);
      setPage("duplicate");
      return;
    }
    submitting.current = true;
    try {
      const groupId = Number(selectedGroup.id);
      const result = await createSharedTicket(groupId, {
        ticketDate: date,
        title: title.data || null,
        font: jointFont,
        inviteeIds: [currentUserId, ...selectedJointMembers.map(Number)],
      });
      const group = await loadGroup(groupId);
      updateGroup(group);
      setTicketDetail(result);
      setPage("jointDone");
    } catch (error: unknown) {
      if (
        error instanceof ApiError &&
        error.code === ErrorCode.SHARED_TICKET_DATE_TAKEN
      ) {
        setDuplicateDate(date);
        setPage("duplicate");
      } else {
        Alert.alert(
          "공동 티켓 만들기 오류",
          "공동 티켓을 만들거나 목록을 갱신하지 못했어요.",
        );
      }
    } finally {
      submitting.current = false;
    }
  }
  function startNewJoint(date = dateToday()) {
    setJointDate(fmtDate(date));
    setJointTitle("");
    setJointFont(null);
    setSelectedJointMembers([]);
    setPage("newJoint");
  }
  function openParticipants() {
    setPendingJointMembers(selectedJointMembers);
    setPopup("participants");
  }
  function toggleJointMember(letter: string) {
    setPendingJointMembers((old) =>
      old.includes(letter)
        ? old.filter((item) => item !== letter)
        : [...old, letter],
    );
  }
  function openDatePicker(target: "first" | "joint") {
    const currentValue = target === "first" ? firstDate : jointDate;
    const parsed = validDate(currentValue);
    const base = parsed ? new Date(`${parsed}T00:00:00`) : new Date();
    setCalendarMonth(new Date(base.getFullYear(), base.getMonth(), 1));
    setDatePickerTarget(target);
  }
  function chooseCalendarDay(day: number) {
    const chosenIso = calendarDateIso(day);
    if (chosenIso > dateToday()) return;
    const formatted = fmtDate(chosenIso);
    if (datePickerTarget === "first") setFirstDate(formatted);
    if (datePickerTarget === "joint") {
      setJointDate(formatted);
      resumeDate(chosenIso);
    }
    setDatePickerTarget(null);
  }
  function calendarDateIso(day: number) {
    return `${calendarYear}-${String(calendarMonthIndex + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  }
  function isSelectedCalendarDay(day: number) {
    const date = datePickerTarget === "first" ? firstDate : jointDate;
    return validDate(date) === calendarDateIso(day);
  }
  async function joinInvite() {
    if (!invite?.info.canJoin || submitting.current) return;
    submitting.current = true;
    try {
      const result = await joinGroupByInvite(invite.token);
      await openGroup(String(result.groupId));
      setInvite(null);
    } catch {
      Alert.alert("그룹 참여 오류", "그룹에 참여하지 못했어요.");
    } finally {
      submitting.current = false;
    }
  }

  function openShareInvite() {
    requestVersion.current += 1;
    setShareLink("");
    setPopup("invite");
  }

  async function generateShareLink() {
    if (!selectedGroup || selectedGroup.isDefault || submitting.current) return;
    const version = requestVersion.current;
    submitting.current = true;
    try {
      const { inviteUrl } = await createGroupInvite(Number(selectedGroup.id));
      if (version === requestVersion.current) setShareLink(inviteUrl);
    } catch {
      if (version === requestVersion.current) {
        Alert.alert("초대 링크 오류", "그룹 초대 링크를 만들지 못했어요.");
      }
    } finally {
      submitting.current = false;
    }
  }

  async function shareInvite() {
    if (!shareLink) return;
    try {
      await Share.share({ message: shareLink });
    } catch {
      Alert.alert("공유하기 오류", "그룹 초대 링크를 공유하지 못했어요.");
    }
  }

  useEffect(() => {
    if (homeTicket) {
      void openGroup(homeTicket.groupId, homeTicket);
    }
  }, [homeTicket]);

  useEffect(() => {
    if (!inviteToken) return;
    onInviteHandled?.();
    void openInviteToken(inviteToken);
    // 토큰이 새로 들어올 때만 연다 (열고 나면 부모가 토큰을 비운다)
  }, [inviteToken]);

  async function openTicketMembers(ticket: JointTicket) {
    if (ticket.sharedTicketId)
      await openSharedTicketMembers(ticket.sharedTicketId);
  }

  async function openSharedTicketMembers(
    sharedTicketId: number,
    onFailure?: () => void,
    resume = false,
  ) {
    const version = ++requestVersion.current;
    setLoadingTicketVersion(version);
    setUnlinkableSharedTicketId(null);
    try {
      const detail = await getSharedTicketDetail(sharedTicketId);
      if (version !== requestVersion.current) return;
      setTicketDetail(detail);
      const slot = detail.slots.find(
        (item) => item.isCurrentMember && item.userId === currentUserId,
      );
      const hasDraft = saved.some(
        (item) => item.sharedTicketId === detail.sharedTicketId,
      );
      if (hasDraft && slot?.ticket) discardDraft(detail.sharedTicketId);
      setSelectedGroupId(String(detail.groupId));
      setSelectedSlotUserId(null);
      setJointDate(fmtDate(detail.ticketDate));
      setJointTitle(detail.title ?? "");
      if (page !== "drafts") setPage("ticketMembers");
      if (resume && hasDraft) {
        if (page === "drafts" && !homeTicket) {
          // 목록에서 바로 들어왔을 때도 뒤로 가면 그룹의 전체 티켓을 보여 준다.
          void loadGroup(detail.groupId)
            .then((group) => {
              if (version === requestVersion.current) updateGroup(group);
            })
            .catch(() => {
              if (version === requestVersion.current)
                Alert.alert("그룹 목록을 갱신하지 못했어요.");
            });
        }
        if (slot && !slot.ticket) await editPersonal(detail, version);
        else
          Alert.alert(
            slot?.ticket
              ? "이미 발권한 티켓이에요."
              : "현재 초대된 티켓이 아니에요.",
          );
        return;
      }
      if (detail.slots.some((slot) => !slot.isCurrentMember && slot.ticket)) {
        void getGroupDetail(detail.groupId).then(
          ({ myRole }) => {
            if (
              version === requestVersion.current &&
              myRole === GROUP_ROLE_LEADER
            ) {
              setUnlinkableSharedTicketId(detail.sharedTicketId);
            }
          },
          () => {},
        );
      }
    } catch {
      if (version === requestVersion.current) {
        Alert.alert("티켓 조회 오류", "티켓을 불러오지 못했어요.");
        onFailure?.();
      }
    } finally {
      setLoadingTicketVersion((loading) =>
        loading === version ? undefined : loading,
      );
    }
  }
  function closeInviteeEditor() {
    if (!inviteeRequestPending.current) setInviteeEditor(null);
  }

  async function runInviteeRequest(action: (version: number) => Promise<void>) {
    if (inviteeRequestPending.current) return;
    const version = requestVersion.current;
    inviteeRequestPending.current = true;
    setInviteePending(true);
    try {
      await action(version);
    } catch {
      if (version === requestVersion.current) {
        Alert.alert(
          "초대자를 추가하지 못했어요.",
          "그룹 멤버와 권한을 확인하고 다시 시도해 주세요.",
        );
      }
    } finally {
      inviteeRequestPending.current = false;
      setInviteePending(false);
    }
  }

  function openInviteeEditor(detail: SharedTicketDetailResponse) {
    if (!detail.canEdit) return;
    return runInviteeRequest(async (version) => {
      const group = await getGroupDetail(detail.groupId);
      if (version !== requestVersion.current) return;
      const existing = new Set(detail.slots.map((slot) => slot.userId));
      setInviteeEditor({
        sharedTicketId: detail.sharedTicketId,
        candidates: group.members.filter(
          (member) => !existing.has(member.userId),
        ),
        selected: [],
      });
    });
  }

  function addTicketInvitees() {
    if (!inviteeEditor?.selected.length) return;
    const { sharedTicketId, selected } = inviteeEditor;
    return runInviteeRequest(async (version) => {
      const detail = await getSharedTicketDetail(sharedTicketId);
      if (version !== requestVersion.current) return;
      if (!detail.canEdit) throw new Error("초대자 수정 권한이 바뀌었어요.");
      if (detail.slots.some((slot) => !slot.isCurrentMember)) {
        Alert.alert(
          "초대자를 추가할 수 없어요.",
          "탈퇴한 멤버의 티켓 연결을 먼저 정리해 주세요.",
        );
        return;
      }
      const existingIds = detail.slots.map((slot) => slot.userId);
      const inviteeIds = [...new Set([...existingIds, ...selected])];
      const updated =
        inviteeIds.length === existingIds.length
          ? detail
          : await replaceSharedTicketInvitees(sharedTicketId, inviteeIds);
      if (version !== requestVersion.current) return;
      setTicketDetail(updated);
      setInviteeEditor(null);
      const group = await loadGroup(updated.groupId).catch(() => null);
      if (group && version === requestVersion.current) updateGroup(group);
    });
  }

  function startLeave() {
    if (!selectedGroup || selectedGroup.isDefault) return;
    setPopup("none");
    setLeaveRecordChoice("keep");
    setLeftGroupDeleted(false);
    setNewLeaderName(null);
    setPage("leaveOptions");
  }

  async function finishLeave() {
    if (
      leavingGroup.current ||
      !selectedGroup ||
      selectedGroup.isDefault ||
      selectedGroup.id !== selectedGroupId
    )
      return;

    const group = selectedGroup;
    leavingGroup.current = true;
    setIsLeavingGroup(true);
    requestVersion.current += 1;
    try {
      const { groupId, groupDeleted, newLeaderId } = await leaveGroup(
        Number(group.id),
        leaveRecordChoice === "keep",
      );
      onGroupLeft(String(groupId));
      setLeftGroupDeleted(groupDeleted);
      if (newLeaderId !== null) {
        setNewLeaderName(group.memberNames?.[String(newLeaderId)] ?? null);
      }
      setSelectedGroupId("");
      setPopup("none");
      setPage("leaveDone");
    } catch (error: unknown) {
      let message = "잠시 후 다시 시도해 주세요.";
      if (error instanceof ApiError) {
        if (error.code === ErrorCode.DEFAULT_GROUP_NOT_ALLOWED) {
          message = "기본 그룹에서는 나갈 수 없어요.";
        } else if (error.code === ErrorCode.GROUP_NOT_FOUND) {
          message = "참여 중인 그룹을 찾을 수 없어요.";
        } else if (error.status === 401) {
          message = "로그인 상태를 확인해 주세요.";
        }
      }
      Alert.alert("그룹을 나가지 못했어요.", message);
    } finally {
      leavingGroup.current = false;
      setIsLeavingGroup(false);
    }
  }

  function startKick() {
    if (selectedGroup?.isDefault) return;
    setPopup("none");
    setSelectedKickMember(null);
    setKickRecordChoice("keep");
    setMemberTab("active");
    setPage("kickSelect");
  }

  function openMemberMenu(
    anchorKey: string,
    menu: "memberAction" | "formerMemberAction",
  ) {
    memberMenuAnchors.current[anchorKey]?.measureInWindow(
      (x, y, width, height) => {
        const below = y + height - safeInsets.top + 4;
        const menuHeight = menu === "memberAction" ? 98 : 58;
        const bottom = windowHeight - safeInsets.top - safeInsets.bottom;
        setMemberMenuPosition({
          top:
            below + menuHeight <= bottom
              ? below
              : Math.max(0, y - safeInsets.top - menuHeight - 4),
          left: Math.max(8, Math.min(windowWidth - 188, x + width - 180)),
        });
        setPopup(menu);
      },
    );
  }

  function confirmLeaderTransfer() {
    if (
      !selectedGroup ||
      !isGroupLeader ||
      !selectedKickMember ||
      !selectedKickMemberName
    )
      return;
    const groupId = Number(selectedGroup.id);
    const userId = Number(selectedKickMember);
    const name = selectedKickMemberName;
    setPopup("none");
    Alert.alert(
      "그룹장을 위임할까요?",
      `${name}님에게 그룹장 권한을 넘기고 일반 멤버로 남아요.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "위임",
          onPress: () => void finishLeaderTransfer(groupId, userId, name),
        },
      ],
    );
  }

  async function finishLeaderTransfer(
    groupId: number,
    userId: number,
    name: string,
  ) {
    if (transferringLeader.current) return;
    transferringLeader.current = true;
    setLeaderTransferPending(true);
    try {
      const result = await transferGroupLeader(groupId, userId);
      setGroups((previous) =>
        previous.map((group) =>
          group.id === String(result.groupId)
            ? { ...group, leaderId: result.leaderId }
            : group,
        ),
      );
      setSelectedKickMember(null);
      Alert.alert("그룹장을 위임했어요.", `${name}님이 새 그룹장이 되었어요.`);
    } catch (error: unknown) {
      let message = "다시 시도해 주세요.";
      if (error instanceof ApiError) {
        if (error.code === ErrorCode.NOT_GROUP_LEADER) {
          message = "그룹장만 권한을 넘길 수 있어요.";
        } else if (
          error.code === ErrorCode.MEMBER_NOT_FOUND ||
          error.code === ErrorCode.GROUP_NOT_FOUND
        ) {
          message = "그룹과 멤버 상태를 다시 확인해 주세요.";
        } else if (error.status === 401) {
          message = "로그인 상태를 확인해 주세요.";
        }
      }
      Alert.alert("그룹장을 위임하지 못했어요.", message);
    } finally {
      transferringLeader.current = false;
      setLeaderTransferPending(false);
    }
  }

  function confirmFormerMemberRecordRemoval(
    groupId: number,
    member: GroupDetailResponse["formerMembers"][number],
  ) {
    Alert.alert(
      "그룹에서 티켓 기록을 제거할까요?",
      `${member.name}님의 티켓을 이 그룹에서 모두 제거해요. 원본은 멤버의 개인 보관함에 남아요.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "그룹에서 제거",
          style: "destructive",
          onPress: () => void removeFormerMemberRecords(groupId, member.userId),
        },
      ],
    );
  }

  async function removeFormerMemberRecords(groupId: number, userId: number) {
    setRemovingFormerRecords(true);
    try {
      const { unlinkedCount } = await unlinkFormerMemberTickets(
        groupId,
        userId,
      );
      try {
        updateGroup(await loadGroup(groupId));
      } catch {
        Alert.alert("기록은 제거했지만 그룹을 새로고침하지 못했어요.");
        return;
      }
      Alert.alert(
        unlinkedCount > 0
          ? `그룹에서 티켓 ${unlinkedCount}개를 제거했어요.`
          : "그룹에 남아 있는 티켓이 없어요.",
      );
    } catch (error: unknown) {
      Alert.alert(
        "티켓 기록을 제거하지 못했어요.",
        error instanceof ApiError && error.code === ErrorCode.NOT_GROUP_LEADER
          ? "그룹장만 기록을 제거할 수 있어요."
          : "멤버 상태를 확인하고 다시 시도해 주세요.",
      );
    } finally {
      setRemovingFormerRecords(false);
    }
  }
  function confirmSingleFormerTicketRemoval(
    detail: SharedTicketDetailResponse,
    slot: SharedTicketDetailResponse["slots"][number],
  ) {
    if (
      removingSingleTicket.current ||
      unlinkableSharedTicketId !== detail.sharedTicketId ||
      slot.isCurrentMember ||
      !slot.ticket
    )
      return;
    Alert.alert(
      "이 티켓을 그룹에서 제거할까요?",
      `${slot.name}님의 이 티켓만 그룹에서 빠져요. 원본은 개인 보관함에 남아요.`,
      [
        { text: "취소", style: "cancel" },
        {
          text: "그룹에서 제거",
          style: "destructive",
          onPress: () =>
            void removeSingleFormerTicket(
              detail.groupId,
              detail.sharedTicketId,
              slot.userId,
            ),
        },
      ],
    );
  }

  async function removeSingleFormerTicket(
    groupId: number,
    sharedTicketId: number,
    userId: number,
  ) {
    if (removingSingleTicket.current) return;
    removingSingleTicket.current = true;
    setSingleTicketRemovalPending(true);
    const version = requestVersion.current;
    try {
      const result = await unlinkFormerMemberTicket(
        groupId,
        sharedTicketId,
        userId,
      );
      setTicketDetail((current) =>
        current?.sharedTicketId === result.sharedTicketId
          ? {
              ...current,
              slots: current.slots.filter(
                (slot) => slot.userId !== result.targetUserId,
              ),
            }
          : current,
      );
      await loadGroup(result.groupId).then(
        (group) => {
          if (version === requestVersion.current) updateGroup(group);
        },
        () => {},
      );
    } catch (error: unknown) {
      if (version !== requestVersion.current) return;
      let message = "잠시 후 다시 시도해 주세요.";
      if (error instanceof ApiError) {
        if (error.code === ErrorCode.NOT_GROUP_LEADER) {
          setUnlinkableSharedTicketId(null);
          message = "그룹장만 티켓 연결을 제거할 수 있어요.";
        } else if (error.status === 400 || error.status === 404) {
          message = "그룹과 멤버 상태를 확인하고 다시 시도해 주세요.";
        } else if (error.status === 401) {
          message = "로그인 상태를 확인해 주세요.";
        }
      }
      Alert.alert("티켓 연결을 제거하지 못했어요.", message);
    } finally {
      removingSingleTicket.current = false;
      setSingleTicketRemovalPending(false);
    }
  }

  async function finishKick() {
    if (
      removingMember ||
      !selectedGroup ||
      !selectedKickMember ||
      !currentMemberLetters.includes(selectedKickMember)
    )
      return;
    setRemovingMember(true);
    try {
      const { groupId, removedUserId, memberCount } = await removeGroupMember(
        Number(selectedGroup.id),
        Number(selectedKickMember),
        kickRecordChoice === "remove",
      );
      try {
        updateGroup(await loadGroup(groupId));
        setPopup("kickSuccess");
      } catch {
        setGroups((groups) =>
          groups.map((group) => {
            if (group.id !== String(groupId)) return group;
            const memberNames = { ...group.memberNames };
            delete memberNames[String(removedUserId)];
            return { ...group, members: memberCount, memberNames };
          }),
        );
        setPopup("none");
        Alert.alert(
          "멤버를 내보냈어요.",
          "그룹 정보를 새로고침하지 못했어요. 그룹을 다시 열어 주세요.",
        );
      }
    } catch (error: unknown) {
      Alert.alert(
        "멤버를 내보내지 못했어요.",
        error instanceof ApiError && error.code === ErrorCode.NOT_GROUP_LEADER
          ? "그룹장만 멤버를 내보낼 수 있어요."
          : "멤버 상태를 확인하고 다시 시도해 주세요.",
      );
    } finally {
      setRemovingMember(false);
    }
  }

  const countText = `${regularGroupCount}/${USER_GROUP_MAX}`;
  const isDetail = page === "group";
  const isForm =
    page === "newGroup" ||
    page === "inviteLink" ||
    page === "renameGroup" ||
    page === "firstTicket" ||
    page === "newJoint" ||
    page === "duplicate";

  function renderTicket(
    slot: SharedTicketDetailResponse["slots"][number],
    width: number,
  ) {
    if (!ticketDetail || !slot.ticket) return null;
    const { ticket } = slot;
    const photoUris = ticket.photos.map((photo) => photo.url);
    if (ticket.design) {
      return (
        <TicketRenderer
          designId={ticket.design.designId}
          stickers={ticket.design.stickers}
          stickerUris={stickerUrisFromImages(ticket.stickerImages)}
          photoUris={photoUris}
          width={width}
          lieDown
          showPhotoLoading
          values={sharedTicketTextValues(ticketDetail)}
        />
      );
    }
    return (
      <IssuedTicketPhotos
        key={JSON.stringify(photoUris)}
        uris={photoUris}
        width={width}
      />
    );
  }

  if (page === "drafts") {
    return (
      <View style={styles.safe}>
        <TicketHeader
          title="임시저장함"
          backLabel="그룹 목록으로 돌아가기"
          onBack={back}
        />
        <DraftTickets
          entries={entries}
          userId={currentUserId}
          width={Math.min(372, windowWidth - 48)}
          onOpen={(id) => void openSharedTicketMembers(id, undefined, true)}
          onDelete={discardDraft}
        />
      </View>
    );
  }
  if (page === "personalTicket" && ticketDetail) {
    return (
      <SharedTicketEditor
        userId={currentUserId}
        initial={initial}
        onSaved={() => {
          setSaved(readDrafts(currentUserId));
          setInitial(undefined);
          if (homeTicket) onOpenGroups();
          setPage("drafts");
        }}
        onCompleted={() => discardDraft(ticketDetail.sharedTicketId)}
        detail={ticketDetail}
        onOpenTodaysTickets={() => onOpenTodaysTickets(ticketDetail.ticketDate)}
        onClose={() => setPage(fromDrafts ? "drafts" : "ticketMembers")}
        onIssued={() => {
          const ticket = selectedGroup?.tickets.find(
            (entry) => entry.sharedTicketId === ticketDetail.sharedTicketId,
          );
          setPage("group");
          if (ticket) void openTicketMembers(ticket);
          if (selectedGroup) {
            void loadGroup(Number(selectedGroup.id))
              .then(updateGroup)
              .catch(() => {});
          }
        }}
      />
    );
  }

  if (
    (homeTicket && page === "groups") ||
    loadingTicketVersion === requestVersion.current
  ) {
    return (
      <View style={styles.safe}>
        <TicketHeader
          title="공동 티켓"
          backLabel={homeTicket ? "홈으로 돌아가기" : "뒤로 가기"}
          onBack={() => {
            if (homeTicket) back();
            else {
              requestVersion.current += 1;
              setLoadingTicketVersion(undefined);
            }
          }}
        />
        <ActivityIndicator
          accessibilityLabel="공동 티켓을 불러오는 중이에요."
          style={styles.flex}
        />
      </View>
    );
  }

  if (page === "ticketMembers" && ticketDetail) {
    const selectedTicket = ticketDetail.slots.find(
      (slot) => slot.userId === selectedSlotUserId,
    )?.ticket;
    const ticketWidth = Math.min(360, windowWidth - 24);
    return (
      <View style={styles.safe}>
        <TicketHeader
          title="공동 티켓"
          backLabel={homeTicket ? "홈으로 돌아가기" : "그룹 티켓으로 돌아가기"}
          onBack={back}
        />
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.memberTicketContent}
          showsVerticalScrollIndicator={false}
        >
          <View>
            <View style={styles.memberTicketHeading}>
              <View>
                <Text style={styles.detailSectionTitle}>전체 보기</Text>
                <Text style={styles.memberTicketSubtitle}>
                  {fmtDate(ticketDetail.ticketDate)} · {ticketDetail.title}
                </Text>
              </View>
              {ticketDetail.canEdit && (
                <TextButton
                  text="참여 멤버 추가"
                  disabled={inviteePending}
                  compact
                  blue
                  onPress={() => void openInviteeEditor(ticketDetail)}
                />
              )}
            </View>
          </View>
          {ticketDetail.slots.map((slot) => (
            <View key={slot.userId} style={styles.memberTicketRow}>
              <Text>{slot.userId === currentUserId ? "나" : slot.name}</Text>
              {unlinkableSharedTicketId === ticketDetail.sharedTicketId &&
                !slot.isCurrentMember &&
                slot.ticket && (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${slot.name}님 티켓 연결 제거`}
                    disabled={singleTicketRemovalPending}
                    onPress={() =>
                      confirmSingleFormerTicketRemoval(ticketDetail, slot)
                    }
                    style={styles.memberActionButton}
                  >
                    <Text style={styles.leaveText}>이 티켓 연결 제거</Text>
                  </Pressable>
                )}
              {slot.ticket ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${slot.name} 티켓 보기`}
                  style={styles.memberTicketPreview}
                  onPress={() => {
                    setSelectedSlotUserId(slot.userId);
                  }}
                >
                  {renderTicket(slot, ticketWidth)}
                </Pressable>
              ) : slot.userId === currentUserId && slot.isCurrentMember ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() =>
                    void editPersonal(ticketDetail, ++requestVersion.current)
                  }
                  style={[
                    styles.emptyMemberTicketSlot,
                    { width: ticketWidth, aspectRatio: 2.5 },
                  ]}
                >
                  <Text style={styles.emptyMemberTicketText}>
                    {saved.some(
                      (d) => d.sharedTicketId === ticketDetail.sharedTicketId,
                    )
                      ? "임시저장 이어서 만들기"
                      : "내 티켓 만들기"}
                  </Text>
                </Pressable>
              ) : (
                <View
                  style={[
                    styles.emptyMemberTicketSlot,
                    { width: ticketWidth, aspectRatio: 2.5 },
                  ]}
                >
                  <Text style={styles.emptyMemberTicketText}>
                    아직 티켓을 만들지 않았어요
                  </Text>
                </View>
              )}
            </View>
          ))}
        </ScrollView>
        {inviteeEditor?.sharedTicketId === ticketDetail.sharedTicketId && (
          <Modal transparent visible onRequestClose={closeInviteeEditor}>
            <SafeAreaView style={styles.flex} mode="margin">
              {renderParticipantPicker({
                members: inviteeEditor.candidates.map((member) => ({
                  id: String(member.userId),
                  name: member.name,
                })),
                selectedIds: inviteeEditor.selected.map(String),
                onToggle: (id) => {
                  const userId = Number(id);
                  setInviteeEditor(
                    (editor) =>
                      editor && {
                        ...editor,
                        selected: editor.selected.includes(userId)
                          ? editor.selected.filter(
                              (selectedId) => selectedId !== userId,
                            )
                          : [...editor.selected, userId],
                      },
                  );
                },
                onConfirm: () => void addTicketInvitees(),
                onClose: closeInviteeEditor,
                pending: inviteePending,
                confirmDisabled: inviteeEditor.selected.length === 0,
              })}
            </SafeAreaView>
          </Modal>
        )}
        {selectedTicket && (
          <TicketPortraitModal
            ticket={{ ...selectedTicket, visitDate: ticketDetail.ticketDate }}
            values={sharedTicketTextValues(ticketDetail)}
            onClose={() => setSelectedSlotUserId(null)}
          />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.safe, page === "groups" && styles.groupsSafe]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {page === "groups" ? (
          <>
            <ScrollView
              style={styles.flex}
              contentContainerStyle={styles.homeContent}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.homeTop}>
                <Image
                  source={logo}
                  style={styles.logo}
                  resizeMode="contain"
                  accessibilityLabel="MEMO:RE 로고"
                />
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <DraftButton
                    count={entries.length}
                    onPress={() => setPage("drafts")}
                  />
                  <View
                    accessible
                    accessibilityLabel="알림"
                    style={styles.notificationButton}
                  >
                    <View style={styles.bellIcon}>
                      <View style={styles.bellHandle} />
                      <View style={styles.bellBody} />
                      <View style={styles.bellBase} />
                      <View style={styles.bellClapper} />
                    </View>
                  </View>
                </View>
              </View>
              <Text style={styles.groupPageTitle}>그룹</Text>
              {defaultGroup && (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${defaultGroup.name} 그룹 상세`}
                  onPress={() => openGroup(defaultGroup.id)}
                  style={styles.personalCard}
                >
                  <View style={styles.personalAvatar}>
                    <Text style={styles.personalAvatarText}>
                      {defaultGroup.name.trim().slice(0, 1) || "나"}
                    </Text>
                  </View>
                  <View style={styles.personalCopy}>
                    <Text style={styles.personalTitle}>
                      {defaultGroup.name}
                    </Text>
                    <Text style={styles.personalSub}>나만의 티켓 보관함</Text>
                  </View>
                </Pressable>
              )}
              <View style={styles.groupSectionHeader}>
                <Text style={styles.myGroupsHeading}>
                  나의 그룹 {countText}
                </Text>
                <View style={styles.groupHeaderActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="초대 링크로 참여"
                    onPress={openInviteLink}
                    style={({ pressed }) => [
                      styles.inviteLinkEntryButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={styles.inviteLinkEntryText}>
                      초대 링크 참여
                    </Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="새 그룹 만들기"
                    onPress={newGroup}
                    disabled={regularGroupCount >= USER_GROUP_MAX}
                    style={({ pressed }) => [
                      styles.newGroupButton,
                      pressed && styles.pressed,
                      regularGroupCount >= USER_GROUP_MAX && styles.disabled,
                    ]}
                  >
                    <Text style={styles.newGroupButtonText}>＋ 새 그룹</Text>
                  </Pressable>
                </View>
              </View>
              <View style={styles.groupCards}>
                {regularGroups.map((group) => {
                  const imageUri = groupCoverImages[group.id];
                  return (
                    <Pressable
                      key={group.id}
                      accessibilityRole="button"
                      accessibilityLabel={`${group.name} 그룹 상세`}
                      onPress={() => openGroup(group.id)}
                      style={({ pressed }) => [
                        styles.groupCard,
                        pressed && styles.pressed,
                      ]}
                    >
                      <View style={styles.groupCoverButton}>
                        <Image
                          source={
                            imageUri ? { uri: imageUri } : groupDefaultMascot
                          }
                          style={styles.groupCoverImage}
                          resizeMode={imageUri ? "cover" : "contain"}
                        />
                      </View>
                      <View style={styles.groupCardInfo}>
                        <Text numberOfLines={1} style={styles.groupCardTitle}>
                          {group.name}
                        </Text>
                        <Text style={styles.groupCardMembers}>
                          멤버 {Math.min(group.members, group.maxMembers)}/
                          {group.maxMembers}
                        </Text>
                        <Text style={styles.groupCardDate}>
                          {fmtDate(
                            group.createdAt ||
                              group.tickets[0]?.date ||
                              dateToday(),
                          )}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
                {regularGroupCount === 0 && (
                  <Text style={styles.hintText}>
                    아직 그룹이 없어요. 새 그룹을 만들어 보세요.
                  </Text>
                )}
              </View>
              <BottomNavigationSpacer />
            </ScrollView>
            <BottomNavigation
              activeTab="group"
              onSelect={(tab) => {
                if (tab === "home") onOpenHome();
                else if (tab === "my") onOpenMy();
                else if (tab === "store") onOpenStore();
              }}
            />
          </>
        ) : (
          <>
            {page === "newJoint" ||
            page === "jointDone" ||
            page === "duplicate" ||
            page === "firstTicket" ? (
              <TicketHeader
                title="공동 티켓"
                backLabel="뒤로가기"
                onBack={back}
              />
            ) : (
              <View
                style={[
                  styles.detailHeader,
                  isDetail && styles.groupDetailHeader,
                  (page === "newGroup" || page === "inviteLink") &&
                    styles.newGroupHeader,
                  page === "kickSelect" && styles.memberManagementHeader,
                ]}
              >
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="뒤로가기"
                  onPress={back}
                  style={[
                    styles.backBox,
                    (isDetail ||
                      page === "newGroup" ||
                      page === "inviteLink") &&
                      styles.groupDetailBackBox,
                  ]}
                >
                  <Text style={styles.backLabel}>‹</Text>
                </Pressable>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.detailHeaderTitle,
                    (isDetail ||
                      page === "newGroup" ||
                      page === "inviteLink") &&
                      styles.groupDetailHeaderTitle,
                    (page === "newGroup" || page === "inviteLink") &&
                      styles.newGroupHeaderTitle,
                    (page === "kickSelect" || page === "renameGroup") &&
                      styles.memberManagementHeaderTitle,
                  ]}
                >
                  {page === "newGroup"
                    ? "새 그룹 만들기"
                    : page === "inviteLink"
                      ? "그룹 초대"
                      : page === "renameGroup"
                        ? "그룹 이름 변경"
                        : page === "kickSelect"
                          ? "멤버 관리"
                          : ""}
                </Text>
                {isDetail && selectedGroup?.isDefault ? (
                  <View style={styles.ellipsisBox} />
                ) : isDetail ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="그룹 더보기"
                    onPress={() => {
                      setPopup(popup === "more" ? "none" : "more");
                    }}
                    style={[styles.ellipsisBox, styles.groupDetailEllipsisBox]}
                  >
                    <Text style={[styles.ellipsis, styles.groupDetailEllipsis]}>
                      •••
                    </Text>
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.ellipsisBox,
                      (page === "newGroup" || page === "inviteLink") &&
                        styles.newGroupHeaderSpacer,
                    ]}
                  />
                )}
              </View>
            )}
            {isDetail && selectedGroup ? (
              <>
                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={styles.detailContent}
                  showsVerticalScrollIndicator={false}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${selectedGroup.name} 그룹 이미지 변경`}
                    accessibilityHint="사진 보관함에서 그룹 대표 이미지를 선택합니다"
                    onPress={() => void changeGroupCover(selectedGroup)}
                    style={({ pressed }) => [
                      styles.groupRoomCover,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Image
                      source={
                        groupCoverImages[selectedGroup.id]
                          ? { uri: groupCoverImages[selectedGroup.id] }
                          : groupDefaultMascot
                      }
                      style={styles.groupRoomCoverImage}
                      resizeMode={
                        groupCoverImages[selectedGroup.id] ? "cover" : "contain"
                      }
                    />
                  </Pressable>
                  <Text style={styles.groupRoomName}>{selectedGroup.name}</Text>
                  {!selectedGroup.isDefault && (
                    <View style={styles.memberSection}>
                      <View style={styles.inlineTitle}>
                        <Text
                          style={[
                            styles.detailSectionTitle,
                            styles.groupDetailSectionTitle,
                          ]}
                        >
                          참여자
                        </Text>
                        <Text style={styles.sectionCount}>
                          {Math.min(
                            selectedGroup.members,
                            selectedGroup.maxMembers,
                          )}
                          /{selectedGroup.maxMembers}
                        </Text>
                      </View>
                      <MemberProfiles
                        members={selectedGroup.members}
                        maxMembers={selectedGroup.maxMembers}
                        letters={currentMemberLetters}
                        onInvite={() =>
                          selectedGroup.isDefault
                            ? newGroup()
                            : openShareInvite()
                        }
                      />
                    </View>
                  )}
                  <View style={styles.ticketSection}>
                    <View style={styles.ticketSectionHeader}>
                      <Text
                        style={[
                          styles.detailSectionTitle,
                          styles.groupDetailSectionTitle,
                        ]}
                      >
                        공동 티켓
                      </Text>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="새 티켓"
                        onPress={() => startNewJoint()}
                        style={({ pressed }) => [
                          styles.newTicketButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.newTicketButtonText}>
                          ＋ 새 티켓
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                  <View
                    style={styles.ticketGrid}
                    onLayout={({ nativeEvent }) =>
                      setTicketGridWidth(nativeEvent.layout.width)
                    }
                  >
                    {sortedTickets.map((ticket, index) => {
                      const sharedTicketId =
                        ticket.myStatus === SLOT_STATUS_COMPLETED
                          ? ticket.sharedTicketId
                          : undefined;
                      const design =
                        sharedTicketId !== undefined &&
                        ticketDesigns.scope === designScope
                          ? ticketDesigns.entries[sharedTicketId]
                          : undefined;
                      return (
                        <View
                          key={`${ticket.sharedTicketId ?? ticket.date}`}
                          style={styles.ticketGridCell}
                        >
                          <TicketStub
                            ticket={ticket}
                            groupName={selectedGroup.name}
                            index={index}
                            onPress={() => openTicketMembers(ticket)}
                            design={design}
                            designPending={
                              sharedTicketId !== undefined &&
                              design === undefined
                            }
                            width={Math.min(
                              groupTicketMaxWidth,
                              ticketGridWidth / 4 - groupTicketCellPadding * 2,
                            )}
                          />
                        </View>
                      );
                    })}
                    {sortedTickets.length === 0 && (
                      <Text style={styles.noTicketText}>
                        표시할 공동 티켓이 없어요.
                      </Text>
                    )}
                  </View>
                  <BottomNavigationSpacer />
                </ScrollView>
                <BottomNavigation
                  activeTab="group"
                  onSelect={(tab) => {
                    if (tab === "home") onOpenHome();
                    else if (tab === "my") onOpenMy();
                    else if (tab === "store") onOpenStore();
                  }}
                />
              </>
            ) : page === "join" ? (
              <>
                <View style={styles.joinBody}>
                  <Text style={styles.joinHeading}>
                    {invite?.info.groupName}에 초대받았어요
                  </Text>
                  <Text style={styles.joinSubtitle}>
                    비공개 그룹 · 멤버 {invite?.info.memberCount}명
                  </Text>
                </View>
                <View style={styles.formBottom}>
                  {invite?.info.canJoin ? (
                    <TextButton text="그룹 참여하기" onPress={joinInvite} />
                  ) : (
                    <Text style={styles.joinSubtitle}>
                      이 그룹에 참여할 수 없어요.
                    </Text>
                  )}
                </View>
              </>
            ) : page === "kickSelect" ? (
              <>
                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={styles.memberManagementContent}
                  showsVerticalScrollIndicator={false}
                >
                  <View
                    style={[styles.memberTabs, styles.memberManagementTabs]}
                  >
                    <Pressable
                      onPress={() => setMemberTab("active")}
                      style={[
                        styles.memberTab,
                        styles.memberManagementTab,
                        memberTab === "active" &&
                          styles.memberManagementTabSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.memberTabText,
                          styles.memberManagementTabText,
                          memberTab === "active" &&
                            styles.memberManagementTabTextActive,
                        ]}
                      >
                        참여 중 · {currentMemberLetters.length + 1}
                      </Text>
                      {memberTab === "active" && (
                        <View style={styles.memberManagementTabIndicator} />
                      )}
                    </Pressable>
                    <Pressable
                      onPress={() => setMemberTab("removed")}
                      style={[
                        styles.memberTab,
                        styles.memberManagementTab,
                        memberTab === "removed" &&
                          styles.memberManagementTabSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.memberTabText,
                          styles.memberManagementTabText,
                          memberTab === "removed" &&
                            styles.memberManagementTabTextActive,
                        ]}
                      >
                        탈퇴 멤버 · {formerMembers.length}
                      </Text>
                      {memberTab === "removed" && (
                        <View style={styles.memberManagementTabIndicator} />
                      )}
                    </Pressable>
                  </View>
                  <View style={styles.memberManageList}>
                    {memberTab === "removed" && formerMembers.length === 0 && (
                      <Text style={styles.noTicketText}>
                        표시할 탈퇴 멤버가 없어요.
                      </Text>
                    )}
                    {memberTab === "active"
                      ? Object.entries(selectedGroup?.memberNames ?? {}).map(
                          ([memberId, name]) => (
                            <View
                              key={`member-${memberId}`}
                              style={[
                                styles.managedMemberRow,
                                styles.memberManagementCard,
                              ]}
                            >
                              <View
                                style={[
                                  styles.jointAvatar,
                                  styles.managedAvatar,
                                  styles.memberManagementAvatar,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.jointAvatarText,
                                    styles.memberManagementAvatarText,
                                  ]}
                                >
                                  {name.slice(0, 1)}
                                </Text>
                              </View>
                              <View style={styles.managedMemberInfo}>
                                <Text
                                  style={[
                                    styles.memberManageText,
                                    styles.memberManagementName,
                                  ]}
                                >
                                  {name}
                                </Text>
                                {selectedGroup?.leaderId ===
                                  Number(memberId) && (
                                  <Text style={styles.memberManagementDate}>
                                    그룹장
                                  </Text>
                                )}
                              </View>
                              {isGroupLeader && (
                                <Pressable
                                  disabled={leaderTransferPending}
                                  ref={(node) => {
                                    memberMenuAnchors.current[memberId] = node;
                                  }}
                                  accessibilityRole="button"
                                  accessibilityLabel={`${name}님 관리`}
                                  onPress={() => {
                                    setSelectedKickMember(memberId);
                                    openMemberMenu(memberId, "memberAction");
                                  }}
                                  style={[
                                    styles.managedMemberMenu,
                                    styles.memberManagementMenu,
                                  ]}
                                >
                                  <Text
                                    style={[
                                      styles.memberManageDots,
                                      styles.memberManagementDots,
                                    ]}
                                  >
                                    ⋮
                                  </Text>
                                </Pressable>
                              )}
                            </View>
                          ),
                        )
                      : formerMembers.map((member) => (
                          <View
                            key={member.userId}
                            style={[
                              styles.managedMemberRow,
                              styles.memberManagementCard,
                            ]}
                          >
                            <View
                              style={[
                                styles.jointAvatar,
                                styles.managedAvatar,
                                styles.memberManagementAvatar,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.jointAvatarText,
                                  styles.memberManagementAvatarText,
                                ]}
                              >
                                {member.name.slice(0, 1)}
                              </Text>
                            </View>
                            <View style={styles.managedMemberInfo}>
                              <Text
                                style={[
                                  styles.memberManageText,
                                  styles.memberManagementName,
                                ]}
                              >
                                {member.name}
                              </Text>
                              <Text
                                style={[
                                  styles.managedMemberDate,
                                  styles.memberManagementDate,
                                ]}
                              >
                                탈퇴한 멤버
                              </Text>
                            </View>
                            {isGroupLeader && (
                              <Pressable
                                ref={(node) => {
                                  memberMenuAnchors.current[
                                    `former-${member.userId}`
                                  ] = node;
                                }}
                                accessibilityRole="button"
                                accessibilityLabel={`${member.name}님의 티켓 기록 메뉴`}
                                disabled={
                                  removingFormerRecords || leaderTransferPending
                                }
                                onPress={() => {
                                  if (!selectedGroup) return;
                                  setFormerRecordTarget({
                                    groupId: Number(selectedGroup.id),
                                    member,
                                  });
                                  openMemberMenu(
                                    `former-${member.userId}`,
                                    "formerMemberAction",
                                  );
                                }}
                                style={[
                                  styles.managedMemberMenu,
                                  styles.memberManagementMenu,
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.memberManageDots,
                                    styles.memberManagementDots,
                                  ]}
                                >
                                  ⋮
                                </Text>
                              </Pressable>
                            )}
                          </View>
                        ))}
                  </View>
                </ScrollView>
              </>
            ) : page === "leaveOptions" || page === "kickOptions" ? (
              <>
                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={styles.decisionContent}
                  showsVerticalScrollIndicator={false}
                >
                  <Text style={styles.decisionHeading}>
                    {page === "leaveOptions"
                      ? "그룹에서 나갈까요?"
                      : `${selectedKickMemberName ?? "멤버"}님을 내보낼까요?`}
                  </Text>
                  <View style={styles.decisionOptions}>
                    {recordChoices.map((choice) => {
                      const isLeave = page === "leaveOptions";
                      const selected =
                        (isLeave ? leaveRecordChoice : kickRecordChoice) ===
                        choice;
                      const title = isLeave
                        ? choice === "keep"
                          ? "그룹에 내 기록 남겨두기"
                          : "그룹에서 내 기록 제거"
                        : choice === "keep"
                          ? "그룹 기록에 남기기"
                          : "그룹 기록에서 제거";
                      const description =
                        choice === "keep"
                          ? "그룹에 개인 티켓 연결 유지"
                          : "그룹에서 멤버의 개인 티켓 제거";
                      return (
                        <Pressable
                          key={choice}
                          accessibilityRole="radio"
                          accessibilityLabel={`${title}, ${description}`}
                          accessibilityState={{ selected }}
                          disabled={isLeave && isLeavingGroup}
                          onPress={() =>
                            isLeave
                              ? setLeaveRecordChoice(choice)
                              : setKickRecordChoice(choice)
                          }
                          style={({ pressed }) => [
                            styles.decisionOption,
                            selected && styles.decisionOptionSelected,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.decisionOptionTitle}>
                            {title}
                          </Text>
                          <Text style={styles.decisionOptionSubtitle}>
                            {description}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.decisionNote}>
                    {page === "leaveOptions"
                      ? "그룹 기록에서 제거해도 내 티켓은 개인 보관함에 남아요."
                      : "그룹 기록에서 제거해도 멤버의 티켓은 개인 보관함에 남아요."}
                  </Text>
                </ScrollView>
                <View style={styles.decisionFooter}>
                  <Text style={styles.decisionWarning}>
                    ※ {page === "leaveOptions" ? "나가기" : "내보내기"} 이후에는
                    변경할 수 없어요
                  </Text>
                  <TextButton
                    text={
                      page === "leaveOptions"
                        ? isLeavingGroup
                          ? "나가는 중…"
                          : "나가기"
                        : "내보내기"
                    }
                    onPress={page === "leaveOptions" ? finishLeave : finishKick}
                    disabled={
                      page === "leaveOptions" ? isLeavingGroup : removingMember
                    }
                  />
                </View>
              </>
            ) : page === "leaveDone" || page === "kickDone" ? (
              <>
                <View style={styles.finishedContent}>
                  <Text style={styles.finishedHeading}>bye bye</Text>
                  {newLeaderName && page === "leaveDone" ? (
                    <View style={styles.newLeaderBlock}>
                      <Text style={styles.finishedDescription}>
                        새로운 그룹장
                      </Text>
                      <View style={styles.newLeaderAvatar}>
                        <Text style={styles.newLeaderInitial}>
                          {newLeaderName.slice(0, 1)}
                        </Text>
                      </View>
                      <Text style={styles.newLeaderLabel}>{newLeaderName}</Text>
                    </View>
                  ) : (
                    <Text style={styles.finishedDescription}>
                      {page === "leaveDone"
                        ? leftGroupDeleted
                          ? "나가기가 완료되고 그룹이 삭제되었어요."
                          : "나가기가 완료되었어요."
                        : "내보내기가 완료되었어요."}
                    </Text>
                  )}
                </View>
                <View style={styles.formBottom}>
                  <TextButton
                    text="그룹 목록으로"
                    onPress={() => {
                      setNewLeaderName(null);
                      setPage("groups");
                    }}
                  />
                </View>
              </>
            ) : page === "jointDone" && selectedGroup ? (
              <>
                <View style={[styles.formContent, styles.createdContent]}>
                  <Text style={[styles.formHeading, styles.jointDoneGroupName]}>
                    {selectedGroup.name}
                  </Text>
                  <View style={styles.createdCenter}>
                    <Text style={styles.jointDoneHeading}>
                      공동 티켓 발권 완료
                    </Text>
                    <JointTicketPreview
                      date={jointDate}
                      title={ticketDetail?.title}
                      font={ticketDetail?.font}
                      large
                    />
                    <Text style={styles.createdCaption}>
                      {selectedGroup.name}의 공동 티켓을 만들었어요!
                    </Text>
                  </View>
                </View>
                <View style={[styles.formBottom, styles.createdActions]}>
                  <TextButton
                    text="공동 티켓 보기"
                    onPress={() => {
                      const date = validDate(jointDate);
                      const ticket = selectedGroup.tickets.find(
                        (entry) => entry.date === date,
                      );
                      if (ticket) void openTicketMembers(ticket);
                    }}
                  />
                  <TextButton
                    text="나가기"
                    outlined
                    onPress={returnFromJoint}
                  />
                </View>
              </>
            ) : page === "groupCreated" && createdGroup ? (
              <>
                <View style={[styles.formContent, styles.createdContent]}>
                  <Text style={styles.formHeading}>그룹을 만들었어요</Text>
                  <View style={styles.createdCenter}>
                    <Image
                      source={
                        groupCoverImages[createdGroup.id]
                          ? { uri: groupCoverImages[createdGroup.id] }
                          : groupDefaultMascot
                      }
                      style={styles.createdGroupCover}
                      resizeMode={
                        groupCoverImages[createdGroup.id] ? "cover" : "contain"
                      }
                    />
                    <Text style={styles.createdGroupName}>
                      {createdGroup.name}
                    </Text>
                    <Text style={styles.createdCaption}>
                      그룹방에서 새로운 기록을 시작해 보세요.
                    </Text>
                  </View>
                </View>
                <View style={[styles.formBottom, styles.createdActions]}>
                  <TextButton
                    text="그룹방 열기"
                    onPress={() => openGroup(createdGroup.id)}
                  />
                  <TextButton
                    text="나가기"
                    outlined
                    onPress={() => setPage("groups")}
                  />
                </View>
              </>
            ) : page === "groupFail" ? (
              <>
                <View style={styles.finishedContent}>
                  <Text style={styles.finishedHeading}>
                    그룹을 만들지 못했어요
                  </Text>
                  <Text
                    style={styles.finishedDescription}
                  >{`기본 그룹을 제외하고 최대 ${USER_GROUP_MAX}개까지 참여할 수 있어요.`}</Text>
                </View>
                <View style={styles.formBottom}>
                  <TextButton
                    text="그룹 목록으로"
                    onPress={() => setPage("groups")}
                  />
                </View>
              </>
            ) : isForm ? (
              <>
                <ScrollView
                  style={styles.flex}
                  contentContainerStyle={[
                    styles.formContent,
                    page === "newGroup" && styles.newGroupContent,
                    page === "inviteLink" && styles.inviteLinkContent,
                  ]}
                  keyboardShouldPersistTaps="handled"
                >
                  {(page === "firstTicket" || page === "duplicate") && (
                    <Text style={styles.formHeading}>
                      {page === "firstTicket"
                        ? "첫 공동 티켓 만들기"
                        : "이미 기록이 있는 날짜예요"}
                    </Text>
                  )}
                  {page === "newGroup" && (
                    <View style={styles.newGroupForm}>
                      <View style={styles.newGroupNameBlock}>
                        <Text style={styles.newGroupLabel}>그룹 이름</Text>
                        <TextInput
                          accessibilityLabel="그룹 이름"
                          value={groupName}
                          onChangeText={setGroupName}
                          maxLength={GROUP_NAME_MAX}
                          autoCorrect={false}
                          placeholder="그룹 이름을 입력해 주세요"
                          placeholderTextColor="#A0A4AD"
                          style={styles.newGroupNameInput}
                        />
                        <Text style={styles.newGroupCounter}>
                          {groupName.length}/{GROUP_NAME_MAX}
                        </Text>
                      </View>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="그룹 이미지 선택"
                        accessibilityHint="사진 보관함에서 그룹방 이미지를 선택합니다"
                        onPress={() => void chooseNewGroupCover()}
                        style={({ pressed }) => [
                          styles.newGroupCoverPicker,
                          pressed && styles.pressed,
                        ]}
                      >
                        {newGroupCoverUri ? (
                          <Image
                            source={{ uri: newGroupCoverUri }}
                            style={styles.newGroupCoverPreview}
                            resizeMode="cover"
                          />
                        ) : (
                          <Image
                            source={groupDefaultMascot}
                            style={styles.newGroupMascot}
                            resizeMode="contain"
                          />
                        )}
                        <Text
                          style={[
                            styles.newGroupCoverLabel,
                            newGroupCoverUri &&
                              styles.newGroupCoverLabelOnImage,
                          ]}
                        >
                          {newGroupCoverUri
                            ? "이미지를 눌러 변경"
                            : "새로운 기록의 시작"}
                        </Text>
                      </Pressable>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="그룹 만들기"
                        onPress={() => void createGroup()}
                        disabled={!groupName.trim()}
                        style={({ pressed }) => [
                          styles.newGroupCreateButton,
                          !groupName.trim() &&
                            styles.newGroupCreateButtonDisabled,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.newGroupCreateButtonText}>
                          그룹 만들기
                        </Text>
                      </Pressable>
                    </View>
                  )}
                  {page === "inviteLink" && (
                    <View style={styles.inviteLinkForm}>
                      <Text style={styles.inviteLinkLabel}>초대 링크</Text>
                      <TextInput
                        accessibilityLabel="초대 링크"
                        value={inviteLink}
                        onChangeText={setInviteLink}
                        autoCapitalize="none"
                        autoCorrect={false}
                        keyboardType="url"
                        placeholder="초대 링크를 입력해 주세요"
                        placeholderTextColor="#8A8E99"
                        style={styles.inviteLinkInput}
                      />
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="초대 링크 확인"
                        onPress={confirmInviteLink}
                        style={({ pressed }) => [
                          styles.inviteLinkConfirmButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.inviteLinkConfirmText}>확인</Text>
                      </Pressable>
                    </View>
                  )}
                  {page === "renameGroup" && (
                    <View style={styles.formStack}>
                      <FormInput
                        label={`그룹 이름 · 최대 ${GROUP_NAME_MAX}자`}
                        value={groupName}
                        onChangeText={setGroupName}
                        placeholder="그룹 이름"
                        maxLength={GROUP_NAME_MAX}
                      />
                    </View>
                  )}
                  {page === "firstTicket" && (
                    <View style={styles.formStack}>
                      <FormInput
                        label="날짜"
                        value={firstDate}
                        onChangeText={setFirstDate}
                        placeholder="YYYY.MM.DD"
                        onPress={() => openDatePicker("first")}
                      />
                      <FormInput
                        label={`제목 · 선택 · 최대 ${JOINT_TITLE_MAX}자`}
                        value={firstTitle}
                        onChangeText={setFirstTitle}
                        placeholder="제목"
                        maxLength={JOINT_TITLE_MAX}
                      />
                    </View>
                  )}
                  {page === "newJoint" && (
                    <View style={styles.jointCreateContent}>
                      <JointTicketPreview
                        date={jointDate}
                        title={jointTitle.trim()}
                        font={jointFont}
                      />

                      <View style={styles.jointCreateField}>
                        <Text style={styles.jointCreateLabel}>날짜</Text>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="공동 티켓 날짜 선택"
                          onPress={() => openDatePicker("joint")}
                          style={styles.jointCreateDateField}
                        >
                          <Text style={styles.jointCreateValue}>
                            {jointDate || "YYYY.MM.DD"}
                          </Text>
                        </Pressable>
                      </View>

                      <View style={styles.jointCreateField}>
                        <Text style={styles.jointCreateLabel}>제목 · 선택</Text>
                        <TextInput
                          accessibilityLabel="공동 티켓 제목"
                          value={jointTitle}
                          onChangeText={setJointTitle}
                          placeholder="제목을 입력해 주세요"
                          placeholderTextColor="#A0A4AD"
                          maxLength={JOINT_TITLE_MAX}
                          style={styles.jointCreateTitleInput}
                        />
                        <Text style={styles.jointCreateCounter}>
                          {jointTitle.length} / {JOINT_TITLE_MAX}
                        </Text>
                      </View>

                      <SharedTicketFontPicker
                        value={jointFont}
                        onChange={setJointFont}
                      />

                      {!selectedGroup?.isDefault && (
                        <View style={styles.jointCreateMembers}>
                          <View style={styles.jointCreateMemberHeading}>
                            <Text style={styles.jointCreateLabel}>
                              참여 멤버
                            </Text>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel="참여 멤버 선택"
                              onPress={openParticipants}
                              hitSlop={8}
                            >
                              <Text style={styles.jointCreateSelect}>선택</Text>
                            </Pressable>
                          </View>
                          <View style={styles.jointCreateAvatarRow}>
                            {currentMemberLetters.map((letter) => {
                              const name =
                                selectedGroup?.memberNames?.[letter] ?? "멤버";
                              const selected =
                                selectedJointMembers.includes(letter);
                              return (
                                <Pressable
                                  key={letter}
                                  accessibilityRole="button"
                                  accessibilityLabel={`멤버 ${name} ${selected ? "선택됨" : "선택"}`}
                                  accessibilityState={{ selected }}
                                  onPress={() =>
                                    setSelectedJointMembers((old) =>
                                      old.includes(letter)
                                        ? old.filter((item) => item !== letter)
                                        : [...old, letter],
                                    )
                                  }
                                  style={styles.jointCreateAvatarCell}
                                >
                                  <View
                                    style={[
                                      styles.jointCreateAvatar,
                                      selected &&
                                        styles.jointCreateAvatarSelected,
                                    ]}
                                  >
                                    <Text style={styles.jointAvatarText}>
                                      {Array.from(name)[0]}
                                    </Text>
                                  </View>
                                </Pressable>
                              );
                            })}
                          </View>
                        </View>
                      )}
                    </View>
                  )}
                  {page === "duplicate" && (
                    <Text style={styles.hintText}>
                      {fmtDate(duplicateDate)} 날짜에 공동 티켓이 이미 있어요.
                      같은 날짜에 중복 생성할 수 없어요.
                    </Text>
                  )}
                </ScrollView>
                {page !== "newGroup" && page !== "inviteLink" && (
                  <View style={styles.formBottom}>
                    {page === "firstTicket" && (
                      <TextButton
                        text="공동 티켓 만들기"
                        onPress={createGroup}
                      />
                    )}
                    {page === "newJoint" && (
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="공동 티켓 만들기"
                        onPress={createJoint}
                        style={({ pressed }) => [
                          styles.jointCreateButton,
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text style={styles.jointCreateButtonText}>
                          공동 티켓 만들기
                        </Text>
                      </Pressable>
                    )}
                    {page === "renameGroup" && (
                      <TextButton text="변경 완료" onPress={saveGroupName} />
                    )}
                    {page === "duplicate" && (
                      <TextButton
                        text="날짜 다시 선택"
                        onPress={() => setPage("newJoint")}
                      />
                    )}
                  </View>
                )}
              </>
            ) : (
              <View style={styles.flex} />
            )}
          </>
        )}

        {popup === "more" && isDetail && selectedGroup && (
          <View style={styles.moreMenuOverlay}>
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={() => setPopup("none")}
              accessibilityLabel="더보기 메뉴 닫기"
            />
            <View style={styles.moreMenu}>
              <View style={styles.moreMenuHeader}>
                <Text numberOfLines={1} style={styles.moreMenuGroupName}>
                  {selectedGroup.name}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="메뉴 닫기"
                  onPress={() => setPopup("none")}
                  style={styles.moreMenuClose}
                >
                  <Text style={styles.moreMenuCloseText}>×</Text>
                </Pressable>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="그룹 멤버 관리"
                onPress={startKick}
                style={({ pressed }) => [
                  styles.moreMenuItem,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.moreMenuText}>멤버 관리</Text>
                <Text style={styles.moreMenuChevron}>›</Text>
              </Pressable>
              <View style={styles.moreDivider} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="그룹 이름 변경"
                onPress={startRenameGroup}
                style={({ pressed }) => [
                  styles.moreMenuItem,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.moreMenuText}>그룹 이름 변경</Text>
                <Text style={styles.moreMenuChevron}>›</Text>
              </Pressable>
              <View style={styles.moreDivider} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="그룹에서 나가기"
                onPress={() => setPopup("leaveConfirm")}
                style={({ pressed }) => [
                  styles.moreMenuItem,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.leaveText}>그룹 나가기</Text>
                <Text style={styles.moreMenuLeaveChevron}>›</Text>
              </Pressable>
            </View>
          </View>
        )}
        {popup === "leaveConfirm" && isDetail && (
          <View style={styles.inviteOverlay}>
            <Pressable
              onPress={() => setPopup("none")}
              style={StyleSheet.absoluteFill}
              accessibilityLabel="그룹 나가기 확인 닫기"
            />
            <View style={styles.leaveDialog}>
              <Text style={styles.leaveDialogHeading}>그룹을 나갈까요?</Text>
              <Text style={styles.leaveDialogDescription}>
                내 티켓은 개인 보관함에서 계속 볼 수 있어요.
              </Text>
              <TextButton text="그룹 나가기" onPress={startLeave} />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="취소"
                onPress={() => setPopup("none")}
                style={styles.closeDialog}
              >
                <Text style={styles.closeDialogText}>취소</Text>
              </Pressable>
            </View>
          </View>
        )}
        {popup === "invite" && isDetail && (
          <View style={styles.inviteOverlay}>
            <Pressable
              onPress={() => setPopup("none")}
              style={StyleSheet.absoluteFill}
              accessibilityLabel="초대 링크 팝업 닫기"
            />
            <View style={styles.inviteDialog}>
              <View style={styles.inviteTitleRow}>
                <Text style={styles.inviteHeading}>초대 링크</Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="초대 링크 닫기"
                  onPress={() => setPopup("none")}
                  style={styles.inviteCloseButton}
                >
                  <Text style={styles.inviteCloseText}>×</Text>
                </Pressable>
              </View>
              <Text style={styles.inviteMemberCount}>
                {selectedGroup?.members ?? 0} / {selectedGroup?.maxMembers ?? 0}
                명 참여 중
              </Text>
              {!shareLink && selectedGroup && (
                <Text style={styles.invitePrompt}>
                  {selectedGroup.name}에 새로운 멤버를 초대해 보세요!
                </Text>
              )}
              {shareLink ? (
                <>
                  <Text style={styles.inviteDialogLinkLabel}>
                    길게 눌러 링크 복사
                  </Text>
                  <Text selectable style={styles.inviteUrl}>
                    {shareLink}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={shareInvite}
                    style={styles.inviteSecondaryButton}
                  >
                    <Text style={styles.inviteSecondaryLabel}>링크 공유</Text>
                  </Pressable>
                </>
              ) : (
                <Pressable
                  accessibilityRole="button"
                  onPress={generateShareLink}
                  style={styles.invitePrimaryButton}
                >
                  <Text style={styles.invitePrimaryLabel}>링크 만들기</Text>
                </Pressable>
              )}
            </View>
          </View>
        )}
        {popup === "participants" &&
          page === "newJoint" &&
          renderParticipantPicker({
            members: Object.entries(selectedGroup?.memberNames ?? {}).map(
              ([id, name]) => ({ id, name }),
            ),
            selectedIds: pendingJointMembers,
            onToggle: toggleJointMember,
            onConfirm: () => {
              setSelectedJointMembers(pendingJointMembers);
              setPopup("none");
            },
            onClose: () => setPopup("none"),
          })}
        {isGroupLeader &&
          ((popup === "memberAction" && selectedKickMember) ||
            (popup === "formerMemberAction" && formerRecordTarget)) &&
          page === "kickSelect" && (
            <View style={styles.memberMenuOverlay}>
              <Pressable
                onPress={() => setPopup("none")}
                style={StyleSheet.absoluteFill}
                accessibilityLabel="멤버 메뉴 닫기"
              />
              <View style={[styles.memberActionMenu, memberMenuPosition]}>
                {popup === "memberAction" && (
                  <Pressable
                    accessibilityRole="button"
                    onPress={confirmLeaderTransfer}
                    style={[styles.memberActionButton, styles.memberMenuItem]}
                  >
                    <Text style={styles.moreMenuText}>그룹장 위임</Text>
                  </Pressable>
                )}
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (popup === "formerMemberAction" && formerRecordTarget) {
                      setPopup("none");
                      confirmFormerMemberRecordRemoval(
                        formerRecordTarget.groupId,
                        formerRecordTarget.member,
                      );
                      return;
                    }
                    setKickRecordChoice("keep");
                    setPopup("kickConfirm");
                  }}
                  style={[styles.memberActionButton, styles.memberMenuItem]}
                >
                  <Text style={styles.leaveText}>
                    {popup === "formerMemberAction"
                      ? "티켓 기록 삭제"
                      : "그룹에서 멤버 삭제"}
                  </Text>
                </Pressable>
              </View>
            </View>
          )}
        {popup === "kickSuccess" && (
          <View style={styles.inviteOverlay} accessibilityViewIsModal>
            <Pressable
              onPress={() => setPopup("none")}
              style={StyleSheet.absoluteFill}
              accessibilityLabel="완료 팝업 닫기"
            />
            <View style={[styles.inviteDialog, styles.kickSuccessDialog]}>
              <Text style={styles.inviteHeading}>삭제가 완료되었어요.</Text>
              <Text style={styles.inviteUrl}>
                멤버가 그룹에서 삭제되었어요.
              </Text>
              <View style={styles.kickSuccessFooter}>
                <TextButton text="확인" onPress={() => setPopup("none")} />
              </View>
            </View>
          </View>
        )}
        {popup === "kickConfirm" && selectedKickMember && (
          <View style={styles.inviteOverlay}>
            <Pressable
              onPress={() => setPopup("none")}
              disabled={removingMember}
              style={StyleSheet.absoluteFill}
              accessibilityLabel="멤버 삭제 확인 닫기"
            />
            <View style={styles.leaveDialog}>
              <Text style={[styles.leaveDialogHeading, styles.kickConfirmText]}>
                그룹에서 멤버를 삭제할까요?
              </Text>
              <Text
                style={[styles.leaveDialogDescription, styles.kickConfirmText]}
              >
                {selectedKickMemberName ?? "선택한 멤버"}님을 그룹에서
                삭제합니다.
              </Text>
              <View style={styles.decisionOptions}>
                {recordChoices.map((choice) => {
                  const selected = kickRecordChoice === choice;
                  return (
                    <Pressable
                      key={choice}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      disabled={removingMember}
                      onPress={() => setKickRecordChoice(choice)}
                      style={[
                        styles.decisionOption,
                        selected && styles.kickConfirmOptionSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.decisionOptionTitle,
                          styles.kickConfirmText,
                        ]}
                      >
                        {choice === "keep"
                          ? "그룹 기록에 남기기"
                          : "그룹 기록에서 제거"}
                      </Text>
                      <Text
                        style={[
                          styles.decisionOptionSubtitle,
                          styles.kickConfirmText,
                        ]}
                      >
                        {choice === "keep"
                          ? "멤버의 개인 티켓을 그룹에 유지"
                          : "그룹에서 멤버의 티켓 연결 제거"}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
              <TextButton
                text={removingMember ? "삭제 중…" : "삭제하기"}
                onPress={finishKick}
                disabled={removingMember}
              />
              <Pressable
                onPress={() => setPopup("none")}
                disabled={removingMember}
                style={styles.closeDialog}
              >
                <Text style={[styles.closeDialogText, styles.kickConfirmText]}>
                  취소
                </Text>
              </Pressable>
            </View>
          </View>
        )}
      </KeyboardAvoidingView>
      <Modal
        visible={datePickerTarget !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setDatePickerTarget(null)}
      >
        <SafeAreaView style={styles.calendarBackdrop}>
          <Pressable
            accessibilityLabel="달력 닫기"
            onPress={() => setDatePickerTarget(null)}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.calendarDialog}>
            <View style={styles.calendarHeader}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="이전 달"
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarYear, calendarMonthIndex - 1, 1),
                  )
                }
                style={styles.calendarArrow}
              >
                <Text style={styles.calendarArrowText}>‹</Text>
              </Pressable>
              <Text style={styles.calendarTitle}>
                {calendarYear}년 {calendarMonthIndex + 1}월
              </Text>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="다음 달"
                accessibilityState={{ disabled: !canAdvanceCalendar }}
                disabled={!canAdvanceCalendar}
                onPress={() =>
                  setCalendarMonth(
                    new Date(calendarYear, calendarMonthIndex + 1, 1),
                  )
                }
                style={[
                  styles.calendarArrow,
                  !canAdvanceCalendar && styles.calendarArrowDisabled,
                ]}
              >
                <Text style={styles.calendarArrowText}>›</Text>
              </Pressable>
            </View>
            <View style={styles.calendarWeekdays}>
              {["일", "월", "화", "수", "목", "금", "토"].map((day) => (
                <Text key={day} style={styles.calendarWeekday}>
                  {day}
                </Text>
              ))}
            </View>
            <View style={styles.calendarGrid}>
              {calendarCells.map((day, index) => {
                if (day === null) {
                  return (
                    <View
                      key={`empty-${index}`}
                      style={styles.calendarDayCell}
                    />
                  );
                }
                const disabled = calendarDateIso(day) > dateToday();
                const selected = isSelectedCalendarDay(day);
                return (
                  <Pressable
                    key={day}
                    accessibilityRole="button"
                    accessibilityLabel={`${calendarYear}년 ${calendarMonthIndex + 1}월 ${day}일`}
                    accessibilityState={{ selected, disabled }}
                    disabled={disabled}
                    onPress={() => chooseCalendarDay(day)}
                    style={styles.calendarDayCell}
                  >
                    <View
                      style={[
                        styles.calendarDay,
                        selected && styles.calendarDaySelected,
                        disabled && styles.calendarDayDisabled,
                      ]}
                    >
                      <Text
                        style={[
                          styles.calendarDayText,
                          selected && styles.calendarDayTextSelected,
                          disabled && styles.calendarDayTextDisabled,
                        ]}
                      >
                        {day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDatePickerTarget(null)}
              style={styles.calendarCancel}
            >
              <Text style={styles.calendarCancelText}>취소</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  jointCreateContent: { width: "100%", gap: 28 },
  jointTicketStub: {
    alignSelf: "center",
    width: 58,
    height: 114,
    marginBottom: 8,
    borderRadius: 8,
    backgroundColor: "#A6C7F4",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  jointTicketStubDate: {
    color: "#252B45",
    fontSize: 16,
    lineHeight: 24,
    fontWeight: "500",
  },
  jointTicketStubLarge: { width: 116, height: 228, borderRadius: 16 },
  jointTicketStubDateLarge: { fontSize: 30, lineHeight: 44 },
  jointTicketStubCaption: {
    marginTop: 10,
    color: "#252B45",
    fontSize: 9,
    lineHeight: 13,
  },
  jointTicketStubCaptionLarge: { marginTop: 20, fontSize: 15, lineHeight: 21 },
  jointCreateField: { width: "100%", gap: 5 },
  jointCreateLabel: {
    color: "#252B45",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  jointCreateDateField: {
    height: 36,
    borderBottomWidth: 1,
    borderBottomColor: "#ECEEF2",
    justifyContent: "center",
    paddingHorizontal: 0,
  },
  jointCreateValue: { color: "#252B45", fontSize: 16, lineHeight: 22 },
  jointCreateTitleInput: {
    height: 38,
    borderBottomWidth: 1,
    borderBottomColor: "#ECEEF2",
    paddingHorizontal: 0,
    paddingVertical: 0,
    color: "#252B45",
    fontSize: 16,
  },
  jointCreateCounter: {
    marginTop: 8,
    color: "#7C8292",
    fontSize: 10,
    lineHeight: 14,
  },
  jointCreateMembers: { gap: 22, marginTop: 2 },
  jointCreateMemberHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  jointCreateSelect: {
    color: BRAND_PRIMARY,
    fontSize: 10,
    lineHeight: 16,
    fontWeight: "500",
  },
  jointCreateAvatarRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  jointCreateAvatarCell: { width: 40, height: 40 },
  jointCreateAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#F2F3F6",
    alignItems: "center",
    justifyContent: "center",
  },
  jointCreateAvatarSelected: {
    backgroundColor: "#E7EBFF",
    borderWidth: 1,
    borderColor: BRAND_PRIMARY,
  },
  jointCreateButton: {
    alignSelf: "flex-end",
    minWidth: 118,
    minHeight: 40,
    paddingHorizontal: 18,
    borderRadius: 22,
    backgroundColor: BRAND_PRIMARY,
    alignItems: "center",
    justifyContent: "center",
  },
  jointCreateButtonText: {
    color: "#FFFFFF",
    fontSize: 11,
    lineHeight: 16,
    fontWeight: "600",
  },
  newLeaderBlock: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  newLeaderAvatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: C.pink,
    alignItems: "center",
    justifyContent: "center",
  },
  newLeaderInitial: { color: C.muted, fontSize: 28, fontWeight: "400" },
  newLeaderLabel: { color: C.detailMuted, fontSize: 12 },
  jointAvatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2F3F6",
  },
  jointAvatarText: { color: "#303CB5", fontSize: 11, fontWeight: "600" },
  jointDoneHeading: { color: C.text, fontSize: 16, marginBottom: 16 },
  participantDialog: {
    backgroundColor: C.surface,
    borderRadius: 16,
    paddingHorizontal: 19,
    paddingTop: 18,
    paddingBottom: 10,
    gap: 12,
    elevation: 12,
    shadowColor: "#44322A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 13,
  },
  participantList: { gap: 4 },
  participantRow: {
    minHeight: 50,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 12,
    backgroundColor: C.surface,
  },
  participantSelected: { borderColor: C.button, backgroundColor: "#FFFFFF" },
  participantAvatar: {
    width: 28,
    height: 28,
    backgroundColor: "#F2F3F6",
  },
  participantAvatarText: { color: BRAND_PRIMARY },
  participantDialogHeading: {
    color: "#000000",
    fontSize: 18,
    lineHeight: 24,
    fontWeight: "700",
  },
  participantDialogDescription: {
    color: "#000000",
    fontSize: 14,
    lineHeight: 20,
  },
  participantMemberText: {
    color: "#000000",
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
  },
  participantCheck: { marginLeft: "auto", color: "#000000", fontWeight: "700" },
  memberTabs: {
    flexDirection: "row",
    height: 38,
    borderRadius: 12,
    padding: 3,
    backgroundColor: C.pink,
  },
  memberManagementTabs: {
    height: 38,
    flexDirection: "row",
    borderRadius: 0,
    borderBottomWidth: 1,
    borderBottomColor: "#E7E8ED",
    backgroundColor: "#FFFFFF",
    padding: 0,
  },
  memberTab: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 9,
  },
  memberTabActive: { backgroundColor: C.button },
  memberTabText: { color: C.text, fontSize: 11, fontWeight: "500" },
  memberManagementTab: { position: "relative", borderRadius: 0 },
  memberManagementTabSelected: { backgroundColor: "transparent" },
  memberManagementTabText: { fontSize: 11, color: "#7C8292" },
  memberManagementTabTextActive: { color: "#252B45", fontWeight: "700" },
  memberManagementTabIndicator: {
    position: "absolute",
    left: "20%",
    right: "20%",
    bottom: 0,
    height: 2,
    borderRadius: 2,
    backgroundColor: "#EC806F",
  },
  memberTabTextActive: { color: C.surface },
  managedMemberRow: {
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    borderRadius: 13,
  },
  memberManagementCard: {
    minHeight: 66,
    borderRadius: 14,
    borderColor: "#E7E8ED",
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
    gap: 12,
  },
  memberManagementAvatar: { backgroundColor: "#F2F3F6" },
  memberManagementAvatarText: { color: "#303CB5" },
  managedAvatar: { width: 32, height: 32, borderRadius: 16 },
  managedMemberInfo: { flex: 1, gap: 3 },
  managedMemberDate: { color: C.muted, fontSize: 10 },
  memberManagementName: { color: "#252B45", fontSize: 14, fontWeight: "600" },
  memberManagementDate: { color: "#7C8292", fontSize: 10, lineHeight: 14 },
  memberManagementMenu: { width: 30 },
  memberManagementDots: { color: "#7C8292", fontSize: 20 },
  managedMemberMenu: {
    width: 32,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  memberActionMenu: {
    position: "absolute",
    width: 180,
    borderRadius: 12,
    padding: 8,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    elevation: 10,
    shadowColor: "#44322A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 10,
  },
  memberMenuItem: { alignItems: "flex-start", paddingHorizontal: 10 },
  memberMenuOverlay: { ...StyleSheet.absoluteFill, zIndex: 30 },
  memberActionButton: {
    minHeight: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  createdContent: { flex: 1, gap: 0 },
  createdCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
  },
  jointDoneGroupName: { color: C.text },
  createdCaption: {
    textAlign: "center",
    color: C.detailMuted,
    fontSize: 14,
    marginTop: 38,
  },
  createdGroupCover: {
    width: 220,
    height: 140,
    borderRadius: 16,
    backgroundColor: "#F2F3F6",
  },
  createdGroupName: {
    color: C.text,
    fontSize: 20,
    fontWeight: "700",
    marginTop: 12,
  },
  createdActions: {
    marginTop: "auto",
    gap: 8,
    paddingTop: 12,
    paddingBottom: 12,
  },
  flex: { flex: 1 },
  safe: {
    flex: 1,
    width: "100%",
    maxWidth: 420,
    alignSelf: "center",
    backgroundColor: C.canvas,
  },
  groupsSafe: { backgroundColor: "#FFFFFF" },
  pressed: { opacity: 0.75 },
  disabled: { opacity: 0.4 },
  homeTop: {
    height: 64,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 0,
  },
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
  logo: { width: 132, height: 46, transform: [{ translateY: 6 }] },
  homeContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 0,
    paddingBottom: 26,
    backgroundColor: "#FFFFFF",
  },
  groupPageTitle: {
    marginLeft: 6,
    marginTop: 16,
    marginBottom: 14,
    color: "#252B45",
    fontSize: 23,
    lineHeight: 30,
    fontWeight: "500",
  },
  personalCard: {
    width: "100%",
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 4,
    gap: 14,
  },
  personalAvatar: {
    width: 42,
    height: 42,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2F3F6",
  },
  personalAvatarText: {
    color: BRAND_PRIMARY,
    fontSize: 14,
    fontWeight: "600",
  },
  personalCopy: { flex: 1, gap: 2 },
  personalTitle: {
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 20,
    color: "#252B45",
  },
  personalSub: { fontSize: 11, lineHeight: 16, color: "#78819A" },
  groupSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 23,
    marginBottom: 20,
  },
  groupHeaderActions: { flexDirection: "row", alignItems: "center", gap: 8 },
  myGroupsHeading: {
    color: "#252B45",
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 22,
  },
  newGroupButton: {
    minWidth: 102,
    height: 36,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 15,
    backgroundColor: BRAND_PRIMARY,
  },
  newGroupButtonText: { color: "#FFFFFF", fontSize: 12, fontWeight: "500" },
  inviteLinkEntryButton: {
    minWidth: 100,
    height: 36,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#DDE3ED",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    backgroundColor: "#FFFFFF",
  },
  inviteLinkEntryText: { color: C.primary, fontSize: 11, fontWeight: "500" },
  sectionHeading: {
    color: C.text,
    fontSize: 16,
    fontWeight: "700",
    lineHeight: 24,
  },
  groupCards: {
    flexDirection: "row",
    flexWrap: "wrap",
    columnGap: 14,
    rowGap: 36,
  },
  groupCard: {
    width: "47.5%",
  },
  groupCoverButton: {
    width: "100%",
    height: 120,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F2F3F6",
    borderRadius: 13,
    overflow: "hidden",
  },
  groupCoverImage: { width: "100%", height: "100%" },
  groupCardInfo: {
    minHeight: 58,
    paddingTop: 8,
    gap: 2,
  },
  groupCardTitle: {
    color: "#252B45",
    fontSize: 14,
    fontWeight: "600",
    lineHeight: 19,
  },
  groupCardMembers: { color: "#78819A", fontSize: 10, lineHeight: 14 },
  groupCardDate: { color: BRAND_PRIMARY, fontSize: 9, lineHeight: 13 },
  homeAction: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 },
  primaryButton: {
    height: 52,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
    backgroundColor: C.button,
  },
  primaryLabel: {
    fontSize: 14,
    lineHeight: 20,
    color: C.surface,
    fontWeight: "500",
    textAlign: "center",
  },
  outlinedButton: {
    borderColor: C.border,
    borderWidth: 1,
    backgroundColor: C.surface,
  },
  outlinedLabel: { color: C.text },
  bottomNav: {
    height: 80,
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 0,
    paddingTop: 0,
    paddingBottom: 0,
    backgroundColor: C.nav,
  },
  tab: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "center",
  },
  tabText: {
    fontSize: 14,
    lineHeight: 20,
    color: "#352722",
    fontWeight: "400",
    textAlign: "center",
  },
  tabActive: {
    fontSize: 14,
    lineHeight: 20,
    color: "#FFFDF8",
    fontWeight: "700",
    textAlign: "center",
  },
  detailHeader: {
    height: 56,
    marginBottom: 10,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  groupDetailHeader: {
    height: 48,
    marginBottom: 4,
    paddingHorizontal: 12,
    gap: 5,
  },
  memberManagementHeader: {
    height: 48,
    marginBottom: 4,
    paddingHorizontal: 12,
    gap: 10,
  },
  newGroupHeader: {
    height: 48,
    marginBottom: 4,
    paddingHorizontal: 12,
    gap: 5,
  },
  newGroupHeaderSpacer: { width: 22 },
  backBox: {
    width: 38,
    height: 38,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  backLabel: { fontSize: 27, color: C.primary, lineHeight: 32, marginTop: -3 },
  groupDetailBackBox: {
    width: 22,
    height: 38,
    borderWidth: 0,
    backgroundColor: "transparent",
    borderRadius: 0,
  },
  detailHeaderTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
    lineHeight: 24,
    color: C.text,
  },
  groupDetailHeaderTitle: { color: C.text, fontSize: 16, fontWeight: "600" },
  memberManagementHeaderTitle: {
    color: "#252B45",
    fontSize: 16,
    fontWeight: "600",
  },
  newGroupHeaderTitle: { textAlign: "center" },
  ellipsisBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  ellipsis: {
    fontSize: 15,
    fontWeight: "700",
    letterSpacing: 1,
    color: C.detailMuted,
  },
  groupDetailEllipsisBox: { width: 30 },
  groupDetailEllipsis: { color: C.text, letterSpacing: 0.6 },
  detailContent: {
    paddingHorizontal: 13,
    paddingTop: 16,
    paddingBottom: 28,
    gap: 14,
  },
  groupRoomCover: {
    width: "100%",
    height: 150,
    borderRadius: 16,
    overflow: "hidden",
    backgroundColor: "#F2F3F6",
    alignItems: "center",
    justifyContent: "center",
  },
  groupRoomCoverImage: { width: "100%", height: "100%" },
  groupRoomName: {
    marginTop: -4,
    color: C.text,
    fontSize: 22,
    lineHeight: 29,
    fontWeight: "700",
  },
  memberSection: { gap: 10 },
  inlineTitle: { flexDirection: "row", alignItems: "center", gap: 8 },
  detailSectionTitle: {
    fontSize: 15,
    fontWeight: "700",
    lineHeight: 22,
    color: C.text,
  },
  groupDetailSectionTitle: { color: C.text },
  sectionCount: { fontSize: 12, color: C.detailMuted },
  membersWrap: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  memberCell: { width: 40, alignItems: "center", gap: 4 },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  myAvatar: { borderColor: C.accent, borderWidth: 2 },
  avatarLetter: { fontSize: 13, fontWeight: "700" },
  avatarCaption: {
    fontSize: 10,
    color: C.detailMuted,
    textAlign: "center",
    width: 49,
    lineHeight: 13,
  },
  emptyAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderColor: C.border,
    borderWidth: 1,
    borderStyle: "dashed",
    backgroundColor: C.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  plusText: { fontSize: 23, color: C.detailMuted, lineHeight: 28 },
  ticketSection: { gap: 12 },
  ticketSectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  newTicketButton: {
    height: 36,
    minWidth: 104,
    borderRadius: 20,
    backgroundColor: C.button,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
  },
  newTicketButtonText: { color: C.surface, fontSize: 12, fontWeight: "600" },
  ticketGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "flex-start",
    rowGap: 16,
  },
  ticketGridCell: {
    width: "25%",
    paddingHorizontal: groupTicketCellPadding,
    alignItems: "center",
  },
  ticketCard: {
    width: "100%",
    maxWidth: groupTicketMaxWidth,
    alignItems: "center",
  },
  ticketCardPlaceholder: { width: "100%", aspectRatio: 0.5 },
  ticketCardFace: {
    width: "100%",
    aspectRatio: 0.5,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingTop: 14,
    paddingBottom: 10,
    justifyContent: "flex-start",
  },
  ticketCardDate: {
    color: "#252B45",
    fontSize: 17,
    lineHeight: 23,
    fontWeight: "500",
  },
  ticketGroupName: { color: "#252B45", fontSize: 9, lineHeight: 13 },
  ticketCardTitle: {
    width: "100%",
    marginTop: 6,
    color: C.text,
    fontSize: 11,
    lineHeight: 15,
    textAlign: "center",
  },
  ticketCardParticipants: {
    marginTop: 3,
    color: C.detailMuted,
    fontSize: 9,
    lineHeight: 13,
  },
  memberTicketContent: {
    paddingHorizontal: 12,
    paddingTop: 20,
    paddingBottom: 30,
    gap: 16,
  },
  memberTicketSubtitle: {
    marginTop: 4,
    color: C.detailMuted,
    fontSize: 12,
    lineHeight: 18,
  },
  memberTicketHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  compactButton: {
    height: 34,
    borderRadius: 17,
    paddingHorizontal: 12,
  },
  compactLabel: { fontSize: 12, lineHeight: 16 },
  blueButton: { backgroundColor: BRAND_PRIMARY },
  blueLabel: { color: C.surface },
  memberTicketRow: { width: "100%", alignItems: "center" },
  memberTicketPreview: { width: "100%", alignItems: "center" },
  emptyMemberTicketSlot: {
    borderRadius: 12,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: C.border,
    backgroundColor: C.surface,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyMemberTicketPlus: { color: C.muted, fontSize: 23, lineHeight: 28 },
  emptyMemberTicketText: { color: C.detailMuted, fontSize: 12 },
  ticketSidesContent: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 32,
    gap: 10,
  },
  ticketSideLabel: {
    alignSelf: "flex-start",
    color: C.text,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: "700",
    marginTop: 8,
  },
  noTicketText: { fontSize: 12, color: C.detailMuted, padding: 12 },
  hintText: { fontSize: 12, lineHeight: 19, color: C.detailMuted },
  joinBody: { flex: 1, paddingHorizontal: 20, paddingTop: 16, gap: 16 },
  joinHeading: {
    fontSize: 26,
    fontWeight: "500",
    color: C.primary,
    lineHeight: 36,
  },
  joinSubtitle: { fontSize: 13, lineHeight: 20, color: C.detailMuted },
  formContent: {
    paddingHorizontal: 20,
    paddingTop: 25,
    paddingBottom: 30,
    gap: 25,
  },
  newGroupContent: {
    paddingHorizontal: 13,
    paddingTop: 6,
    paddingBottom: 28,
    gap: 0,
  },
  inviteLinkContent: {
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 30,
    gap: 0,
  },
  inviteLinkForm: { width: "100%" },
  inviteLinkLabel: {
    color: C.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  inviteLinkInput: {
    height: 42,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E9ED",
    paddingHorizontal: 0,
    paddingVertical: 0,
    color: C.text,
    fontSize: 14,
  },
  inviteLinkConfirmButton: {
    alignSelf: "flex-end",
    width: 100,
    height: 44,
    marginTop: 16,
    borderRadius: 22,
    backgroundColor: C.button,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteLinkConfirmText: { color: C.surface, fontSize: 13, fontWeight: "600" },
  newGroupForm: { width: "100%" },
  newGroupNameBlock: { gap: 3 },
  newGroupLabel: {
    color: C.text,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: "500",
  },
  newGroupNameInput: {
    height: 38,
    borderBottomWidth: 1,
    borderBottomColor: "#E8E9ED",
    paddingHorizontal: 0,
    paddingVertical: 0,
    color: C.text,
    fontSize: 14,
  },
  newGroupCounter: {
    marginTop: 6,
    color: C.detailMuted,
    fontSize: 10,
    lineHeight: 14,
  },
  newGroupCoverPicker: {
    height: 150,
    marginTop: 66,
    borderRadius: 22,
    backgroundColor: "#F2F3F6",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  newGroupMascot: { width: 116, height: 64 },
  newGroupCoverPreview: {
    ...StyleSheet.absoluteFill,
    width: "100%",
    height: "100%",
  },
  newGroupCoverLabel: {
    marginTop: 4,
    color: C.primary,
    fontSize: 11,
    lineHeight: 15,
    fontWeight: "500",
  },
  newGroupCoverLabelOnImage: {
    position: "absolute",
    bottom: 8,
    alignSelf: "center",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    overflow: "hidden",
    color: C.surface,
    backgroundColor: "rgba(37,43,69,0.65)",
  },
  newGroupCreateButton: {
    alignSelf: "flex-end",
    minWidth: 126,
    height: 48,
    marginTop: 54,
    paddingHorizontal: 20,
    borderRadius: 24,
    backgroundColor: C.button,
    alignItems: "center",
    justifyContent: "center",
  },
  newGroupCreateButtonDisabled: { opacity: 0.45 },
  newGroupCreateButtonText: {
    color: C.surface,
    fontSize: 12,
    fontWeight: "600",
  },
  formHeading: {
    fontSize: 24,
    color: C.primary,
    lineHeight: 32,
    fontWeight: "600",
  },
  formStack: { gap: 18 },
  formLabel: { fontSize: 14, color: C.text, fontWeight: "500" },
  formInput: {
    height: 51,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    color: C.text,
    paddingHorizontal: 15,
    fontSize: 14,
  },
  dateInput: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  dateInputText: { color: C.text, fontSize: 14 },
  dateInputIcon: { color: C.muted, fontSize: 17 },
  calendarBackdrop: {
    flex: 1,
    backgroundColor: "rgba(40, 32, 27, 0.36)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 20,
  },
  calendarDialog: {
    width: "100%",
    maxWidth: 350,
    borderRadius: 20,
    backgroundColor: C.surface,
    paddingHorizontal: 16,
    paddingTop: 18,
    paddingBottom: 10,
    elevation: 12,
    shadowColor: "#44322A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  calendarHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  calendarTitle: {
    color: C.text,
    fontSize: 16,
    fontWeight: "700",
    textAlign: "center",
  },
  calendarSubtitle: {
    color: C.muted,
    fontSize: 12,
    textAlign: "center",
    marginTop: 6,
    marginBottom: 12,
  },
  calendarArrow: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: C.canvas,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarArrowDisabled: { opacity: 0.35 },
  calendarArrowText: { color: C.text, fontSize: 24, lineHeight: 28 },
  calendarWeekdays: { flexDirection: "row", marginBottom: 4 },
  calendarWeekday: {
    width: "14.2857%",
    textAlign: "center",
    color: C.detailMuted,
    fontSize: 11,
    lineHeight: 28,
  },
  calendarGrid: { flexDirection: "row", flexWrap: "wrap" },
  calendarDayCell: {
    width: "14.2857%",
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarDay: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  calendarDaySelected: { backgroundColor: C.button },
  calendarDayDisabled: { opacity: 0.36 },
  calendarDayText: { color: C.text, fontSize: 12 },
  calendarDayTextSelected: { color: C.surface, fontWeight: "700" },
  calendarDayTextDisabled: { color: C.muted },
  calendarCancel: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 8,
  },
  calendarCancelText: { color: C.detailMuted, fontSize: 13 },
  formBottom: { paddingHorizontal: 20, paddingTop: 20, paddingBottom: 20 },
  kickSuccessDialog: { minHeight: 0, paddingTop: 20, paddingBottom: 12 },
  kickSuccessFooter: { marginTop: 6 },
  moreMenuOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 20,
    alignItems: "flex-end",
    backgroundColor: "rgba(238,241,248,0.82)",
  },
  moreMenu: {
    width: "80%",
    maxWidth: 280,
    marginHorizontal: 16,
    marginTop: 16,
    paddingHorizontal: 12,
    paddingTop: 6,
    paddingBottom: 6,
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    elevation: 10,
    shadowColor: "#252B45",
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.16,
    shadowRadius: 12,
  },
  moreMenuHeader: {
    height: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 4,
  },
  moreMenuGroupName: {
    flex: 1,
    color: C.text,
    fontSize: 14,
    fontWeight: "600",
  },
  moreMenuClose: {
    width: 32,
    height: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  moreMenuCloseText: { color: C.detailMuted, fontSize: 24, lineHeight: 28 },
  moreMenuItem: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 8,
  },
  moreMenuText: { color: C.text, fontSize: 13, fontWeight: "500" },
  moreMenuChevron: { color: C.detailMuted, fontSize: 22, lineHeight: 26 },
  moreMenuLeaveChevron: { color: C.accent, fontSize: 22, lineHeight: 26 },
  leaveText: { color: C.accent, fontSize: 13, fontWeight: "500" },
  moreDivider: { backgroundColor: "#E7E8ED", height: 1, marginHorizontal: 8 },
  inviteOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 25,
    justifyContent: "center",
    paddingHorizontal: 24,
    backgroundColor: "rgba(37,43,69,0.08)",
  },
  inviteDialog: {
    backgroundColor: C.surface,
    borderRadius: 18,
    minHeight: 214,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
    gap: 10,
    elevation: 10,
    shadowColor: "#252B45",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    transform: [{ translateY: -50 }],
  },
  inviteTitleRow: {
    height: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inviteCloseButton: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteCloseText: { color: C.detailMuted, fontSize: 23, lineHeight: 26 },
  inviteMemberCount: {
    color: C.primary,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "600",
    marginTop: 1,
  },
  invitePrompt: {
    color: C.text,
    fontSize: 13,
    lineHeight: 20,
    marginVertical: "auto",
  },
  inviteDialogLinkLabel: {
    color: C.text,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: "500",
    marginTop: 1,
  },
  invitePrimaryButton: {
    height: 40,
    borderRadius: 24,
    backgroundColor: C.button,
    alignItems: "center",
    justifyContent: "center",
    marginTop: "auto",
  },
  invitePrimaryLabel: {
    color: "#FFFFFF",
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
  inviteSecondaryButton: {
    height: 40,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  inviteSecondaryLabel: {
    color: C.primary,
    fontSize: 12,
    lineHeight: 16,
    fontWeight: "600",
  },
  inviteHeading: {
    color: C.primary,
    fontSize: 15,
    lineHeight: 20,
    fontWeight: "700",
  },
  inviteUrl: { color: C.detailMuted, fontSize: 13, lineHeight: 18 },
  closeDialog: { height: 52, alignItems: "center", justifyContent: "center" },
  closeDialogText: { fontSize: 14, color: C.text, fontWeight: "500" },
  // 05. GROUP / 나가기 · 멤버 내보내기
  memberManageContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 26,
    gap: 14,
  },
  memberManagementContent: {
    paddingHorizontal: 8,
    paddingTop: 16,
    paddingBottom: 26,
    gap: 14,
  },
  memberManageLabel: {
    color: C.button,
    fontSize: 14,
    lineHeight: 20,
    letterSpacing: 0.25,
  },
  memberManageList: { gap: 14 },
  memberManageRow: {
    minHeight: 55,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 14,
    paddingHorizontal: 16,
  },
  memberManageText: {
    color: C.primary,
    fontSize: 14,
    lineHeight: 21,
    fontWeight: "500",
  },
  memberManageDots: { color: C.detailMuted, fontSize: 20, fontWeight: "700" },
  decisionContent: {
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 14,
  },
  decisionHeading: {
    fontSize: 26,
    lineHeight: 36,
    fontWeight: "500",
    color: C.button,
  },
  decisionOptions: { gap: 14 },
  decisionOption: {
    minHeight: 77,
    paddingHorizontal: 16,
    paddingVertical: 16,
    gap: 6,
    borderRadius: 14,
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
  },
  decisionOptionSelected: { backgroundColor: "#F9E9E2", borderColor: C.button },
  kickConfirmOptionSelected: {
    backgroundColor: "#F5F5F6",
    borderColor: C.button,
  },
  kickConfirmText: { color: "#000000" },
  decisionOptionTitle: {
    color: C.primary,
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 21,
    letterSpacing: 0.1,
  },
  decisionOptionSubtitle: {
    color: C.detailMuted,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.4,
  },
  decisionNote: {
    color: C.detailMuted,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0.4,
  },
  decisionFooter: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 20,
    gap: 20,
    backgroundColor: C.canvas,
  },
  decisionWarning: {
    color: "#CF897C",
    fontSize: 12,
    lineHeight: 16,
    textAlign: "center",
    letterSpacing: 0.4,
  },
  finishedContent: { flex: 1, paddingTop: 16, paddingHorizontal: 20, gap: 14 },
  finishedHeading: {
    color: C.primary,
    fontSize: 26,
    fontWeight: "500",
    lineHeight: 36,
  },
  finishedDescription: {
    color: C.detailMuted,
    fontSize: 13,
    lineHeight: 20,
    letterSpacing: 0.25,
  },
  leaveDialog: {
    backgroundColor: C.surface,
    borderRadius: 17,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 12,
    gap: 12,
    elevation: 12,
    shadowColor: "#44322A",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.22,
    shadowRadius: 13,
    transform: [{ translateY: -14 }],
  },
  leaveDialogHeading: {
    color: C.primary,
    fontSize: 20,
    fontWeight: "700",
    lineHeight: 28,
  },
  leaveDialogDescription: {
    color: C.detailMuted,
    fontSize: 14,
    lineHeight: 20,
  },
});
