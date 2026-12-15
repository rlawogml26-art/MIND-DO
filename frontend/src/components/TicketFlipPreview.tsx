import { BRAND_PRIMARY } from "../lib/brand-color";
import {
  DESIGN_LAYOUTS,
  findDesign,
  type MyTicket,
  type TicketTextValues,
} from "@mind-do/shared";
import { useRef, useState, type ReactNode, type Ref } from "react";
import {
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { stickerUrisFromImages } from "../lib/ticket-stickers";
import TicketRenderer from "./TicketRenderer";

const colors = { text: "#252B45", secondary: "#78819A" };
const legacyPhotoHeightRatio = 0.39;
const legacyTicketCaptionHeight = 25;
const legacyTicketPadding = 6;
const legacyTicketBorder = 1;
const legacyTicketChromeHeight =
  legacyTicketCaptionHeight + 2 * (legacyTicketPadding + legacyTicketBorder);
function ticketRatio(part: "ticket" | "body") {
  const { w, h } = DESIGN_LAYOUTS.horizontal[part];
  return h / w;
}

type PortraitProps = {
  values: TicketTextValues;
  onClose: () => void;
} & ({ part?: "body"; ticket: MyTicket } | { part: "stub"; ticket?: MyTicket });

export function TicketPortraitModal({
  ticket,
  values,
  onClose,
  part,
}: PortraitProps) {
  const [stage, setStage] = useState({ width: 0, height: 0 });
  const [showingBack, setShowingBack] = useState(false);
  const design = ticket?.design && findDesign(ticket.design.designId);
  const upright = design?.orientation === "vertical";
  const ratio = design
    ? ticketRatio(part === "body" ? "body" : "ticket")
    : legacyPhotoHeightRatio;
  const chrome = design ? 0 : legacyTicketChromeHeight;
  const length = Math.min(stage.height, (stage.width - chrome) / ratio);
  const breadth = length * ratio + chrome;
  const stub = DESIGN_LAYOUTS.horizontal.stub;
  const stubWidth = Math.min(stage.width, (stage.height * stub.w) / stub.h);

  return (
    <TicketPortraitFrame onClose={onClose} onLayout={setStage}>
      {part === "stub"
        ? stubWidth > 0 &&
          (design ? (
            <TicketRenderer
              designId={design.id}
              part="stub"
              lieDown
              showPhotoLoading
              photoUris={[]}
              values={values}
              width={stubWidth}
            />
          ) : (
            <View
              style={[
                styles.stub,
                { width: stubWidth, aspectRatio: stub.w / stub.h },
              ]}
            >
              <Text style={styles.stubLabel}>MEMO:RE</Text>
              <Text style={styles.stubTitle}>
                {values.title || "공동 티켓"}
              </Text>
              <Text style={styles.stubLabel}>
                {formattedDate(values.date)}
                {"\n"}
                {values.groupName}
              </Text>
            </View>
          ))
        : length > 0 && (
            <View style={{ width: breadth, height: length }}>
              <View
                style={
                  upright
                    ? undefined
                    : {
                        position: "absolute",
                        width: length,
                        height: breadth,
                        left: (breadth - length) / 2,
                        top: (length - breadth) / 2,
                        transform: [{ rotate: "90deg" }],
                      }
                }
              >
                <TicketFlipPreview
                  ticket={ticket}
                  part={part}
                  values={values}
                  width={upright ? breadth : length}
                  upright={upright}
                  showingBack={showingBack}
                  onPress={() => setShowingBack((current) => !current)}
                  scrollableMemo
                />
              </View>
            </View>
          )}
    </TicketPortraitFrame>
  );
}

export function TicketPortraitFrame({
  children,
  onClose,
  onLayout,
}: {
  children: ReactNode;
  onClose: () => void;
  onLayout?: (size: { width: number; height: number }) => void;
}) {
  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.modal}>
        <View
          style={styles.modalStage}
          onLayout={({ nativeEvent: { layout } }) => onLayout?.(layout)}
        >
          {children}
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={onClose}
          style={styles.modalClose}
        >
          <Text style={styles.modalCloseLabel}>돌아가기</Text>
        </Pressable>
      </SafeAreaView>
    </Modal>
  );
}

function formattedDate(date: string) {
  return date.replace(/-/g, ".");
}

