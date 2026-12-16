import { useEffect, useMemo, useRef, type ReactNode } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

type Props = {
  stickers: boolean;
  catalogHeight: number;
  availableHeight: number;
  minPreviewHeight: number;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export default function TicketToolPanel({
  stickers,
  catalogHeight,
  availableHeight,
  minPreviewHeight,
  children,
  style,
}: Props) {
  const height = useRef(new Animated.Value(1)).current;
  const currentOffset = useRef(0);
  const startOffset = useRef(0);
  const initialized = useRef(false);
  const minHeight = Math.min(availableHeight, 18 + 40 + catalogHeight + 20);
  const maxHeight = Math.max(
    minHeight,
    Math.min(
      availableHeight,
      Math.max(
        minHeight + 80,
        Math.min(availableHeight * 0.58, availableHeight - minPreviewHeight),
      ),
    ),
  );
  const photoHeight = Math.min(availableHeight * 0.42, maxHeight);
  const maxOffset = Math.max(0, maxHeight - minHeight);
  const initialOffset = maxOffset * 0.55;
  const reservedHeight = stickers ? maxHeight : photoHeight;

  useEffect(() => {
    if (availableHeight <= 0) return;
    if (!stickers) {
      initialized.current = false;
      currentOffset.current = 0;
      height.setValue(0);
      return;
    }
    if (!initialized.current) {
      initialized.current = true;
      currentOffset.current = initialOffset;
      height.setValue(initialOffset);
      return;
    }
    const next = clamp(currentOffset.current, 0, maxOffset);
    currentOffset.current = next;
    height.setValue(next);
  }, [availableHeight, height, maxHeight, maxOffset, initialOffset, stickers]);

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => stickers,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          stickers && Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          startOffset.current = currentOffset.current;
        },
        onPanResponderMove: (_event, gesture) => {
          const next = clamp(startOffset.current + gesture.dy, 0, maxOffset);
          currentOffset.current = next;
          height.setValue(next);
        },
        onPanResponderRelease: () => {
          const stops = [0, initialOffset, maxOffset];
          const target = stops.reduce((closest, candidate) =>
            Math.abs(candidate - currentOffset.current) <
            Math.abs(closest - currentOffset.current)
              ? candidate
              : closest,
          );
          currentOffset.current = target;
          Animated.spring(height, {
            toValue: target,
            useNativeDriver: true,
            damping: 24,
            stiffness: 220,
            mass: 0.8,
          }).start();
        },
        onPanResponderTerminate: () => {
          currentOffset.current = initialOffset;
          Animated.spring(height, {
            toValue: initialOffset,
            useNativeDriver: true,
            damping: 24,
            stiffness: 220,
            mass: 0.8,
          }).start();
        },
      }),
    [height, initialOffset, maxOffset, stickers],
  );

  return (
    <View style={{ height: reservedHeight, overflow: "hidden" }}>
      <Animated.View
        style={[
          styles.sheet,
          style,
          { height: reservedHeight, transform: [{ translateY: height }] },
        ]}
      >
        {stickers && (
          <View style={styles.grabArea} {...responder.panHandlers}>
            <View style={styles.grabber} />
          </View>
        )}
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  sheet: {
    flexShrink: 0,
    overflow: "hidden",
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    shadowColor: "#1C2333",
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 8,
  },
  grabArea: { height: 18, alignItems: "center", justifyContent: "center" },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#D5D7DE",
  },
});
