import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { useSharedValue, type SharedValue } from "react-native-reanimated";

export type TicketZoomRef = {
  center: (_sticker: unknown) => { x: number; y: number };
  scale: { current: number };
};

type Props = {
  enabled: boolean;
  blockPan?: boolean;
  aspectRatio: number;
  tabs: (resetZoom: () => void, zoomed: boolean) => ReactNode;
  handles?: (
    width: number,
    height: number,
    zoomScale: SharedValue<number>,
  ) => ReactNode;
  children: (previewWidth: number) => ReactNode;
};

function distance(touches: readonly { pageX: number; pageY: number }[]) {
  if (touches.length < 2) return 0;
  const [first, second] = touches;
  return Math.hypot(second.pageX - first.pageX, second.pageY - first.pageY);
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const TicketZoom = forwardRef<TicketZoomRef, Props>(function TicketZoom(
  { enabled, blockPan = false, aspectRatio, tabs, handles, children },
  ref,
) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const previewWidth = Math.max(
    1,
    Math.min(392, windowWidth - 32, windowHeight * 0.44 * aspectRatio),
  );
  const previewHeight = previewWidth / aspectRatio;
  const scale = useRef(new Animated.Value(1)).current;
  const pan = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const currentScale = useRef(1);
  const zoomScale = useSharedValue(1);
  const currentPan = useRef({ x: 0, y: 0 });
  const startDistance = useRef(0);
  const startScale = useRef(1);
  const startPan = useRef({ x: 0, y: 0 });
  const gestureMode = useRef<"pinch" | "pan" | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [zoomed, setZoomed] = useState(false);

  const maxPan = (nextScale: number) => ({
    x: Math.max(0, (previewWidth * nextScale - viewport.width + 32) / 2),
    y: Math.max(0, (previewHeight * nextScale - viewport.height + 32) / 2),
  });

  const setPan = useCallback(
    (x: number, y: number, nextScale: number) => {
      const bounds = maxPan(nextScale);
      const next = {
        x: clamp(x, -bounds.x, bounds.x),
        y: clamp(y, -bounds.y, bounds.y),
      };
      currentPan.current = next;
      pan.setValue(next);
    },
    [pan, previewHeight, previewWidth, viewport.height, viewport.width],
  );

  useImperativeHandle(
    ref,
    () => ({ center: () => ({ x: 0.5, y: 0.5 }), scale: currentScale }),
    [],
  );

  useEffect(() => {
    if (!enabled) resetZoom();
    // resetZoom is intentionally not a dependency: enabled changes only on tab switches.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled]);

  useEffect(() => {
    setPan(currentPan.current.x, currentPan.current.y, currentScale.current);
  }, [setPan]);

  const resetZoom = () => {
    currentScale.current = 1;
    zoomScale.value = 1;
    currentPan.current = { x: 0, y: 0 };
    setZoomed(false);
    Animated.parallel([
      Animated.spring(scale, {
        toValue: 1,
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
      }),
      Animated.spring(pan, {
        toValue: { x: 0, y: 0 },
        useNativeDriver: true,
        damping: 22,
        stiffness: 220,
      }),
    ]).start();
  };

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponderCapture: (event) =>
          enabled && event.nativeEvent.touches.length > 1,
        onMoveShouldSetPanResponderCapture: (_event, gesture) =>
          enabled && gesture.numberActiveTouches > 1,
        onMoveShouldSetPanResponder: (_event, gesture) =>
          enabled &&
          !blockPan &&
          currentScale.current > 1.01 &&
          gesture.numberActiveTouches === 1 &&
          (Math.abs(gesture.dx) > 4 || Math.abs(gesture.dy) > 4),
        onPanResponderGrant: (event) => {
          if (event.nativeEvent.touches.length > 1) {
            gestureMode.current = "pinch";
            startDistance.current = distance(event.nativeEvent.touches);
            startScale.current = currentScale.current;
          } else {
            gestureMode.current = "pan";
          }
          startPan.current = currentPan.current;
        },
        onPanResponderMove: (event, gesture) => {
          if (
            gestureMode.current === "pinch" &&
            event.nativeEvent.touches.length > 1
          ) {
            const nextDistance = distance(event.nativeEvent.touches);
            if (!startDistance.current || !nextDistance) return;
            const nextScale = clamp(
              startScale.current * (nextDistance / startDistance.current),
              1,
              2.8,
            );
            scale.setValue(nextScale);
            currentScale.current = nextScale;
            zoomScale.value = nextScale;
            const ratio = nextScale / startScale.current;
            setPan(
              startPan.current.x * ratio,
              startPan.current.y * ratio,
              nextScale,
            );
          } else if (gestureMode.current === "pan") {
            setPan(
              startPan.current.x + gesture.dx,
              startPan.current.y + gesture.dy,
              currentScale.current,
            );
          }
        },
        onPanResponderRelease: () => {
          startDistance.current = 0;
          gestureMode.current = null;
          setZoomed(currentScale.current > 1.01);
        },
        onPanResponderTerminate: () => {
          startDistance.current = 0;
          gestureMode.current = null;
          setZoomed(currentScale.current > 1.01);
        },
        onPanResponderTerminationRequest: () => false,
      }),
      [blockPan, enabled, pan, scale, setPan, zoomScale],
  );

  return (
    <View style={styles.container}>
      <View style={styles.tabs}>{tabs(resetZoom, enabled && zoomed)}</View>
      <View
        style={styles.previewArea}
        onLayout={({ nativeEvent }) =>
          setViewport({
            width: nativeEvent.layout.width,
            height: nativeEvent.layout.height,
          })
        }
        {...responder.panHandlers}
      >
        <Animated.View
          style={[
            styles.ticket,
            {
              width: previewWidth,
              height: previewHeight,
              transform: [
                { translateX: pan.x },
                { translateY: pan.y },
                { scale },
              ],
            },
          ]}
        >
          {children(previewWidth)}
          {handles?.(previewWidth, previewHeight, zoomScale)}
        </Animated.View>
      </View>
    </View>
  );
});

export default TicketZoom;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    minHeight: 0,
    overflow: "visible",
    zIndex: 1,
  },
  tabs: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
  },
  previewArea: {
    flex: 1,
    minHeight: 0,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  ticket: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
});