export function PersonalPhotoTicket({
  ticket,
  width,
  onPhotoLoad,
}: {
  ticket: MyTicket;
  width: number;
  onPhotoLoad?: (index: number) => void;
}) {
  const photos = ticket.photos.map((photo) => photo.url);
  const photoHeight = width * legacyPhotoHeightRatio;
  return (
    <View style={[styles.personalPhotoTicket, { width }]}>
      <View style={[styles.personalPhotoCollage, { height: photoHeight }]}>
        {photos.length === 1 ? (
          <Image
            source={{ uri: photos[0] }}
            style={styles.personalPhotoSingle}
            resizeMode="cover"
            onLoad={() => onPhotoLoad?.(0)}
          />
        ) : photos.length > 1 ? (
          <>
            <Image
              source={{ uri: photos[0] }}
              style={styles.personalPhotoMain}
              resizeMode="cover"
              onLoad={() => onPhotoLoad?.(0)}
            />
            <View style={styles.personalPhotoSide}>
              {photos.slice(1).map((uri, index) => (
                <Image
                  key={`${index}-${uri}`}
                  source={{ uri }}
                  style={styles.personalPhotoThumb}
                  resizeMode="cover"
                  onLoad={() => onPhotoLoad?.(index + 1)}
                />
              ))}
              {photos.length === 2 && (
                <View style={styles.personalPhotoThumbPlaceholder} />
              )}
            </View>
          </>
        ) : (
          <View style={styles.personalPhotoPlaceholder}>
            <Text style={styles.personalPhotoPlaceholderText}>
              사진이 없어요
            </Text>
          </View>
        )}
      </View>
      <View style={styles.personalPhotoCaptionRow}>
        <Text style={styles.personalPhotoTitle} numberOfLines={1}>
          나의 티켓
        </Text>
        <Text style={styles.personalPhotoDate}>
          {formattedDate(ticket.visitDate)}
        </Text>
      </View>
    </View>
  );
}

function PersonalTicketBack({
  ticket,
  width,
  height,
}: {
  ticket: MyTicket;
  width: number;
  height: number;
}) {
  return (
    <View style={[styles.personalTicketBack, { width, height }]}>
      <View style={styles.personalTicketBackHeader}>
        <Text style={styles.personalTicketBackLabel}>MEMORY NOTE</Text>
        <Text style={styles.personalTicketBackDate}>
          {formattedDate(ticket.visitDate)}
        </Text>
      </View>
      <ScrollView nestedScrollEnabled>
        <Text style={styles.personalTicketBackMemo}>
          {ticket.memo?.trim() || "이날의 기억을 적어 주세요"}
        </Text>
      </ScrollView>
    </View>
  );
}

