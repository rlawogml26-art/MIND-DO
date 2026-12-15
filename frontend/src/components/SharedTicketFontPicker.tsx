import {
  DESIGN_FONT_LABELS,
  MEMO_FONT_IDS,
  type DesignFontId,
} from "@mind-do/shared";
import { useFonts } from "expo-font";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { BRAND_PRIMARY } from "../lib/brand-color";
import { FONT_FILES } from "../lib/ticket-fonts";

type MemoFontId = (typeof MEMO_FONT_IDS)[number];

// 글꼴 파일이 있는 글꼴만 미리보기용으로 등록한다 (없는 글꼴은 기기 기본 글꼴로 보인다)
const previewFonts = Object.fromEntries(
  Object.entries(FONT_FILES).flatMap(([family, file]) =>
    file === undefined ? [] : [[family, file]],
  ),
);

// 미리보기 글자에 쓸 글꼴 이름. 글꼴 파일이 없거나 아직 읽는 중이면 undefined(기기 기본 글꼴)
export function usePreviewFontFamily(font: DesignFontId | null | undefined) {
  const [loaded] = useFonts(previewFonts);
  return loaded && font && previewFonts[font] !== undefined ? font : undefined;
}

// 공동 티켓 글꼴 (12/15). 생성할 때만 고르고 이후에는 바꿀 수 없다. null은 디자인 기본 글꼴
export default function SharedTicketFontPicker({
  value,
  onChange,
}: {
  value: MemoFontId | null;
  onChange: (font: MemoFontId | null) => void;
}) {
  const [loaded] = useFonts(previewFonts);
  const familyOf = (font: DesignFontId) =>
    loaded && previewFonts[font] !== undefined ? font : undefined;
  const options: { font: MemoFontId | null; label: string }[] = [
    { font: null, label: "디자인 기본" },
    ...MEMO_FONT_IDS.map((font) => ({
      font,
      label: DESIGN_FONT_LABELS[font],
    })),
  ];
  return (
    <View style={styles.field}>
      <Text style={styles.label}>글꼴 · 선택</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {options.map(({ font, label }) => {
          const selected = value === font;
          return (
            <Pressable
              key={font ?? "default"}
              accessibilityRole="button"
              accessibilityLabel={`글꼴 ${label}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(font)}
              style={[styles.option, selected && styles.selected]}
            >
              <Text
                style={[
                  styles.sample,
                  font && familyOf(font)
                    ? { fontFamily: familyOf(font) }
                    : font === "serif" && styles.serif,
                ]}
              >
                가나다 12
              </Text>
              <Text style={styles.caption}>{label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      <Text style={styles.hint}>
        제목·날짜·그룹명에 적용되고, 만든 뒤에는 바꿀 수 없어요.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { width: "100%", gap: 8 },
  label: {
    color: "#252B45",
    fontSize: 12,
    lineHeight: 18,
    fontWeight: "600",
  },
  row: { gap: 8, paddingRight: 8 },
  option: {
    minWidth: 76,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: "#E1E4EA",
    alignItems: "center",
    gap: 2,
  },
  selected: { borderColor: BRAND_PRIMARY, backgroundColor: "#EEF3FF" },
  sample: { color: "#252B45", fontSize: 15, lineHeight: 22 },
  serif: { fontFamily: "serif" },
  caption: { color: "#7C8292", fontSize: 10, lineHeight: 14 },
  hint: { color: "#7C8292", fontSize: 10, lineHeight: 14 },
});
