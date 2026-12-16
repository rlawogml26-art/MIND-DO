import { saveDraft, type RestoredDraft } from "../lib/ticket-drafts";
import { BRAND_PRIMARY } from "../lib/brand-color";
import {
  DESIGN_LAYOUTS,
  DESIGN_ORIENTATIONS,
  DESIGNS,
  ErrorCode,
  findDesign,
  MOOD_PROMPT_MAX,
  TICKET_DESIGN_VERSION,
  PHOTO_UPLOAD_MAX_COUNT,
  TICKET_STICKER_MAX,
  TICKET_STICKER_SCALE_MAX,
  TICKET_STICKER_SCALE_MIN,
  type AiDraft,
  type DesignOrientation,
  type IssuedTicketResponse,
  type MemoStyle,
  type SharedTicketDetailResponse,
} from "@mind-do/shared";
import TicketHeader from "./TicketHeader";
import TicketZoom, { type TicketZoomRef } from "./TicketZoom";
import TicketToolPanel from "./TicketToolPanel";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  Pressable,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  ApiError,
  createAiDrafts,
  issueTicket,
  NETWORK_ERROR,
} from "../lib/api";
import {
  PHOTO_TOO_LARGE,
  PHOTO_UPLOAD_FAILED,
  uploadTicketPhotos,
} from "../lib/photo-upload";
import { prepareDisplayPhotos } from "../lib/display-photos";
import TicketRenderer, { preloadTicketBackImage } from "./TicketRenderer";
import TicketMemoEditor from "./TicketMemoEditor";
import DesignBrowser from "./DesignBrowser";
import TicketEditorSlider from "./TicketEditorSlider";
import TicketStickerEditor, {
  StickerPlacementHandles,
  TicketEditorTab,
  type StickerDraft,
} from "./TicketStickerEditor";
import dispenserMori from "../../assets/images/ticket-dispenser-mori.png";
import { sharedTicketTextValues } from "../lib/ticket-text-values";
const dispenserOutputPadding = 8;
const verticalTicket = DESIGN_LAYOUTS.vertical.ticket;

function ticketPreviewWidth(designId: string, width: number) {
  return findDesign(designId)?.orientation === "vertical"
    ? (width * verticalTicket.w) / verticalTicket.h
    : width;
}

type Props = {
  userId: number;
  initial?: RestoredDraft;
  onSaved: () => void;
  onCompleted: () => void;
  detail: SharedTicketDetailResponse;
  onClose: () => void;
  onIssued: () => void;
  onOpenTodaysTickets: () => void;
};

// 같은 사진을 두 번 고를 수 있어 몇 번째로 나온 사진인지까지 붙여 구분한다
function photoUploadIds(uris: readonly string[]) {
  const seen = new Map<string, number>();
  return uris.map((uri) => {
    const count = (seen.get(uri) ?? 0) + 1;
    seen.set(uri, count);
    return `${count}\n${uri}`;
  });
}

// 사진 한 장을 올리고 그 올리기를 기억한다. 같은 사진은 진행 중이거나 끝난 올리기를 다시 쓴다
function uploadPhoto(
  uploads: Map<string, Promise<string>>,
  sharedTicketId: number,
  id: string,
  uri: string,
) {
  const existing = uploads.get(id);
  if (existing) return existing;
  const upload = uploadTicketPhotos(sharedTicketId, [uri]).then(([key]) => {
    if (!key) throw new ApiError(0, PHOTO_UPLOAD_FAILED);
    return key;
  });
  // 실패한 올리기는 잊어서 다음에 다시 올린다. 오류는 버튼을 눌렀을 때 알린다
  upload.catch(() => {
    if (uploads.get(id) === upload) uploads.delete(id);
  });
  uploads.set(id, upload);
  return upload;
}

