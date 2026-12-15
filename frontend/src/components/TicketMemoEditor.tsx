import {
  DESIGN_FONT_LABELS,
  MEMO_FONT_IDS,
  MEMO_STYLE_BASE_SIZE,
  MEMO_STYLE_LIMITS,
  PERSONAL_TICKET_MEMO_MAX,
  DESIGN_LAYOUTS,
  findDesign,
  type MemoStyle,
  type TicketTextValues,
} from "@mind-do/shared";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextStyle,
} from "react-native";
import TicketEditorSlider from "./TicketEditorSlider";
import { coralAccent } from "./TicketStickerEditor";
import TicketRenderer from "./TicketRenderer";

const tabs = ["입력", "폰트", "편집"] as const;
const tools = ["색상", "형식", "외곽선", "그림자", "배경", "정렬"] as const;
const formatButtons = [
  { symbol: "B", key: "bold", label: "굵게" },
  { symbol: "U", key: "underline", label: "밑줄" },
  { symbol: "I", key: "italic", label: "기울임" },
  { symbol: "S", key: "strike", label: "취소선" },
] as const;
const palettes = [
  ["#0750ED", "#FF7868", "#7455BA", "#337A5A", "#8C6B4F", "#8C99AC"],
  ["#282B33", "#6D7280", "#A7ABB5", "#B74D40", "#253858", "#64546C"],
];
const ink = "#282B33";
const blue = "#0750ED";
const line = "#E7E8EC";
const editorInset = 24;

function withOpacity(color: string, opacity: number) {
  return (
    color +
    Math.round(opacity * 255)
      .toString(16)
      .padStart(2, "0")
  );
}

function MemoPreview({
  date,
  memo,
  appearance,
}: {
  date: string;
  memo: string;
  appearance: MemoStyle;
}) {
  const fontSize = appearance.size ?? MEMO_STYLE_BASE_SIZE;
  const typography: TextStyle = {
    fontFamily: appearance.font === "serif" ? "serif" : undefined,
    fontSize,
    lineHeight: Math.round(
      fontSize * (appearance.lineSpacing ?? 22 / MEMO_STYLE_BASE_SIZE),
    ),
    fontWeight: appearance.bold ? "700" : "400",
    fontStyle: appearance.italic ? "italic" : "normal",
    textDecorationLine:
      appearance.underline && appearance.strike
        ? "underline line-through"
        : appearance.underline
          ? "underline"
          : appearance.strike
            ? "line-through"
            : "none",
    textAlign: appearance.align,
    letterSpacing: appearance.letterSpacing,
  };
  const outline = appearance.outlineWidth ?? 0;
  const shadowAngle = ((appearance.shadowAngle ?? 45) * Math.PI) / 180;
  const hasMemo = memo.trim().length > 0;
  const shadowOpacity = appearance.shadowOpacity ?? 1;
  const shadowStyle: TextStyle | undefined =
    appearance.shadowColor && shadowOpacity > 0
      ? {
          textShadowColor: withOpacity(appearance.shadowColor, shadowOpacity),
          textShadowOffset: {
            width: Math.cos(shadowAngle) * 2,
            height: Math.sin(shadowAngle) * 2,
          },
          textShadowRadius: 4,
        }
      : undefined;
  return (
    <View style={styles.note}>
      <View style={styles.noteHeader}>
        <Text style={styles.noteTitle}>MEMORY NOTE</Text>
        <Text style={styles.caption}>{date.replaceAll("-", ".")}</Text>
      </View>
      {hasMemo ? (
        <View
          style={{
            backgroundColor: appearance.backgroundColor
              ? withOpacity(
                  appearance.backgroundColor,
                  appearance.backgroundOpacity ?? 1,
                )
              : undefined,
          }}
        >
          {outline > 0 &&
            [
              [-1, 0],
              [1, 0],
              [0, -1],
              [0, 1],
            ].map(([x, y]) => (
              <Text
                key={`${x},${y}`}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[
                  StyleSheet.absoluteFill,
                  typography,
                  {
                    color: appearance.outlineColor ?? ink,
                    transform: [
                      { translateX: x * outline },
                      { translateY: y * outline },
                    ],
                  },
                ]}
              >
                {memo}
              </Text>
            ))}
          <Text
            style={[
              typography,
              {
                color: withOpacity(
                  appearance.color ?? ink,
                  appearance.opacity ?? 1,
                ),
              },
              shadowStyle,
            ]}
          >
            {memo}
          </Text>
        </View>
      ) : (
        <Text style={styles.previewPlaceholder}>
          메모를 입력하면 여기에 보여요.
        </Text>
      )}
    </View>
  );
}

