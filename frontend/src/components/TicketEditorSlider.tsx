import { Image } from "expo-image";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import sliderThumb from "../../assets/images/ticket-memo-thumb.svg";

export default function TicketEditorSlider({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
}) {
  const [width, setWidth] = useState(0);
  const fraction = (value - min) / (max - min);
  const update = (next: number) =>
    onChange(min + Math.min(1, Math.max(0, next)) * (max - min));
  return (
    <View style={styles.slider}>
      <Text style={styles.sliderLabel}>{label}</Text>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: 0,
          max: 100,
          now: Math.round(fraction * 100),
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          update(
            fraction + (nativeEvent.actionName === "increment" ? 0.05 : -0.05),
          )
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) =>
          update(nativeEvent.locationX / Math.max(1, width))
        }
        onResponderMove={({ nativeEvent }) =>
          update(nativeEvent.locationX / Math.max(1, width))
        }
        style={styles.sliderTouch}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.activeTrack, { width: width * fraction }]} />
          <Image
            source={sliderThumb}
            style={[styles.thumb, { left: width * fraction - 11 }]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slider: { flexDirection: "row", minHeight: 42, gap: 12, paddingRight: 30 },
  sliderLabel: { width: 76, color: "#767A85", fontSize: 12, fontWeight: "500" },
  sliderTouch: { flex: 1, height: 42, justifyContent: "center" },
  track: { height: 3, borderRadius: 1.5, backgroundColor: "#E7E8EC" },
  activeTrack: { height: 3, borderRadius: 1.5, backgroundColor: "#0750ED" },
  thumb: { position: "absolute", top: -9.5, width: 22, height: 22 },
});
