import { Image } from "expo-image";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import sliderThumb from "../../assets/images/ticket-memo-thumb.svg";

const thumbRadius = 11;

function clampTrackX(trackX: number, width: number) {
  return Math.min(width, Math.max(0, trackX));
}

export default function TicketEditorSlider({
  label,
  value: committedValue,
  frameSync = false,
  min,
  max,
  onChange,
  degreeStep,
}: {
  label: string;
  value: number;
  frameSync?: boolean;
  min: number;
  max: number;
  onChange: (value: number) => void;
  degreeStep?: number;
}) {
  const [width, setWidth] = useState(0);
  const drag = useRef<{ pageX: number; trackX: number } | null>(null);
  const [live, setLive] = useState<number>();
  const value = live ?? committedValue;
  const frame = useRef<number | null>(null);
  const pending = useRef<number | undefined>(undefined);
  useEffect(
    () => () => {
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    },
    [],
  );
  const flush = () => {
    frame.current = null;
    if (pending.current !== undefined) onChange(pending.current);
    pending.current = undefined;
  };
  const finish = () => {
    drag.current = null;
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      flush();
    }
    setLive(undefined);
  };
  const fraction = (value - min) / (max - min);
  const update = (next: number) => {
    const result = min + Math.min(1, Math.max(0, next)) * (max - min);
    if (!frameSync || !drag.current) return onChange(result);
    setLive(degreeStep ? Math.round(result) : result);
    pending.current = result;
    frame.current ??= requestAnimationFrame(flush);
  };
  return (
    <View style={styles.slider}>
      <View style={styles.sliderLabel}>
        <Text style={styles.labelText}>{label}</Text>
        {degreeStep !== undefined && <Text style={styles.value}>{value}°</Text>}
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{
          min: degreeStep === undefined ? 0 : min,
          max: degreeStep === undefined ? 100 : max,
          now: degreeStep === undefined ? Math.round(fraction * 100) : value,
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          update(
            fraction +
              (nativeEvent.actionName === "increment" ? 1 : -1) *
                (degreeStep === undefined ? 0.05 : degreeStep / (max - min)),
          )
        }
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => {
          if (width <= 0) return;
          const { pageX, locationX } = nativeEvent;
          const thumbX = fraction * width;
          const startAtCurrentValue =
            degreeStep !== undefined ||
            Math.abs(locationX - thumbX) <= thumbRadius;
          const trackX = startAtCurrentValue
            ? thumbX
            : clampTrackX(locationX, width);
          drag.current = {
            pageX,
            trackX,
          };
          if (!startAtCurrentValue) update(trackX / width);
        }}
        onResponderMove={({ nativeEvent }) => {
          const previous = drag.current;
          if (!previous || width <= 0) return;
          const { pageX } = nativeEvent;
          const trackX = clampTrackX(
            previous.trackX + (pageX - previous.pageX),
            width,
          );
          drag.current = { pageX, trackX };
          update(trackX / width);
        }}
        onResponderRelease={finish}
        onResponderTerminate={finish}
        style={styles.sliderTouch}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.activeTrack, { width: width * fraction }]} />
          <Image
            source={sliderThumb}
            style={[styles.thumb, { left: width * fraction - thumbRadius }]}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  slider: { flexDirection: "row", minHeight: 42, gap: 12, paddingRight: 30 },
  sliderLabel: { width: 76, alignSelf: "center" },
  labelText: { color: "#767A85", fontSize: 12, fontWeight: "500" },
  value: { color: "#282B33", fontSize: 12, fontVariant: ["tabular-nums"] },
  sliderTouch: { flex: 1, height: 42, justifyContent: "center" },
  track: { height: 3, borderRadius: 1.5, backgroundColor: "#E7E8EC" },
  activeTrack: { height: 3, borderRadius: 1.5, backgroundColor: "#0750ED" },
  thumb: { position: "absolute", top: -9.5, width: 22, height: 22 },
});