export default function SharedTicketEditor({
  userId,
  initial,
  onSaved,
  onCompleted,
  detail,
  onClose,
  onIssued,
  onOpenTodaysTickets,
}: Props) {
  const { width, height } = useWindowDimensions();
  const dispenserWidth = Math.max(1, Math.min(342, width - 48));
  const dispenserTicketHeight = dispenserWidth / 2.5;
  const dispenserOutputWidth = Math.min(
    dispenserWidth / 2,
    dispenserTicketHeight + 34,
  );
  const dispenserOutputHeight = dispenserWidth + 14;
  const [photos, setPhotos] = useState<string[]>(initial?.photos ?? []);
  const [photoKeys, setPhotoKeys] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<AiDraft[]>(initial?.drafts ?? []);
  const [orientation, setOrientation] = useState<DesignOrientation>(
    initial?.orientation ?? "horizontal",
  );
  const [highlightedDraftNo, setHighlightedDraftNo] = useState<
    number | undefined
  >(initial?.selectedNo);
  const [regenerationRemaining, setRegenerationRemaining] = useState<
    number | null | undefined
  >(initial?.regenerationRemaining);
  const [selected, setSelected] = useState<Pick<AiDraft, "design"> | null>(
    initial?.selected ?? null,
  );
  // "디자인 전체 보기"에서 고른 디자인 (AI 추천 3개 밖의 디자인도 고를 수 있다, 12/15)
  const [pickedDesignId, setPickedDesignId] = useState<string | null>(
    initial?.pickedDesignId ?? null,
  );
  const [browsing, setBrowsing] = useState(false);
  const [mood, setMood] = useState(initial?.mood ?? "");
  const [memo, setMemo] = useState(initial?.memo ?? "");
  const [memoAppearance, setMemoAppearance] = useState<MemoStyle>(
    initial?.memoAppearance ?? {},
  );
  const [memoAppearanceBeforeEdit, setMemoAppearanceBeforeEdit] =
    useState(memoAppearance);
  const [frontTool, setFrontTool] = useState<"사진" | "스티커">("사진");
  const [stickerDragging, setStickerDragging] = useState(false);
  const [catalogHeight, setCatalogHeight] = useState(152);
  const [decorateAreaHeight, setDecorateAreaHeight] = useState(0);
  const zoom = useRef<TicketZoomRef>(null);
  const [stickers, setStickers] = useState<StickerDraft[]>(
    initial?.stickers ?? [],
  );
  const [activeStickerIndex, setActiveStickerIndex] = useState<number>();
  const selectedStickerIndex = activeStickerIndex;
  const selectedSticker =
    selectedStickerIndex === undefined
      ? undefined
      : stickers[selectedStickerIndex];
  const [recentStickerIds, setRecentStickerIds] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [draftGenerating, setDraftGenerating] = useState(false);
  const [draftLimitReached, setDraftLimitReached] = useState(false);
  const [editingUnavailable, setEditingUnavailable] = useState(false);
  const operation = useRef(false);
  // 사진을 고르면 분위기를 입력하는 동안 한 장씩 미리 올려 둔다. "초안 만들기"를 누른 뒤 기다리는 시간을 줄이기 위해서다.
  // 사진마다 올리기를 기억해, 사진을 더하거나 바꿔도 그대로인 사진은 다시 올리지 않는다
  const photoUploads = useRef(new Map<string, Promise<string>>());
  const [stage, setStage] = useState<"decorate" | "memo" | "issue">(
    initial?.stage ?? "decorate",
  );
  const [memoBeforeEdit, setMemoBeforeEdit] = useState(initial?.memo ?? "");
  const [issued, setIssued] = useState<IssuedTicketResponse | null>(null);
  const [printing, setPrinting] = useState(false);
  const [printProgress] = useState(() => new Animated.Value(0));

  const addSticker = useCallback(
    (sticker: StickerDraft) => {
      const center = zoom.current?.center(sticker);
      const placed = center ? { ...sticker, ...center } : sticker;
      setActiveStickerIndex(stickers.length);
      setStickers((current) =>
        current.length < TICKET_STICKER_MAX ? [...current, placed] : current,
      );
      setRecentStickerIds((current) => [
        sticker.stickerId,
        ...current.filter((id) => id !== sticker.stickerId),
      ]);
    },
    [stickers.length],
  );

  function updateSticker(
    index: number,
    changes: Partial<Pick<StickerDraft, "x" | "y" | "scale" | "rotation">>,
  ) {
    setStickers((current) => {
      const sticker = current[index];
      if (
        !sticker ||
        ((changes.x ?? sticker.x) === sticker.x &&
          (changes.y ?? sticker.y) === sticker.y &&
          (changes.scale ?? sticker.scale) === sticker.scale &&
          (changes.rotation ?? sticker.rotation) === sticker.rotation)
      ) {
        return current;
      }
      const next = current.slice();
      next[index] = { ...sticker, ...changes };
      return next;
    });
  }

  const handleStickerDrag = useCallback((dragging: boolean) => {
    setStickerDragging(dragging);
  }, []);
  const handleStickerDragStart = useCallback((index: number) => {
    setActiveStickerIndex(index);
    setStickerDragging(true);
  }, []);

  const handleStickerPlacementChange = useCallback(
    (index: number, position: Pick<StickerDraft, "x" | "y"> | null) => {
      if (position) {
        updateSticker(index, position);
        setStickerDragging(false);
      } else {
        setStickers((current) => current.filter((_, i) => i !== index));
        setActiveStickerIndex(undefined);
      }
    },
    [],
  );

  const step = drafts.length ? 2 : 1;
  const orientationLocked =
    busy || editingUnavailable || draftLimitReached || drafts.length > 0;
  const highlightedDraft =
    drafts.find((draft) => draft.draftNo === highlightedDraftNo) ?? drafts[0];
  const canRegenerate =
    typeof regenerationRemaining === "number" && regenerationRemaining > 0;
  const regenerateDisabled = busy || editingUnavailable || !canRegenerate;
  const regenerationLabel =
    regenerationRemaining === undefined
      ? "다시 만들기 · VIP 전용"
      : regenerationRemaining === null
        ? "다시 만들기 · 일반 회원 0회"
        : `다시 만들기 · VIP ${regenerationRemaining}회 남음`;
  const draftPreviewWidth = Math.max(1, Math.min(342, width - 48));
  const draftThumbnailWidth = Math.max(
    1,
    Math.min(84, (draftPreviewWidth - 24) / 3 - 18),
  );
  const values = sharedTicketTextValues(detail);
  const previewDesignId =
    pickedDesignId ?? highlightedDraft?.design.designId ?? "";
  const browseCount = DESIGNS.filter(
    (design) => design.orientation === orientation,
  ).length;
  const pickDesign = useCallback(
    (designId: string) => {
      const draft = drafts.find((item) => item.design.designId === designId);
      // AI 추천 중 하나면 그 초안을, 아니면 고른 디자인을 미리보기에 띄운다
      if (draft) {
        setPickedDesignId(null);
        setHighlightedDraftNo(draft.draftNo);
      } else {
        setPickedDesignId(designId);
      }
      setBrowsing(false);
    },
    [drafts],
  );
  useEffect(() => {
    if (!issued) return;
    const animation = Animated.timing(printProgress, {
      toValue: 1,
      duration: 1900,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start(({ finished }) => {
      if (finished) setPrinting(false);
    });
    return () => animation.stop();
  }, [issued, printProgress]);

  async function run(
    action: () => Promise<void>,
    failure: string,
    showDraftLoading = false,
  ) {
    if (operation.current || editingUnavailable) return;
    operation.current = true;
    setBusy(true);
    setDraftGenerating(showDraftLoading);
    try {
      await action();
    } catch (error: unknown) {
      if (!(error instanceof ApiError)) {
        Alert.alert(failure, "선택한 사진이나 기기 권한을 확인해 주세요.");
        return;
      }
      const { code, status } = error;
      let message: string;
      if (code === ErrorCode.AI_DRAFT_ALREADY_GENERATED) {
        setDraftLimitReached(true);
        message = "이 티켓의 AI 초안은 이미 만들었어요. 다시 만들 수 없어요.";
      } else if (code === ErrorCode.AI_REGENERATION_VIP_REQUIRED) {
        setRegenerationRemaining(null);
        message = "VIP만 초안을 다시 만들 수 있어요.";
      } else if (code === ErrorCode.AI_REGENERATION_LIMIT_REACHED) {
        setRegenerationRemaining(0);
        message =
          "오늘 다시 만들기 횟수를 모두 사용했어요. 한국시간 자정에 초기화돼요.";
      } else if (code === ErrorCode.AI_REGENERATION_NO_ALTERNATIVE) {
        message =
          "다른 초안을 만들지 못했어요. 현재 초안 중에서 선택할 수 있어요.";
      } else if (code === ErrorCode.TICKET_ALREADY_COMPLETED) {
        setEditingUnavailable(true);
        message = "이미 저장된 티켓이에요. 공동 티켓에서 확인해 주세요.";
      } else if (status === 401) {
        setEditingUnavailable(true);
        message = "로그인이 만료됐어요. 다시 로그인해 주세요.";
      } else if (
        code === ErrorCode.NOT_INVITED ||
        status === 403 ||
        status === 404
      ) {
        setEditingUnavailable(true);
        message = "이 공동 티켓에서는 내 티켓을 만들 수 없어요.";
      } else if (
        code === PHOTO_TOO_LARGE ||
        code === ErrorCode.INVALID_PHOTO_KEY
      ) {
        if (code === ErrorCode.INVALID_PHOTO_KEY) {
          // 서버가 거절한 키를 다시 쓰지 않도록 미리 올린 결과도 버린다
          photoUploads.current.clear();
          setPhotoKeys([]);
        }
        message = "선택한 사진을 사용할 수 없어요. 다른 사진을 선택해 주세요.";
      } else if (
        code === ErrorCode.INVALID_DESIGN ||
        code === ErrorCode.INVALID_INPUT
      ) {
        message = "선택한 초안과 입력 내용을 확인해 주세요.";
      } else if (
        code === NETWORK_ERROR ||
        code === PHOTO_UPLOAD_FAILED ||
        status >= 500 ||
        status === 429
      ) {
        message = "잠시 뒤 다시 시도해 주세요.";
      } else {
        message = "공동 티켓으로 돌아가 현재 상태를 확인해 주세요.";
      }
      Alert.alert(failure, message);
    } finally {
      operation.current = false;
      setBusy(false);
      setDraftGenerating(false);
    }
  }

  const photoListKey = photos.join("\n");
  useEffect(() => {
    if (!photoListKey || editingUnavailable) return;
    const list = photoListKey.split("\n");
    // 초안이 오면 바로 그리도록 화면용 사본도 지금 만든다
    prepareDisplayPhotos(list);
    const ids = photoUploadIds(list);
    ids.forEach(
      (id, index) =>
        void uploadPhoto(
          photoUploads.current,
          detail.sharedTicketId,
          id,
          list[index],
        ),
    );
    // 목록에서 빠진 사진의 올리기는 더 쓰지 않는다
    for (const id of photoUploads.current.keys()) {
      if (!ids.includes(id)) photoUploads.current.delete(id);
    }
  }, [photoListKey, editingUnavailable, detail.sharedTicketId]);

  // 키는 고른 순서대로 모은다. 첫 사진이 대표 사진이다
  async function uploadedPhotoKeys() {
    if (photoKeys.length) return photoKeys;
    const ids = photoUploadIds(photos);
    return Promise.all(
      ids.map((id, index) =>
        uploadPhoto(
          photoUploads.current,
          detail.sharedTicketId,
          id,
          photos[index],
        ),
      ),
    );
  }

  function replacePhotos(uris: string[]) {
    setPhotos(uris);
    setPhotoKeys([]);
    setDrafts([]);
    setHighlightedDraftNo(undefined);
    setPickedDesignId(null);
    setRegenerationRemaining(undefined);
    setSelected(null);
  }

  const pickPhotos = () =>
    run(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: PHOTO_UPLOAD_MAX_COUNT - photos.length,
      });
      if (!result.canceled) {
        replacePhotos(
          [...photos, ...result.assets.map((asset) => asset.uri)].slice(
            0,
            PHOTO_UPLOAD_MAX_COUNT,
          ),
        );
      }
    }, "사진을 선택하지 못했어요.");

  const generate = (regenerate = false) =>
    run(
      async () => {
        if (draftLimitReached) return;
        const keys = await uploadedPhotoKeys();
        setPhotoKeys(keys);
        const result = await createAiDrafts(detail.sharedTicketId, {
          photoKeys: keys,
          moodPrompt: mood,
          orientation,
          ...(regenerate
            ? { regenerateFrom: drafts.map((draft) => draft.design.designId) }
            : {}),
        });
        setDrafts(result.drafts);
        setHighlightedDraftNo(undefined);
        setPickedDesignId(null);
        setRegenerationRemaining(
          result.regeneration === null ? null : result.regeneration?.remaining,
        );
        setSelected(null);
      },
      "초안을 불러오지 못했어요.",
      true,
    );

  const replacePhotoAt = (index: number) =>
    run(async () => {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
      });
      if (result.canceled || !result.assets[0]) return;
      const replacement = result.assets[0].uri;
      setPhotos((current) =>
        current.map((uri, position) =>
          position === index ? replacement : uri,
        ),
      );
      setPhotoKeys([]);
    }, "사진을 바꾸지 못했어요.");

  const addPhotos = () =>
    run(async () => {
      const remaining = PHOTO_UPLOAD_MAX_COUNT - photos.length;
      if (remaining <= 0) return;
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: true,
        selectionLimit: remaining,
      });
      if (result.canceled || result.assets.length === 0) return;
      setPhotos((current) =>
        [...current, ...result.assets.map((asset) => asset.uri)].slice(
          0,
          PHOTO_UPLOAD_MAX_COUNT,
        ),
      );
      setPhotoKeys([]);
    }, "사진을 추가하지 못했어요.");

  const closeEditor = () => {
    if (drafts.length === 0) {
      onClose();
      return;
    }
    Alert.alert(
      "티켓 만들기를 그만할까요?",
      initial
        ? "마지막 임시저장 이후 변경한 내용은 사라져요."
        : "초안은 다시 불러올 수 없어요.",
      [
        { text: "이어서 만들기", style: "cancel" },
        { text: "나가기", style: "destructive", onPress: onClose },
      ],
    );
  };

  const saveProgress = () =>
    run(async () => {
      if (!selected || issued || stage === "issue") return;
      await saveDraft(
        userId,
        {
          groupId: detail.groupId,
          sharedTicketId: detail.sharedTicketId,
          date: detail.ticketDate,
          drafts,
          selectedNo: highlightedDraft.draftNo,
          pickedDesignId,
          regenerationRemaining,
          orientation,
          mood,
          memo,
          memoAppearance,
          stickers,
          stage,
        },
        photos,
      );
      onSaved();
    }, "임시저장하지 못했어요.");

  const save = () =>
    run(async () => {
      if (!selected || issued) return;
      const keys = await uploadedPhotoKeys();
      setPhotoKeys(keys);
      const result = await issueTicket(detail.sharedTicketId, {
        photoKeys: keys,
        memo: memo.trim(),
        design: {
          ...selected.design,
          memoStyle: memoAppearance,
          ...(stickers.length > 0 && {
            stickers: stickers.map(
              ({ stickerId, x, y, scale, rotation, inkBounds }) => ({
                stickerId,
                x,
                y,
                scale,
                rotation,
                inkBounds,
              }),
            ),
          }),
        },
      });
      setPrinting(true);
      setIssued(result);
      onCompleted();
    }, "티켓을 저장하지 못했어요.");

  if (selected) {
    const body =
      DESIGN_LAYOUTS[
        findDesign(selected.design.designId)?.orientation ?? "horizontal"
      ].body;
    const bodyAspectRatio = body.w / body.h;
    const zoomBaseWidth = Math.max(
      1,
      Math.min(392, width - 32, height * 0.44 * bodyAspectRatio),
    );
    const editorDisabled = busy || editingUnavailable;
    const dispenserDesignId =
      issued?.design.designId ?? selected.design.designId;
    const title = issued
      ? printing
        ? "발권 중"
        : "발권 완료"
      : stage === "decorate"
        ? "티켓 꾸미기"
        : stage === "memo"
          ? "뒷면 메모"
          : "발권하기";
    const openMemo = async () => {
      if (selected) await preloadTicketBackImage(selected.design.designId);
      setMemoBeforeEdit(memo);
      setMemoAppearanceBeforeEdit(memoAppearance);
      setStage("memo");
    };
    const back = () => {
      if (issued) onIssued();
      else if (stage === "memo") {
        setMemo(memoBeforeEdit);
        setMemoAppearance(memoAppearanceBeforeEdit);
        setStage("decorate");
      } else if (stage === "issue") setStage("decorate");
      else setSelected(null);
    };
    const issuedPhotos =
      issued && initial ? issued.photos.map((photo) => photo.url) : photos;
    const header = (
      <TicketHeader
        title={title}
        backLabel={stage === "memo" ? "취소" : "뒤로가기"}
        cancel={stage === "memo"}
        onBack={back}
        disabled={busy || printing}
        actions={
          !issued &&
          stage !== "issue" && (
            <>
              <Pressable
                accessibilityRole="button"
                onPress={() => void saveProgress()}
                disabled={busy || editingUnavailable}
                style={styles.actionBox}
              >
                <Text style={styles.headerAction}>임시저장</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                onPress={() => setStage("issue")}
                disabled={busy || editingUnavailable}
                style={styles.actionBox}
              >
                <Text style={[styles.headerAction, styles.blueText]}>완료</Text>
              </Pressable>
            </>
          )
        }
      />
    );

    if (stage === "decorate") {
      return (
        <SafeAreaView
          style={[styles.screen, styles.decoratingScreen]}
          edges={["left", "right"]}
        >
          {header}
          <View
            style={styles.editorCanvas}
            onLayout={({ nativeEvent }) =>
              setDecorateAreaHeight(nativeEvent.layout.height)
            }
          >
            <TicketZoom
              ref={zoom}
              enabled={frontTool === "스티커" && !editorDisabled}
              blockPan={stickerDragging}
              aspectRatio={bodyAspectRatio}
              tabs={(resetZoom, zoomed) => (
                <View style={styles.faceTabs}>
                  <TicketEditorTab
                    label="앞면"
                    selected
                    onPress={() => setStage("decorate")}
                  />
                  <TicketEditorTab
                    label="뒷면 메모"
                    disabled={editorDisabled}
                    onPress={openMemo}
                    style={styles.memoTab}
                  />
                  {zoomed && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="티켓 확대 원래대로"
                      onPress={resetZoom}
                      style={styles.zoomReset}
                    >
                      <Text
                        style={[
                          styles.headerAction,
                          styles.blueText,
                          styles.zoomResetText,
                        ]}
                      >
                        원래대로
                      </Text>
                    </Pressable>
                  )}
                </View>
              )}
              handles={(width, height, zoomScale) =>
                frontTool === "스티커" && !editorDisabled ? (
                  <StickerPlacementHandles
                    stickers={stickers}
                    width={width}
                    height={height}
                    selectedIndex={selectedStickerIndex}
                    zoomScale={zoomScale}
                    onSelect={setActiveStickerIndex}
                    onDragStart={handleStickerDragStart}
                    onDragChange={handleStickerDrag}
                    onChange={handleStickerPlacementChange}
                  />
                ) : null
              }
            >
              {(width) => (
                <View style={{ width, height: (width * body.h) / body.w }}>
                  <TicketRenderer
                    designId={selected.design.designId}
                    photoUris={photos}
                    values={values}
                    width={width}
                    part="body"
                    stickers={
                      frontTool === "스티커" && !editorDisabled ? [] : stickers
                    }
                    showPhotoLoading
                  />
                </View>
              )}
            </TicketZoom>
            <TicketToolPanel
              style={[
                styles.decorateTools,
                frontTool === "스티커" && styles.stickerTools,
              ]}
              stickers={frontTool === "스티커"}
              catalogHeight={
                catalogHeight +
                (frontTool === "스티커" && selectedSticker && !editorDisabled
                  ? 84
                  : 0)
              }
              availableHeight={decorateAreaHeight}
              minPreviewHeight={zoomBaseWidth / bodyAspectRatio + 76}
            >
              <View
                style={[
                  styles.frontTools,
                  frontTool === "스티커" && styles.stickerFrontTools,
                ]}
              >
                {(["사진", "스티커"] as const).map((tool) => (
                  <TicketEditorTab
                    key={tool}
                    label={tool}
                    coral
                    underlineSelected
                    selected={frontTool === tool}
                    disabled={editorDisabled}
                    onPress={() => setFrontTool(tool)}
                  />
                ))}
              </View>
              {frontTool === "스티커" &&
                !editorDisabled &&
                selectedSticker &&
                selectedStickerIndex !== undefined && (
                  <View>
                    <TicketEditorSlider
                      label="크기"
                      value={selectedSticker.scale}
                      min={TICKET_STICKER_SCALE_MIN}
                      max={TICKET_STICKER_SCALE_MAX}
                      onChange={(scale) =>
                        updateSticker(selectedStickerIndex, { scale })
                      }
                    />
                    <TicketEditorSlider
                      label="회전"
                      value={selectedSticker.rotation}
                      min={0}
                      max={359}
                      degreeStep={1}
                      onChange={(rotation) =>
                        updateSticker(selectedStickerIndex, {
                          rotation: Math.round(rotation),
                        })
                      }
                    />
                  </View>
                )}
              {frontTool === "스티커" ? (
                <TicketStickerEditor
                  designPack={
                    findDesign(selected.design.designId)?.stickerPack ?? null
                  }
                  stickerCount={stickers.length}
                  recentIds={recentStickerIds}
                  disabled={editorDisabled}
                  scrollEnabled={!stickerDragging}
                  onRowHeight={setCatalogHeight}
                  onAdd={addSticker}
                />
              ) : (
                <ScrollView contentContainerStyle={styles.photos}>
                  {photos.map((uri, index) => (
                    <Pressable
                      key={index}
                      accessibilityRole="button"
                      accessibilityLabel={`사진 ${index + 1} 변경`}
                      disabled={busy || editingUnavailable}
                      onPress={() => void replacePhotoAt(index)}
                      style={styles.slot}
                    >
                      <Image source={{ uri }} style={styles.photo} />
                      <Text style={styles.photoChangeBadge}>변경</Text>
                    </Pressable>
                  ))}
                  {photos.length < PHOTO_UPLOAD_MAX_COUNT && (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="추억 사진 추가"
                      disabled={busy || editingUnavailable}
                      onPress={() => void addPhotos()}
                      style={styles.slot}
                    >
                      <Text style={styles.addIcon}>＋</Text>
                    </Pressable>
                  )}
                </ScrollView>
              )}
            </TicketToolPanel>
          </View>
        </SafeAreaView>
      );
    }

    if (stage === "memo") {
      return (
        <SafeAreaView style={styles.screen} edges={["left", "right"]}>
          {header}
          <TicketMemoEditor
            designId={selected.design.designId}
            previewWidth={ticketPreviewWidth(
              selected.design.designId,
              Math.min(342, width - 48),
            )}
            values={values}
            date={detail.ticketDate}
            memo={memo}
            onMemo={setMemo}
            appearance={memoAppearance}
            onAppearance={setMemoAppearance}
            disabled={editorDisabled}
          />
        </SafeAreaView>
      );
    }

    return (
      <SafeAreaView style={styles.screen} edges={["left", "right"]}>
        {header}
        <ScrollView contentContainerStyle={styles.assembly}>
          <View style={styles.dispenserScreen}>
            <View style={[styles.dispenser, { width: dispenserWidth }]}>
              <View
                style={[
                  styles.dispenserSlot,
                  { left: (dispenserWidth - 183) / 2 },
                ]}
              />
              <View
                style={[
                  styles.dispenserOutput,
                  {
                    left: (dispenserWidth - dispenserOutputWidth) / 2,
                    width: dispenserOutputWidth,
                    height: dispenserOutputHeight,
                  },
                ]}
              >
                <Animated.View
                  style={[
                    styles.dispenserTicketViewport,
                    {
                      opacity: issued ? 1 : 0,
                      transform: [
                        {
                          translateY: issued
                            ? printProgress.interpolate({
                                inputRange: [0, 1],
                                outputRange: [
                                  -dispenserWidth + dispenserOutputPadding + 4,
                                  0,
                                ],
                              })
                            : -dispenserWidth + dispenserOutputPadding + 4,
                        },
                      ],
                    },
                  ]}
                >
                  {findDesign(dispenserDesignId)?.orientation === "vertical" ? (
                    <TicketRenderer
                      designId={dispenserDesignId}
                      stickers={stickers}
                      photoUris={issuedPhotos}
                      values={values}
                      width={dispenserTicketHeight}
                      hideLoadingIndicator
                    />
                  ) : (
                    <View
                      style={{
                        width: dispenserWidth,
                        height: dispenserTicketHeight,
                        transform: [{ rotate: "-90deg" }],
                      }}
                    >
                      <TicketRenderer
                        designId={dispenserDesignId}
                        stickers={stickers}
                        photoUris={issuedPhotos}
                        values={values}
                        width={dispenserWidth}
                        hideLoadingIndicator
                      />
                    </View>
                  )}
                </Animated.View>
              </View>
              <Image
                source={dispenserMori}
                accessibilityLabel="메모리 마스코트"
                resizeMode="contain"
                style={styles.dispenserMascot}
              />
            </View>
            <View style={[styles.dispenserAction, { width: dispenserWidth }]}>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || printing }}
                disabled={busy || printing || (!issued && editingUnavailable)}
                onPress={issued ? onOpenTodaysTickets : () => void save()}
                style={[
                  styles.issueButton,
                  issued && styles.issueCompleteButton,
                  (busy || printing) && styles.issueButtonPending,
                  !issued && editingUnavailable && styles.actionDisabled,
                ]}
              >
                <Text style={styles.actionText}>
                  {issued
                    ? printing
                      ? "발권 중"
                      : "오늘의 티켓 보러가기"
                    : busy
                      ? "발권 중"
                      : "발권하기"}
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={["left", "right"]}>
      <TicketHeader
        title={detail.ticketDate.replaceAll("-", ".")}
        backLabel="공동 티켓으로 돌아가기"
        disabled={busy}
        onBack={closeEditor}
      />
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text accessibilityRole="header" style={styles.heading}>
          내 티켓 만들기
        </Text>
        <View
          style={styles.progress}
          accessibilityLabel={`4단계 중 ${step}단계`}
        >
          {[1, 2, 3, 4].map((number) => (
            <View
              key={number}
              style={[
                styles.progressSegment,
                number <= step && styles.progressActive,
              ]}
            />
          ))}
        </View>
        {drafts.length === 0 && (
          <>
            <View style={styles.fieldHeading}>
              <Text style={styles.label}>
                추억 사진 (최대 {PHOTO_UPLOAD_MAX_COUNT}장)
              </Text>
              <Text style={styles.count}>
                {photos.length} / {PHOTO_UPLOAD_MAX_COUNT}장
              </Text>
            </View>
            <View style={styles.photos}>
              {Array.from({ length: PHOTO_UPLOAD_MAX_COUNT }, (_, index) => {
                const uri = photos[index];
                return uri ? (
                  <View key={index} style={styles.slot}>
                    <Image
                      source={{ uri }}
                      accessibilityLabel={`사진 ${index + 1}`}
                      style={styles.photo}
                    />
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`사진 ${index + 1} 삭제`}
                      disabled={busy || editingUnavailable || draftLimitReached}
                      hitSlop={6}
                      onPress={() =>
                        replacePhotos(
                          photos.filter((_, position) => position !== index),
                        )
                      }
                      style={styles.removePhoto}
                    >
                      <Text style={styles.removeIcon}>×</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    key={index}
                    accessibilityRole="button"
                    accessibilityLabel={`추억 사진 ${index + 1} 추가`}
                    disabled={busy || editingUnavailable || draftLimitReached}
                    onPress={() => void pickPhotos()}
                    style={styles.slot}
                  >
                    <Text style={styles.addIcon}>＋</Text>
                  </Pressable>
                );
              })}
            </View>
            <View
              style={styles.orientationChoices}
              accessibilityLabel="티켓 형식"
            >
              {DESIGN_ORIENTATIONS.map((option) => {
                const active = option === orientation;
                const vertical = option === "vertical";
                const label = vertical ? "세로형" : "가로형";
                return (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={label}
                    accessibilityState={{
                      checked: active,
                      disabled: orientationLocked,
                    }}
                    disabled={orientationLocked}
                    onPress={() => setOrientation(option)}
                    style={[
                      styles.orientationCard,
                      active && styles.orientationCardSelected,
                    ]}
                  >
                    <OrientationThumbnail vertical={vertical} />
                    <Text style={styles.orientationLabel}>
                      {active ? "●" : "○"} {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.fieldHeading}>
              <Text style={styles.label}>티켓 분위기</Text>
              <Text style={styles.count}>
                {mood.length}/{MOOD_PROMPT_MAX}
              </Text>
            </View>
            <TextInput
              accessibilityLabel="티켓 분위기"
              placeholder="예: 따뜻한 노을빛 여행 / 세련된 전시회 기록"
              placeholderTextColor="#969EAD"
              style={styles.input}
              editable={!busy && !editingUnavailable && !draftLimitReached}
              multiline
              maxLength={MOOD_PROMPT_MAX}
              value={mood}
              onChangeText={setMood}
            />
            <EditorButton
              label="초안 만들기"
              disabled={
                busy ||
                editingUnavailable ||
                draftLimitReached ||
                photos.length === 0
              }
              onPress={() => void generate()}
            />
            {draftGenerating && (
              <View
                style={styles.draftLoadingStatus}
                accessibilityRole="progressbar"
              >
                <ActivityIndicator size="small" color={BRAND_PRIMARY} />
                <Text
                  style={styles.draftLoadingText}
                  accessibilityLiveRegion="polite"
                >
                  티켓 초안을 만들고 있어요
                </Text>
              </View>
            )}
          </>
        )}
        {highlightedDraft && (
          <View style={[styles.draft, { width: draftPreviewWidth }]}>
            <View style={styles.draftPreview}>
              <TicketRenderer
                designId={previewDesignId}
                photoUris={photos}
                width={ticketPreviewWidth(previewDesignId, draftPreviewWidth)}
                values={values}
                showPhotoLoading
              />
            </View>
            <View style={styles.draftCandidates}>
              {drafts.map((draft) => {
                const active =
                  pickedDesignId === null &&
                  highlightedDraft.draftNo === draft.draftNo;
                return (
                  <Pressable
                    key={draft.draftNo}
                    accessibilityRole="button"
                    accessibilityLabel={`초안 ${draft.draftNo} 미리보기`}
                    accessibilityState={{ selected: active }}
                    disabled={busy || editingUnavailable}
                    onPress={() => {
                      setPickedDesignId(null);
                      setHighlightedDraftNo(draft.draftNo);
                    }}
                    style={[
                      styles.draftCandidate,
                      active && styles.draftCandidateSelected,
                    ]}
                  >
                    <View style={styles.draftThumbnail}>
                      <TicketRenderer
                        designId={draft.design.designId}
                        photoUris={photos}
                        width={ticketPreviewWidth(
                          draft.design.designId,
                          draftThumbnailWidth,
                        )}
                        values={values}
                      />
                    </View>
                    <Text style={styles.draftCandidateLabel}>
                      {String(draft.draftNo).padStart(2, "0")}
                      {active ? " ✓" : ""}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <EditorButton
              label="이 디자인 선택"
              disabled={busy || editingUnavailable}
              onPress={() => {
                void preloadTicketBackImage(previewDesignId);
                setSelected(
                  pickedDesignId === null
                    ? highlightedDraft
                    : {
                        design: {
                          version: TICKET_DESIGN_VERSION,
                          method: "design",
                          designId: pickedDesignId,
                        },
                      },
                );
              }}
              draftAction
            />
            <Pressable
              accessibilityRole="button"
              disabled={busy || editingUnavailable}
              onPress={() => setBrowsing(true)}
              style={styles.browseAction}
            >
              <Text style={styles.browseLabel}>
                디자인 전체 보기 · {browseCount}개
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={regenerateDisabled}
              onPress={() => void generate(true)}
              style={[
                styles.regenerateAction,
                regenerateDisabled && styles.regenerateDisabled,
              ]}
            >
              <Text style={styles.regenerateLabel}>
                {busy ? "초안을 다시 만드는 중이에요…" : regenerationLabel}
              </Text>
            </Pressable>
          </View>
        )}
        {browsing && (
          <DesignBrowser
            orientation={orientation}
            photos={photos}
            values={values}
            recommendedIds={drafts.map((draft) => draft.design.designId)}
            selectedId={previewDesignId}
            onPick={pickDesign}
            onClose={() => setBrowsing(false)}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function OrientationThumbnail({ vertical }: { vertical: boolean }) {
  return (
    <View
      style={styles.orientationThumbnail}
      accessible={false}
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.orientationStub} />
      <View style={styles.orientationPreview}>
        <View
          style={[
            styles.orientationMark,
            vertical && styles.orientationMarkVertical,
          ]}
        >
          <View style={styles.orientationDot} />
          <View style={styles.orientationSilhouette} />
        </View>
      </View>
    </View>
  );
}

function EditorButton({
  label,
  disabled,
  onPress,
  draftAction = false,
}: {
  label: string;
  disabled: boolean;
  onPress: () => void;
  draftAction?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.action,
        draftAction && styles.draftAction,
        disabled && styles.actionDisabled,
      ]}
    >
      <Text style={styles.actionText}>{label}</Text>
    </Pressable>
  );
}

const accent = BRAND_PRIMARY;
const ink = "#303649";
const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: "#FFFFFF" },
  decoratingScreen: { overflow: "hidden" },
  editorCanvas: { flex: 1, position: "relative", overflow: "hidden" },
  assembly: {
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 28,
    gap: 16,
  },
  decorateTools: {
    paddingTop: 8,
    paddingHorizontal: 24,
    paddingBottom: 12,
  },
  stickerTools: { gap: 8, paddingTop: 4 },
  actionBox: { height: 44, justifyContent: "center" },
  headerAction: { color: "#282B33", fontSize: 14, fontWeight: "500" },
  blueText: { color: BRAND_PRIMARY },
  faceTabs: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 40,
  },
  memoTab: { width: 89 },
  zoomReset: { marginLeft: "auto", paddingHorizontal: 4 },
  zoomResetText: { fontSize: 12 },
  frontTools: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 40,
    marginTop: 8,
  },
  stickerFrontTools: { marginTop: 0 },
  photoChangeBadge: {
    position: "absolute",
    bottom: 4,
    right: 4,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 4,
    backgroundColor: "#282B33",
    color: "#FFFFFF",
    fontSize: 10,
  },
  dispenserScreen: { width: "100%", alignItems: "center", gap: 16 },
  dispenser: {
    height: 410,
    position: "relative",
    alignItems: "center",
    overflow: "hidden",
    borderRadius: 28,
    backgroundColor: "#F4F5F7",
  },
  dispenserSlot: {
    position: "absolute",
    top: 16,
    width: 183,
    height: 11,
    borderRadius: 5.5,
    backgroundColor: "#282B33",
    zIndex: 1,
  },
  dispenserOutput: {
    position: "absolute",
    top: 26,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  dispenserTicketViewport: {
    alignItems: "center",
    justifyContent: "center",
    width: "100%",
    height: "100%",
  },
  dispenserMascot: {
    position: "absolute",
    right: 18,
    bottom: 30,
    width: 50,
    height: 34,
  },
  dispenserAction: { minHeight: 48, alignItems: "flex-end" },
  issueButton: {
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 22,
    minWidth: 128,
    backgroundColor: BRAND_PRIMARY,
    justifyContent: "center",
    alignItems: "center",
  },
  issueCompleteButton: { minWidth: 167 },
  issueButtonPending: { opacity: 0.5 },
  content: {
    paddingTop: 20,
    paddingHorizontal: 16,
    paddingBottom: 24,
    gap: 14,
  },
  draftLoadingStatus: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: BRAND_PRIMARY,
    backgroundColor: "#EEF3FF",
    gap: 12,
  },
  draftLoadingText: {
    color: BRAND_PRIMARY,
    fontSize: 13,
    lineHeight: 20,
    fontWeight: "600",
  },
  heading: { color: ink, fontSize: 16, fontWeight: "600" },
  progress: { flexDirection: "row", gap: 8 },
  progressSegment: {
    flex: 1,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#E5E7EB",
  },
  progressActive: { backgroundColor: accent },
  orientationChoices: { flexDirection: "row", gap: 12 },
  orientationCard: {
    flex: 1,
    minHeight: 112,
    gap: 12,
    justifyContent: "center",
    padding: 12,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: "#E2E5EC",
  },
  orientationCardSelected: { borderColor: accent, borderWidth: 1.5 },
  orientationThumbnail: {
    width: "100%",
    maxWidth: 130,
    aspectRatio: 2.5,
    alignSelf: "center",
    flexDirection: "row",
    borderWidth: 1,
    borderColor: "#E2E5EC",
    borderRadius: 4,
    overflow: "hidden",
  },
  orientationStub: { width: "20%", padding: 2, backgroundColor: "#E1EBF2" },
  orientationPreview: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F4F6F9",
  },
  orientationMark: { gap: 2, alignItems: "center" },
  orientationMarkVertical: { transform: [{ rotate: "90deg" }] },
  orientationDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: "#34416F",
  },
  orientationSilhouette: {
    width: 13,
    height: 6,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    backgroundColor: "#34416F",
  },
  orientationLabel: { color: ink, fontSize: 14, fontWeight: "500" },
  fieldHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  label: { color: ink, fontSize: 12, lineHeight: 16 },
  count: { color: accent, fontSize: 12, lineHeight: 16 },
  photos: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingTop: 12,
    marginBottom: 4,
  },
  slot: {
    flex: 1,
    maxWidth: 76,
    aspectRatio: 1,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F1F2F5",
  },
  photo: { width: "100%", height: "100%", borderRadius: 10 },
  removePhoto: {
    position: "absolute",
    right: 2,
    top: 2,
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#303649",
  },
  removeIcon: { color: "#FFFFFF", fontSize: 15, lineHeight: 18 },
  addIcon: { color: accent, fontSize: 23 },
  input: {
    minHeight: 120,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E5EC",
    padding: 12,
    color: ink,
    textAlignVertical: "top",
  },
  action: {
    alignSelf: "stretch",
    height: 48,
    borderRadius: 14,
    backgroundColor: accent,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: 16,
  },
  actionDisabled: { backgroundColor: "#DDE1F7" },
  actionText: { color: "#FFFFFF", fontSize: 14, fontWeight: "500" },
  draft: { gap: 12, alignSelf: "center" },
  draftPreview: { alignSelf: "center", borderRadius: 11, overflow: "hidden" },
  draftCandidates: { flexDirection: "row", gap: 12, marginBottom: 4 },
  draftCandidate: {
    flex: 1,
    minHeight: 82,
    paddingTop: 10,
    paddingBottom: 8,
    alignItems: "center",
    gap: 7,
    borderWidth: 1,
    borderRadius: 12,
    borderColor: "#E7E8EC",
    backgroundColor: "#FFFFFF",
  },
  draftCandidateSelected: { borderWidth: 1.5, borderColor: BRAND_PRIMARY },
  draftThumbnail: { borderRadius: 3, overflow: "hidden" },
  draftCandidateLabel: { fontSize: 12, fontWeight: "500", color: "#282B33" },
  draftAction: { height: 52, borderRadius: 16, backgroundColor: BRAND_PRIMARY },
  regenerateAction: {
    minHeight: 44,
    borderRadius: 22,
    borderColor: "#C6D6FF",
    borderWidth: 1,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  regenerateDisabled: { opacity: 0.5 },
  regenerateLabel: { color: BRAND_PRIMARY, fontSize: 14, fontWeight: "500" },
  browseAction: {
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  browseLabel: {
    color: BRAND_PRIMARY,
    fontSize: 14,
    fontWeight: "600",
    textDecorationLine: "underline",
  },
});
