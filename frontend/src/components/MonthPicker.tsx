import { BRAND_PRIMARY } from "../lib/brand-color";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";

type MonthPickerProps = {
  selectedMonth: string | null;
  initialYear: number;
  onApply: (month: string) => void;
  onClose: () => void;
};

export default function MonthPicker({
  selectedMonth,
  initialYear,
  onApply,
  onClose,
}: MonthPickerProps) {
  const [monthPickerYear, setMonthPickerYear] = useState(initialYear);
  const [pendingMonthFilter, setPendingMonthFilter] = useState(selectedMonth);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <SafeAreaView style={styles.monthSelectBackdrop}>
        <Pressable
          accessibilityLabel="월별 보기 닫기"
          onPress={onClose}
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.monthSelectDialog}>
          <View style={styles.monthSelectHeader}>
            <Text style={styles.monthSelectTitle}>월별 보기</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="닫기"
              onPress={onClose}
              style={styles.monthSelectClose}
            >
              <Text style={styles.monthSelectCloseText}>×</Text>
            </Pressable>
          </View>
          <View style={styles.monthSelectYearRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="이전 연도"
              onPress={() => setMonthPickerYear((year) => year - 1)}
              style={styles.monthSelectYearArrow}
            >
              <Text style={styles.monthSelectYearArrowText}>‹</Text>
            </Pressable>
            <Text style={styles.monthSelectYear}>{monthPickerYear}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="다음 연도"
              onPress={() => setMonthPickerYear((year) => year + 1)}
              style={styles.monthSelectYearArrow}
            >
              <Text style={styles.monthSelectYearArrowText}>›</Text>
            </Pressable>
          </View>
          {pendingMonthFilter && (
            <Text style={styles.monthSelectCurrentPeriod}>
              {`${pendingMonthFilter.slice(0, 4)}년 ${Number(pendingMonthFilter.slice(5, 7))}월`}
            </Text>
          )}
          <View style={styles.monthSelectGrid}>
            {Array.from({ length: 12 }, (_, index) => index + 1).map(
              (month) => {
                const monthKey = `${monthPickerYear}-${String(month).padStart(2, "0")}`;
                const selected = pendingMonthFilter === monthKey;
                return (
                  <Pressable
                    key={monthKey}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => setPendingMonthFilter(monthKey)}
                    style={[
                      styles.monthSelectMonthButton,
                      selected && styles.monthSelectMonthButtonActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.monthSelectMonthText,
                        selected && styles.monthSelectMonthTextActive,
                      ]}
                    >
                      {month}월
                    </Text>
                  </Pressable>
                );
              },
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={pendingMonthFilter === null}
            onPress={() => {
              if (pendingMonthFilter === null) return;
              onApply(pendingMonthFilter);
              onClose();
            }}
            style={[
              styles.monthSelectApplyButton,
              pendingMonthFilter === null && styles.monthSelectApplyDisabled,
            ]}
          >
            <Text style={styles.monthSelectApplyText}>적용</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  monthSelectBackdrop: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
    backgroundColor: "rgba(22,25,33,0.30)",
  },
  monthSelectDialog: {
    width: "100%",
    maxWidth: 350,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 16,
    elevation: 12,
    shadowColor: "#282B33",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
  },
  monthSelectHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  monthSelectTitle: { color: "#282B33", fontSize: 14, fontWeight: "700" },
  monthSelectClose: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  monthSelectCloseText: { color: "#7C8292", fontSize: 22, lineHeight: 24 },
  monthSelectYearRow: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  monthSelectYearArrow: {
    width: 30,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
  },
  monthSelectYearArrowText: { color: "#252B45", fontSize: 24, lineHeight: 28 },
  monthSelectYear: { color: "#252B45", fontSize: 15, fontWeight: "600" },
  monthSelectCurrentPeriod: {
    color: BRAND_PRIMARY,
    fontSize: 9,
    lineHeight: 14,
    marginBottom: 6,
  },
  monthSelectGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 8,
    marginBottom: 10,
  },
  monthSelectMonthButton: {
    width: "31.5%",
    height: 36,
    borderRadius: 10,
    backgroundColor: "#F2F3F6",
    alignItems: "center",
    justifyContent: "center",
  },
  monthSelectMonthButtonActive: { backgroundColor: BRAND_PRIMARY },
  monthSelectMonthText: { color: "#282B33", fontSize: 10, fontWeight: "500" },
  monthSelectMonthTextActive: { color: "#FFFFFF", fontWeight: "600" },
  monthSelectApplyButton: {
    width: 98,
    height: 38,
    borderRadius: 21,
    backgroundColor: BRAND_PRIMARY,
    alignSelf: "flex-end",
    alignItems: "center",
    justifyContent: "center",
  },
  monthSelectApplyText: { color: "#FFFFFF", fontSize: 11, fontWeight: "600" },
  monthSelectApplyDisabled: { opacity: 0.45 },
});
