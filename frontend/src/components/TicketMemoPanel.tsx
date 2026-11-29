import { PERSONAL_TICKET_MEMO_MAX } from "@mind-do/shared";
import { Image } from "expo-image";
import { useState } from "react";
import {
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type GestureResponderEvent,
  type TextStyle,
} from "react-native";
import alignCenter from "../../assets/images/memo-align-center.svg";
import alignLeft from "../../assets/images/memo-align-left.svg";
import alignRight from "../../assets/images/memo-align-right.svg";
import sliderThumb from "../../assets/images/memo-slider-thumb.svg";

const ink = "#282B33";
const muted = "#767A85";
const line = "#E7E8EC";
const blue = "#0750ED";
const hint = "기억하고 싶은 순간을 적어 주세요";
const tabs = ["입력", "폰트", "편집"] as const;
const categories = [
  "색상",
  "형식",
  "외곽선",
  "그림자",
  "배경",
  "정렬",
] as const;
const recommendedColors = [
  "#0750ED",
  "#FF7868",
  "#7455BA",
  "#337A5A",
  "#8C6B4F",
  "#8C99AC",
];
const basicColors = [
  "#282B33",
  "#6D7280",
  "#A7ABB5",
  "#B74D40",
  "#253858",
  "#64546C",
];
const fontChoices = [
  { name: "고딕", value: "sans" },
  { name: "명조", value: "serif" },
] as const;
const alignments = [
  { label: "왼쪽 정렬", value: "left", icon: alignLeft },
  { label: "가운데 정렬", value: "center", icon: alignCenter },
  { label: "오른쪽 정렬", value: "right", icon: alignRight },
] as const;
const marks = [
  { key: "bold", label: "B", name: "굵게", style: { fontWeight: "700" } },
  {
    key: "underline",
    label: "U",
    name: "밑줄",
    style: { textDecorationLine: "underline" },
  },
  { key: "italic", label: "I", name: "기울임", style: { fontStyle: "italic" } },
  {
    key: "strike",
    label: "S",
    name: "취소선",
    style: { textDecorationLine: "line-through" },
  },
] as const;
const outlineOffsets = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
  [-1, -1],
  [1, 1],
  [-1, 1],
  [1, -1],
];

export type MemoAppearance = {
  font: (typeof fontChoices)[number]["value"];
  size: number;
  color: string;
  opacity: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  strike: boolean;
  outline: string | null;
  thickness: number;
  shadow: string | null;
  shadowOpacity: number;
  shadowAngle: number;
  background: string | null;
  backgroundOpacity: number;
  letterSpacing: number;
  lineSpacing: number;
  align: (typeof alignments)[number]["value"];
};

export const defaultMemoAppearance: MemoAppearance = {
  font: "sans",
  size: 14,
  color: ink,
  opacity: 100,
  bold: false,
  italic: false,
  underline: false,
  strike: false,
  outline: null,
  thickness: 1,
  shadow: null,
  shadowOpacity: 65,
  shadowAngle: 60,
  background: null,
  backgroundOpacity: 65,
  letterSpacing: 0,
  lineSpacing: 8,
  align: "left",
};

function alpha(color: string, percent: number) {
  return (
    color +
    Math.round((percent / 100) * 255)
      .toString(16)
      .padStart(2, "0")
  );
}

function Slider({
  label,
  min = 0,
  max,
  value,
  onChange,
}: {
  label: string;
  min?: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const position = (width * (value - min)) / (max - min);
  const change = (next: number) =>
    onChange(Math.max(min, Math.min(max, Math.round(next))));
  const drag = ({ nativeEvent }: GestureResponderEvent) => {
    if (width > 0) change(min + (nativeEvent.locationX / width) * (max - min));
  };
  return (
    <View style={styles.sliderRow}>
      <Text style={[styles.caption, styles.sliderLabel]}>{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min, max, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          change(value + (nativeEvent.actionName === "increment" ? 1 : -1))
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={drag}
        onResponderMove={drag}
        style={styles.sliderTouch}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: position }]} />
          <Image
            source={sliderThumb}
            style={[styles.thumb, { left: position - 11 }]}
          />
        </View>
      </View>
    </View>
  );
}

