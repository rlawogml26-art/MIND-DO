import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function TicketHeader({
  title,
  backLabel,
  onBack,
  disabled,
  cancel,
  actions,
}: {
  title: ReactNode;
  backLabel: string;
  onBack: () => void;
  disabled?: boolean;
  cancel?: boolean;
  actions?: ReactNode;
}) {
  return (
    <View style={styles.ticketListHeader}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={backLabel}
        onPress={onBack}
        disabled={disabled}
        hitSlop={6}
        style={styles.ticketListBackButton}
      >
        {cancel ? (
          <Text style={styles.cancel}>취소</Text>
        ) : (
          <Text style={styles.ticketListBackText}>‹</Text>
        )}
      </Pressable>

      {typeof title === "string" ? (
        <Text
          accessibilityRole="header"
          numberOfLines={1}
          adjustsFontSizeToFit
          style={[styles.ticketListTitle, !!actions && styles.shortTitle]}
        >
          {title}
        </Text>
      ) : (
        title
      )}
      {actions && <View style={styles.actions}>{actions}</View>}
    </View>
  );
}
const styles = StyleSheet.create({
  shortTitle: { left: 108, right: 108 },
  actions: {
    position: "absolute",
    right: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  cancel: { fontSize: 14, color: "#282B33" },
  ticketListHeader: {
    alignItems: "center",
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
    color: "#282B33",
  },
  ticketListTitle: {
    position: "absolute",
    left: 0,
    right: 0,
    fontSize: 16,
    fontWeight: "500",
    color: "#282B33",
    textAlign: "center",
  },
});
