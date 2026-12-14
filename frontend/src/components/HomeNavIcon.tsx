import { Canvas, Path } from "@shopify/react-native-skia";

export default function HomeNavIcon() {
  return (
    <Canvas style={{ width: 24, height: 24 }} pointerEvents="none">
      <Path
        path="M3 10.5 L12 3 L21 10.5 M5 9 V19 Q5 21 7 21 H17 Q19 21 19 19 V9 M10 21 V14 H14 V21"
        style="stroke"
        strokeWidth={1.8}
        strokeCap="round"
        strokeJoin="round"
        color="#767A85"
      />
    </Canvas>
  );
}