function Palette({
  title,
  colors,
  value,
  onSelect,
}: {
  title: string;
  colors: string[];
  value: string | null;
  onSelect: (color: string) => void;
}) {
  return (
    <>
      <Text style={styles.caption}>{title}</Text>
      <View style={styles.swatches}>
        {colors.map((color) => (
          <Pressable
            key={color}
            accessibilityRole="button"
            accessibilityLabel={`${title} ${color}`}
            accessibilityState={{ selected: value === color }}
            style={[
              styles.swatch,
              { backgroundColor: color },
              value === color && styles.swatchSelected,
            ]}
            onPress={() => onSelect(color)}
          />
        ))}
      </View>
    </>
  );
}

export default function TicketMemoPanel({
  date,
  memo,
  appearance,
  editable,
  onChange,
  onAppearance,
}: {
  date: string;
  memo: string;
  appearance: MemoAppearance;
  editable: boolean;
  onChange: (memo: string) => void;
  onAppearance: (appearance: MemoAppearance) => void;
}) {
  const [tab, setTab] = useState<(typeof tabs)[number]>("입력");
  const [category, setCategory] = useState<(typeof categories)[number]>("색상");
  const update = <K extends keyof MemoAppearance>(
    key: K,
    value: MemoAppearance[K],
  ) => onAppearance({ ...appearance, [key]: value });
  const angle = (appearance.shadowAngle * Math.PI) / 180;
  const typography: TextStyle = {
    fontFamily: appearance.font === "serif" ? "serif" : undefined,
    fontSize: appearance.size,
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
    letterSpacing: appearance.letterSpacing,
    lineHeight: appearance.size + appearance.lineSpacing,
    textAlign: appearance.align,
  };
  const shadow: TextStyle | undefined = appearance.shadow
    ? {
        textShadowColor: alpha(appearance.shadow, appearance.shadowOpacity),
        textShadowOffset: {
          width: 2 * Math.cos(angle),
          height: 2 * Math.sin(angle),
        },
        textShadowRadius: 4,
      }
    : undefined;

  function editPanel() {
    if (category === "형식") {
      return (
        <>
          <View style={styles.markRow}>
            {marks.map(({ key, name, label, style }) => (
              <Pressable
                key={key}
                accessibilityRole="button"
                accessibilityLabel={name}
                accessibilityState={{ selected: appearance[key] }}
                onPress={() => update(key, !appearance[key])}
                style={[styles.mark, appearance[key] && styles.selected]}
              >
                <Text style={[styles.markLabel, style]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <View style={styles.options}>
            {[false, true].map((bold) => (
              <Pressable
                key={String(bold)}
                accessibilityRole="button"
                accessibilityState={{ selected: appearance.bold === bold }}
                style={[
                  styles.option,
                  appearance.bold === bold && styles.selected,
                ]}
                onPress={() => update("bold", bold)}
              >
                <Text style={styles.label}>{bold ? "굵게" : "보통"}</Text>
              </Pressable>
            ))}
          </View>
        </>
      );
    }
    if (category === "정렬") {
      return (
        <>
          <Slider
            label="글자 간격"
            max={6}
            value={appearance.letterSpacing}
            onChange={(value) => update("letterSpacing", value)}
          />
          <Slider
            label="줄 간격"
            max={16}
            value={appearance.lineSpacing}
            onChange={(value) => update("lineSpacing", value)}
          />
          <View style={styles.alignments}>
            {alignments.map(({ label, value, icon }) => (
              <Pressable
                key={value}
                accessibilityRole="button"
                accessibilityLabel={label}
                accessibilityState={{ selected: appearance.align === value }}
                onPress={() => update("align", value)}
                style={[
                  styles.alignment,
                  appearance.align === value && styles.selected,
                ]}
              >
                <Image
                  source={icon}
                  style={styles.alignmentIcon}
                  tintColor={appearance.align === value ? blue : ink}
                />
              </Pressable>
            ))}
          </View>
        </>
      );
    }
    const colorFields = {
      색상: "color",
      외곽선: "outline",
      그림자: "shadow",
      배경: "background",
    } as const;
    const field = colorFields[category];
    const opacityField =
      field === "color"
        ? "opacity"
        : field === "shadow"
          ? "shadowOpacity"
          : "backgroundOpacity";
    function selectColor(color: string) {
      if (field === "color") update(field, color);
      else update(field, appearance[field] === color ? null : color);
    }
    return (
      <>
        <Palette
          title={category === "색상" ? "추천 컬러" : `${category} 컬러`}
          colors={recommendedColors}
          value={appearance[field]}
          onSelect={selectColor}
        />
        <Palette
          title="기본 컬러"
          colors={basicColors}
          value={appearance[field]}
          onSelect={selectColor}
        />
        {field === "outline" ? (
          <Slider
            label="두께"
            max={3}
            value={appearance.thickness}
            onChange={(value) => update("thickness", value)}
          />
        ) : (
          <Slider
            label="불투명도"
            max={100}
            value={appearance[opacityField]}
            onChange={(value) => update(opacityField, value)}
          />
        )}
        {field === "shadow" && (
          <Slider
            label="각도"
            max={360}
            value={appearance.shadowAngle}
            onChange={(value) => update("shadowAngle", value)}
          />
        )}
      </>
    );
  }

  return (
    <View style={styles.body}>
      <View style={styles.previewStage}>
        <View style={styles.preview}>
          <View style={styles.previewHeader}>
            <Text style={[styles.caption, styles.brand]}>MEMORY NOTE</Text>
            <Text style={styles.caption}>{date.replaceAll("-", ".")}</Text>
          </View>
          <View style={styles.previewMemo}>
            {!!memo && appearance.background && (
              <View
                style={[
                  StyleSheet.absoluteFill,
                  {
                    backgroundColor: alpha(
                      appearance.background,
                      appearance.backgroundOpacity,
                    ),
                  },
                ]}
              />
            )}
            {!!memo &&
              !!appearance.outline &&
              appearance.thickness > 0 &&
              outlineOffsets.map(([x, y]) => (
                <Text
                  key={`${x},${y}`}
                  accessible={false}
                  importantForAccessibility="no"
                  style={[
                    typography,
                    StyleSheet.absoluteFill,
                    {
                      color: appearance.outline ?? undefined,
                      transform: [
                        { translateX: x * appearance.thickness },
                        { translateY: y * appearance.thickness },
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
                  color: memo
                    ? alpha(appearance.color, appearance.opacity)
                    : muted,
                },
                memo ? shadow : undefined,
              ]}
            >
              {memo || hint}
            </Text>
          </View>
        </View>
      </View>
      <View style={styles.dock}>
        <View style={styles.tabs}>
          {tabs.map((name) => (
            <Pressable
              key={name}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === name }}
              onPress={() => {
                if (name !== "입력") Keyboard.dismiss();
                setTab(name);
              }}
              style={styles.tab}
            >
              <Text style={styles.heading}>{name}</Text>
              {name === tab && <View style={styles.indicator} />}
            </Pressable>
          ))}
        </View>
        {tab === "입력" && (
          <View style={styles.panel}>
            <Text style={styles.heading}>메모</Text>
            <TextInput
              accessibilityLabel="뒷면 메모 입력"
              placeholder={hint}
              placeholderTextColor={muted}
              multiline
              editable={editable}
              maxLength={PERSONAL_TICKET_MEMO_MAX}
              value={memo}
              onChangeText={onChange}
              style={[styles.input, typography]}
            />
            <Text style={styles.caption}>
              {memo.length} / {PERSONAL_TICKET_MEMO_MAX}
            </Text>
          </View>
        )}
        {tab === "폰트" && (
          <View style={styles.panel}>
            <View style={styles.fonts}>
              {fontChoices.map(({ name, value }) => (
                <Pressable
                  key={value}
                  accessibilityRole="button"
                  accessibilityLabel={name}
                  accessibilityState={{ selected: appearance.font === value }}
                  onPress={() => update("font", value)}
                  style={[
                    styles.fontCard,
                    appearance.font === value && styles.selected,
                  ]}
                >
                  <Text
                    style={[
                      styles.fontSample,
                      value === "serif" && styles.serif,
                    ]}
                  >
                    가나다 Aa
                  </Text>
                  <Text style={styles.caption}>{name}</Text>
                </Pressable>
              ))}
            </View>
            <Slider
              label="글자 크기"
              min={12}
              max={16}
              value={appearance.size}
              onChange={(size) => update("size", size)}
            />
            <View style={styles.options}>
              {[12, 14, 16].map((size) => (
                <Pressable
                  key={size}
                  accessibilityRole="button"
                  accessibilityState={{ selected: appearance.size === size }}
                  onPress={() => update("size", size)}
                  style={[
                    styles.option,
                    appearance.size === size && styles.selected,
                  ]}
                >
                  <Text style={styles.label}>{size}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        )}
        {tab === "편집" && (
          <>
            <View style={styles.categories}>
              {categories.map((name) => (
                <Pressable
                  key={name}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: category === name }}
                  onPress={() => setCategory(name)}
                  style={[styles.tab, styles.category]}
                >
                  <Text style={styles.heading}>{name}</Text>
                  {name === category && <View style={styles.indicator} />}
                </Pressable>
              ))}
            </View>
            <View style={[styles.panel, styles.editPanel]}>{editPanel()}</View>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  body: { flexGrow: 1 },
  previewStage: {
    flexGrow: 1,
    minHeight: 228,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  preview: {
    width: "100%",
    maxWidth: 342,
    aspectRatio: 2,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: line,
    overflow: "hidden",
    paddingTop: 13,
    paddingHorizontal: 17,
  },
  previewHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: 20,
  },
  previewMemo: { marginTop: 20, marginHorizontal: 2 },
  brand: { color: blue },
  dock: {
    minHeight: 424,
    borderWidth: 1,
    borderColor: line,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
  },
  tabs: {
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 23,
    paddingTop: 9,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: line,
  },
  tab: {
    width: 68,
    height: 40,
    paddingTop: 8,
    alignItems: "center",
    justifyContent: "space-between",
  },
  indicator: { width: 24, height: 3, borderRadius: 1.5, backgroundColor: blue },
  heading: { color: ink, fontSize: 13, fontWeight: "500" },
  label: { color: ink, fontSize: 12, fontWeight: "500" },
  caption: { color: muted, fontSize: 11, lineHeight: 16, fontWeight: "500" },
  panel: { paddingHorizontal: 23, paddingTop: 23, gap: 14 },
  editPanel: { paddingTop: 15 },
  input: {
    height: 116,
    borderWidth: 1,
    borderColor: line,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    color: ink,
    textAlignVertical: "top",
  },
  fonts: { flexDirection: "row", gap: 16 },
  fontCard: {
    flex: 1,
    height: 92,
    paddingHorizontal: 14,
    paddingTop: 12,
    gap: 7,
    borderWidth: 1,
    borderColor: line,
    borderRadius: 14,
  },
  fontSample: { fontSize: 22, color: ink },
  serif: { fontFamily: "serif" },
  selected: { backgroundColor: "#F4F5F7" },
  options: { flexDirection: "row", gap: 8 },
  option: {
    width: 80,
    height: 36,
    borderWidth: 1,
    borderColor: line,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  categories: {
    flexDirection: "row",
    gap: 8,
    paddingHorizontal: 23,
    marginTop: 10,
  },
  category: { flex: 1, height: 34 },
  swatches: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingRight: 42,
  },
  swatch: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: line,
  },
  swatchSelected: { borderWidth: 2, borderColor: ink },
  sliderRow: { height: 42, flexDirection: "row" },
  sliderLabel: { width: 88 },
  sliderTouch: {
    flex: 1,
    marginRight: 30,
    justifyContent: "center",
  },
  track: { height: 3, borderRadius: 1.5, backgroundColor: line },
  fill: { height: 3, borderRadius: 1.5, backgroundColor: blue },
  thumb: { position: "absolute", top: -9.5, width: 22, height: 22 },
  markRow: { flexDirection: "row", gap: 16 },
  mark: {
    flex: 1,
    height: 60,
    borderWidth: 1,
    borderColor: line,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  markLabel: { fontSize: 26, color: ink },
  alignments: { flexDirection: "row", justifyContent: "space-around" },
  alignment: {
    width: 58,
    height: 44,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  alignmentIcon: { width: 24, height: 24 },
});