export default function TicketFlipPreview({
  ticket,
  part,
  values,
  width,
  showingBack,
  onPress,
  snapshotRef,
  captureViewRef,
  onCaptureReady,
  opensPortrait = false,
  upright = false,
  scrollableMemo = false,
}: {
  ticket: MyTicket;
  part?: "body";
  values: TicketTextValues;
  width: number;
  showingBack: boolean;
  onPress: () => void;
  snapshotRef?: Ref<() => Promise<Uint8Array | null>>;
  captureViewRef?: Ref<View>;
  onCaptureReady?: (ready: boolean) => void;
  opensPortrait?: boolean;
  upright?: boolean;
  scrollableMemo?: boolean;
}) {
  const loadedPhotos = useRef(new Set<number>());
  const design = ticket.design && findDesign(ticket.design.designId);
  const ratio = ticketRatio(part ?? "ticket");
  const height = design
    ? upright
      ? width / ratio
      : width * ratio
    : width * legacyPhotoHeightRatio + legacyTicketChromeHeight;

  return (
    <Pressable
      disabled={scrollableMemo && showingBack}
      accessibilityRole="button"
      accessibilityLabel={
        opensPortrait
          ? "티켓 크게 보기"
          : showingBack
            ? "티켓 앞면 보기"
            : "티켓 뒷면 보기"
      }
      onPress={onPress}
      style={({ pressed }) => [
        styles.groupTicketPreview,
        pressed && styles.slotPressed,
      ]}
    >
      {/* 확대 중에는 양쪽을 유지해 뒤집을 때 사진과 디자인을 다시 읽지 않는다. */}
      <View
        style={showingBack && styles.hiddenFace}
        pointerEvents={showingBack ? "none" : "auto"}
        importantForAccessibility={showingBack ? "no-hide-descendants" : "auto"}
      >
        {design ? (
          <TicketRenderer
            designId={design.id}
            part={part}
            stickers={ticket.design?.stickers}
            stickerUris={stickerUrisFromImages(ticket.stickerImages)}
            photoUris={ticket.photos.map((photo) => photo.url)}
            values={values}
            width={width}
            lieDown={!upright}
            showPhotoLoading
            snapshotRef={snapshotRef}
          />
        ) : (
          <View ref={captureViewRef} collapsable={false}>
            <PersonalPhotoTicket
              ticket={ticket}
              width={width}
              onPhotoLoad={(index) => {
                loadedPhotos.current.add(index);
                const ready =
                  loadedPhotos.current.size === ticket.photos.length;
                onCaptureReady?.(ready);
              }}
            />
          </View>
        )}
      </View>
      {!opensPortrait && (
        <View
          style={[StyleSheet.absoluteFill, !showingBack && styles.hiddenFace]}
          pointerEvents={showingBack ? "auto" : "none"}
          importantForAccessibility={
            showingBack ? "auto" : "no-hide-descendants"
          }
        >
          {design?.back ? (
            <TicketRenderer
              designId={design.id}
              part={part}
              photoUris={[]}
              values={values}
              width={width}
              lieDown={!upright}
              side="back"
              memo={ticket.memo}
              memoStyle={ticket.design?.memoStyle}
              scrollMemo={scrollableMemo}
              showPhotoLoading
            />
          ) : (
            <PersonalTicketBack ticket={ticket} width={width} height={height} />
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hiddenFace: { opacity: 0 },
  stub: {
    backgroundColor: "#E8CAC2",
    padding: 20,
    borderRadius: 12,
    justifyContent: "space-between",
  },
  stubLabel: { fontSize: 18, color: colors.text },
  stubTitle: { fontSize: 26, fontWeight: "600", color: colors.text },
  modal: {
    flex: 1,
    paddingHorizontal: 20,
    paddingVertical: 24,
    gap: 24,
    backgroundColor: "rgba(28, 30, 44, 0.48)",
  },
  modalStage: { flex: 1, alignItems: "center", justifyContent: "center" },
  modalClose: {
    backgroundColor: BRAND_PRIMARY,
    borderRadius: 24,
    minHeight: 48,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCloseLabel: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  slotPressed: { opacity: 0.8, transform: [{ scale: 0.97 }] },
  groupTicketPreview: {
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 10,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 2,
  },
  personalPhotoTicket: {
    overflow: "hidden",
    borderRadius: 12,
    backgroundColor: "#F2F3F6",
    padding: legacyTicketPadding,
    borderWidth: legacyTicketBorder,
    borderColor: "#E6E8ED",
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 3,
    elevation: 2,
  },
  personalPhotoCollage: {
    width: "100%",
    flexDirection: "row",
    gap: 4,
    overflow: "hidden",
    borderRadius: 7,
    backgroundColor: "#E7E9EF",
  },
  personalPhotoSingle: { width: "100%", height: "100%" },
  personalPhotoMain: { width: "64%", height: "100%", borderRadius: 5 },
  personalPhotoSide: { flex: 1, gap: 4 },
  personalPhotoThumb: { flex: 1, width: "100%", borderRadius: 5 },
  personalPhotoThumbPlaceholder: { flex: 1 },
  personalPhotoPlaceholder: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  personalPhotoPlaceholderText: { color: colors.secondary, fontSize: 11 },
  personalPhotoCaptionRow: {
    height: legacyTicketCaptionHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 3,
  },
  personalPhotoTitle: {
    flex: 1,
    color: colors.text,
    fontSize: 11,
    fontWeight: "600",
  },
  personalPhotoDate: { color: colors.secondary, fontSize: 9, marginLeft: 8 },
  personalTicketBack: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#B9BDC6",
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 16,
    paddingVertical: 14,
    shadowColor: "#000000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.16,
    shadowRadius: 2,
    elevation: 2,
  },
  personalTicketBackHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  personalTicketBackLabel: {
    color: BRAND_PRIMARY,
    fontSize: 8,
    fontWeight: "700",
  },
  personalTicketBackDate: { color: colors.secondary, fontSize: 8 },
  personalTicketBackMemo: {
    marginTop: 18,
    color: "#454955",
    fontSize: 11,
    lineHeight: 16,
    textAlign: "left",
  },
});
