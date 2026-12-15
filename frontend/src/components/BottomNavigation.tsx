import { Canvas, Path } from "@shopify/react-native-skia";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const tabs = [
  {
    key: "home",
    label: "홈",
    path: "M3 10.5 L12 3 L21 10.5 M5 9 V19 Q5 21 7 21 H17 Q19 21 19 19 V9 M10 21 V14 H14 V21",
  },
  {
    key: "group",
    label: "그룹",
    path: "M4 5 H20 Q22 5 22 7 V9.5 A2.5 2.5 0 0 0 22 14.5 V17 Q22 19 20 19 H4 Q2 19 2 17 V14.5 A2.5 2.5 0 0 0 2 9.5 V7 Q2 5 4 5 Z M9 8 V9 M9 11.5 V12.5 M9 15 V16",
  },
  {
    key: "store",
    label: "스토어",
    path: "M3 9 L5 4 H19 L21 9 A3 3 0 0 1 15 9 A3 3 0 0 1 9 9 A3 3 0 0 1 3 9 Z M5 12 V18 Q5 20 7 20 H17 Q19 20 19 18 V12 M10 20 V15 H14 V20",
  },
  {
    key: "my",
    label: "마이",
    path: "M16 7 A4 4 0 1 1 8 7 A4 4 0 1 1 16 7 Z M4 21 C4 12 20 12 20 21 Z",
  },
] as const;
type BottomTab = (typeof tabs)[number]["key"];

const barHeight = 68;
const bottomGap = 4;

export function BottomNavigationSpacer() {
  const { bottom } = useSafeAreaInsets();
  return <View style={{ height: barHeight + bottomGap + bottom }} />;
}

export default function BottomNavigation({
  activeTab,
  onSelect,
}: {
  activeTab: BottomTab;
  onSelect: (tab: BottomTab) => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      style={[styles.outer, { bottom: bottomGap + insets.bottom }]}
    >
      <View style={styles.bar}>
        {tabs.map(({ key, label, path }) => {
          const selected = key === activeTab;
          const color = selected ? "#0750ED" : "#686F7E";
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityLabel={label}
              accessibilityState={{ selected }}
              onPress={() => onSelect(key)}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <Canvas style={styles.icon} pointerEvents="none">
                <Path
                  path={path}
                  style="stroke"
                  strokeWidth={1.8}
                  strokeCap="round"
                  strokeJoin="round"
                  color={color}
                />
              </Canvas>
              <Text
                style={[
                  styles.label,
                  { color },
                  selected && styles.activeLabel,
                ]}
              >
                {label}
              </Text>
              {selected && <View style={styles.indicator} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  outer: { position: "absolute", left: 12, right: 12 },
  bar: {
    minHeight: barHeight,
    flexDirection: "row",
    borderRadius: 18,
    backgroundColor: "#FFFFFF",
    borderColor: "#E3E7EF",
    borderWidth: 1,
    overflow: "hidden",
  },
  item: {
    flex: 1,
    paddingTop: 9,
    paddingBottom: 13,
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: 18,
  },
  pressed: { backgroundColor: "#F2F6FF" },
  icon: { width: 24, height: 24 },
  label: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  activeLabel: { fontWeight: "700" },
  indicator: {
    position: "absolute",
    bottom: 4,
    width: 18,
    height: 3,
    borderRadius: 2,
    backgroundColor: "#FF7868",
  },
});