type RangeKey =
  | "size"
  | "opacity"
  | "outlineWidth"
  | "shadowOpacity"
  | "shadowAngle"
  | "backgroundOpacity"
  | "letterSpacing"
  | "lineSpacing";

export default function TicketMemoEditor({
  header,
  designId,
  previewWidth,
  values,
  date,
  memo,
  onMemo,
  appearance,
  onAppearance,
  disabled,
}: {
  header: ReactNode;
  designId: string;
  previewWidth: number;
  values: TicketTextValues;
  date: string;
  memo: string;
  onMemo: (memo: string) => void;
  appearance: MemoStyle;
  onAppearance: (appearance: MemoStyle) => void;
  disabled: boolean;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("입력");
  const [tool, setTool] = useState<(typeof tools)[number]>("색상");
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  const editorScroll = useRef<ScrollView>(null);

  function revealMemoInput() {
    setKeyboardVisible(true);
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        editorScroll.current?.scrollToEnd({ animated: true }),
      ),
    );
  }

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => {
      setKeyboardVisible(true);
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          editorScroll.current?.scrollToEnd({ animated: true }),
        ),
      );
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      setKeyboardVisible(false);
      editorScroll.current?.scrollTo({ y: 0, animated: false });
    });
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  const design = findDesign(designId);
  const back = design?.back;
  const verticalDesign = design?.orientation === "vertical";
  const verticalPreviewHeight =
    verticalDesign && back
      ? previewWidth *
        (DESIGN_LAYOUTS.vertical.ticket.h / DESIGN_LAYOUTS.vertical.ticket.w)
      : undefined;
  const selectedFont = appearance.font ?? back?.memo.font ?? "sans";
  const fontTab = tab === "폰트";
  const update = (patch: MemoStyle) =>
    onAppearance({ ...appearance, ...patch });
  const slider = (
    label: string,
    key: RangeKey,
    limits: { min: number; max: number },
    initial: number,
  ) => (
    <TicketEditorSlider
      label={label}
      min={limits.min}
      max={limits.max}
      value={appearance[key] ?? initial}
      onChange={(value) => update({ [key]: value })}
    />
  );
  const colorKey =
    tool === "외곽선"
      ? "outlineColor"
      : tool === "그림자"
        ? "shadowColor"
        : tool === "배경"
          ? "backgroundColor"
          : "color";

  function selectColor(color: string) {
    if (colorKey !== "color" && appearance[colorKey] === color) {
      update({
        [colorKey]: undefined,
        ...(colorKey === "outlineColor" && { outlineWidth: 0 }),
      });
      return;
    }
    update({
      [colorKey]: color,
      ...(colorKey === "outlineColor" &&
        !appearance.outlineWidth && { outlineWidth: 1 }),
    });
  }

  const content = (
    <>
      <View
        style={[
          styles.stage,
          verticalDesign && styles.verticalMemoStage,
          verticalPreviewHeight !== undefined && {
            height: verticalPreviewHeight + 8,
          },
        ]}
      >
        {back ? (
          <TicketRenderer
            designId={designId}
            photoUris={[]}
            values={values}
            side="back"
            memo={memo}
            memoStyle={appearance}
            width={previewWidth}
            showPhotoLoading
          />
        ) : (
          <MemoPreview date={date} memo={memo} appearance={appearance} />
        )}
      </View>
      <View
        style={[styles.dock, fontTab && styles.fontDock]}
        pointerEvents={disabled ? "none" : "auto"}
      >
        <View style={styles.tabs}>
          {tabs.map((item) => (
            <Pressable
              key={item}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === item }}
              onPress={() => {
                Keyboard.dismiss();
                setTab(item);
              }}
              style={styles.tab}
            >
              <Text
                style={[styles.label, tab === item && styles.selectedLabel]}
              >
                {item}
              </Text>
              {tab === item && (
                <View
                  style={[styles.tabIndicator, { width: item.length * 13 }]}
                />
              )}
            </Pressable>
          ))}
        </View>
        {tab === "편집" && (
          <View style={styles.tools}>
            {tools.map((item) => (
              <Pressable
                key={item}
                accessibilityRole="tab"
                accessibilityState={{ selected: tool === item }}
                onPress={() => setTool(item)}
                style={styles.tool}
              >
                <Text
                  style={[styles.label, tool === item && styles.selectedLabel]}
                >
                  {item}
                </Text>
                {tool === item && (
                  <View
                    style={[styles.tabIndicator, { width: item.length * 13 }]}
                  />
                )}
              </Pressable>
            ))}
          </View>
        )}
        {fontTab ? (
          <>
            <View style={styles.fontSizeControl}>
              {slider(
                "글자 크기",
                "size",
                MEMO_STYLE_LIMITS.size,
                MEMO_STYLE_BASE_SIZE,
              )}
            </View>
            <ScrollView
              nestedScrollEnabled
              scrollEnabled
              showsVerticalScrollIndicator
              style={styles.fontList}
              contentContainerStyle={styles.panel}
            >
              <View style={styles.options}>
                {MEMO_FONT_IDS.map((font) => (
                  <Pressable
                    key={font}
                    accessibilityRole="button"
                    accessibilityState={{ selected: selectedFont === font }}
                    onPress={() => update({ font })}
                    style={[
                      styles.font,
                      selectedFont === font && styles.activeOption,
                    ]}
                  >
                    <Text style={styles.sample}>가나다 Aa</Text>
                    <Text style={styles.caption}>
                      {DESIGN_FONT_LABELS[font]}
                    </Text>
                  </Pressable>
                ))}
              </View>
            </ScrollView>
          </>
        ) : (
          <View style={styles.panel}>
            {tab === "입력" ? (
              <>
                <Text style={styles.label}>메모</Text>
                <TextInput
                  accessibilityLabel="뒷면 메모"
                  multiline
                  editable={!disabled}
                  onFocus={revealMemoInput}
                  maxLength={PERSONAL_TICKET_MEMO_MAX}
                  placeholder="기억하고 싶은 순간을 적어 주세요"
                  placeholderTextColor="#767A85"
                  value={memo}
                  onChangeText={onMemo}
                  style={styles.input}
                />
                <Text style={styles.caption}>
                  {memo.length} / {PERSONAL_TICKET_MEMO_MAX}
                </Text>
              </>
            ) : tool === "형식" ? (
              <>
                <View style={styles.formatRow}>
                  {formatButtons.map(({ symbol, key, label }) => (
                    <Pressable
                      key={key}
                      accessibilityRole="button"
                      accessibilityLabel={label}
                      accessibilityState={{ selected: !!appearance[key] }}
                      onPress={() => update({ [key]: !appearance[key] })}
                      style={[
                        styles.formatButton,
                        appearance[key] && styles.formatActive,
                      ]}
                    >
                      <Text style={[styles.formatGlyph, styles[key]]}>
                        {symbol}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : tool === "정렬" ? (
              <>
                {slider(
                  "글자 간격",
                  "letterSpacing",
                  MEMO_STYLE_LIMITS.letterSpacing,
                  0,
                )}
                {slider(
                  "줄 간격",
                  "lineSpacing",
                  MEMO_STYLE_LIMITS.lineSpacing,
                  22 / MEMO_STYLE_BASE_SIZE,
                )}
                <View style={styles.alignmentOptions}>
                  {(
                    [
                      ["왼쪽", "left"],
                      ["가운데", "center"],
                      ["오른쪽", "right"],
                    ] as const
                  ).map(([label, align]) => {
                    const active = (appearance.align ?? "left") === align;
                    const lineAlignment =
                      align === "left"
                        ? "flex-start"
                        : align === "right"
                          ? "flex-end"
                          : "center";
                    return (
                      <Pressable
                        key={align}
                        accessibilityRole="button"
                        accessibilityLabel={`${label} 정렬`}
                        accessibilityState={{ selected: active }}
                        onPress={() => update({ align })}
                        style={[
                          styles.alignmentButton,
                          active && styles.alignmentButtonActive,
                        ]}
                      >
                        <View style={styles.alignmentGlyph}>
                          {[20, 28, 16].map((width, index) => (
                            <View
                              key={index}
                              style={[
                                styles.alignmentLine,
                                { width, alignSelf: lineAlignment },
                                active && styles.alignmentLineActive,
                              ]}
                            />
                          ))}
                        </View>
                        <Text
                          style={[
                            styles.alignmentLabel,
                            active && styles.alignmentLabelActive,
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : (
              <>
                {palettes.map((colors, index) => (
                  <View key={index} style={styles.paletteGroup}>
                    <Text style={styles.caption}>
                      {index === 0
                        ? tool === "색상"
                          ? "추천 컬러"
                          : `${tool} 컬러`
                        : "기본 컬러"}
                    </Text>
                    <View style={styles.palette}>
                      {colors.map((color) => (
                        <Pressable
                          key={color}
                          accessibilityRole="button"
                          accessibilityLabel={color}
                          accessibilityState={{
                            selected: appearance[colorKey] === color,
                          }}
                          onPress={() => selectColor(color)}
                          style={[
                            styles.swatch,
                            { backgroundColor: color },
                            appearance[colorKey] === color &&
                              styles.selectedSwatch,
                          ]}
                        />
                      ))}
                    </View>
                  </View>
                ))}
                {tool === "색상" &&
                  slider("불투명도", "opacity", { min: 0, max: 1 }, 1)}
                {tool === "외곽선" &&
                  slider(
                    "두께",
                    "outlineWidth",
                    MEMO_STYLE_LIMITS.outlineWidth,
                    0,
                  )}
                {tool === "배경" &&
                  slider(
                    "불투명도",
                    "backgroundOpacity",
                    { min: 0, max: 1 },
                    1,
                  )}
                {tool === "그림자" &&
                  slider("불투명도", "shadowOpacity", { min: 0, max: 1 }, 1)}
                {tool === "그림자" &&
                  slider("각도", "shadowAngle", { min: 0, max: 360 }, 45)}
              </>
            )}
          </View>
        )}
      </View>
    </>
  );
  return (
    <KeyboardAvoidingView
      style={styles.fill}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <View style={styles.header}>{header}</View>
      <ScrollView
        ref={editorScroll}
        scrollEnabled={tab === "입력" && keyboardVisible}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollLayout}
      >
        {content}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { paddingTop: 12 },
  scrollLayout: { flexGrow: 1 },
  verticalMemoStage: {
    flexGrow: 0,
    justifyContent: "flex-start",
    paddingTop: 8,
    marginBottom: 16,
  },
  fontDock: { minHeight: 404 },
  fontSizeControl: { paddingHorizontal: editorInset, paddingTop: 8 },
  fontList: { height: 250, flexGrow: 0, flexShrink: 0 },
  previewPlaceholder: { color: "#767A85", fontSize: 14, lineHeight: 22 },
  stage: {
    flexGrow: 1,
    minHeight: 270,
    justifyContent: "center",
    alignItems: "center",
    paddingHorizontal: editorInset,
  },
  note: {
    width: "100%",
    height: 171,
    borderColor: line,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingTop: 13,
    gap: 20,
    overflow: "hidden",
  },
  noteHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: 20,
  },
  noteTitle: { color: blue, fontSize: 11, fontWeight: "500", lineHeight: 16 },
  caption: {
    color: "#767A85",
    fontSize: 11,
    fontWeight: "500",
    lineHeight: 16,
  },
  dock: {
    minHeight: 404,
    borderWidth: 1,
    borderColor: line,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  tabs: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: editorInset,
    paddingTop: 9,
    height: 64,
    borderBottomWidth: 1,
    borderBottomColor: line,
  },
  tab: {
    flex: 1,
    height: 40,
    paddingTop: 8,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  tools: {
    flexDirection: "row",
    gap: 4,
    marginHorizontal: editorInset,
    marginTop: 11,
  },
  tool: {
    flex: 1,
    height: 34,
    paddingTop: 8,
    alignItems: "center",
    justifyContent: "flex-start",
  },
  tabIndicator: {
    width: 24,
    height: 3,
    marginTop: 3,
    borderRadius: 1.5,
    backgroundColor: coralAccent,
  },
  panel: {
    paddingHorizontal: editorInset,
    paddingTop: 16,
    paddingBottom: 8,
    gap: 14,
  },
  label: { color: ink, fontSize: 13, fontWeight: "500" },
  selectedLabel: { color: coralAccent, fontWeight: "600" },
  input: {
    height: 116,
    borderWidth: 1,
    borderColor: line,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: ink,
    fontSize: 14,
    lineHeight: 22,
    textAlignVertical: "top",
  },
  options: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    gap: 8,
  },
  alignmentOptions: {
    flexDirection: "row",
    gap: 8,
  },
  alignmentButton: {
    flex: 1,
    height: 68,
    paddingVertical: 9,
    alignItems: "center",
    justifyContent: "space-between",
    borderColor: line,
    borderWidth: 1,
    borderRadius: 12,
  },
  alignmentButtonActive: {
    backgroundColor: "#FFF3F0",
    borderColor: coralAccent,
  },
  alignmentGlyph: {
    width: 30,
    height: 27,
    justifyContent: "space-between",
  },
  alignmentLine: {
    height: 2,
    borderRadius: 1,
    backgroundColor: "#767A85",
  },
  alignmentLineActive: { backgroundColor: coralAccent },
  alignmentLabel: { color: "#767A85", fontSize: 11 },
  alignmentLabelActive: { color: coralAccent, fontWeight: "600" },
  font: {
    flexBasis: "48%",
    flexGrow: 0,
    flexShrink: 0,
    minHeight: 92,
    paddingHorizontal: 14,
    justifyContent: "center",
    gap: 8,
    borderColor: line,
    borderWidth: 1,
    borderRadius: 12,
  },
  sample: { fontSize: 22, color: ink },
  option: {
    minWidth: 54,
    paddingHorizontal: 10,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderColor: line,
    borderWidth: 1,
    borderRadius: 10,
  },
  activeOption: { backgroundColor: "#F4F5F7" },
  formatRow: { flexDirection: "row", gap: 10 },
  formatButton: {
    flex: 1,
    minHeight: 64,
    alignItems: "center",
    justifyContent: "center",
    borderColor: line,
    borderWidth: 1,
    borderRadius: 12,
  },
  weightButton: { minHeight: 46 },
  formatActive: { backgroundColor: "#EEF3FF", borderColor: blue },
  formatGlyph: { fontSize: 24, color: ink },
  bold: { fontWeight: "700" },
  underline: { textDecorationLine: "underline" },
  italic: { fontStyle: "italic" },
  strike: { textDecorationLine: "line-through" },
  paletteGroup: { gap: 8 },
  palette: {
    flexDirection: "row",
    justifyContent: "space-between",
    maxWidth: 294,
  },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderColor: line,
    borderWidth: 1,
  },
  selectedSwatch: { borderColor: ink, borderWidth: 2 },
});
