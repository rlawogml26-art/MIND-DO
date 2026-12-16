import { useSyncExternalStore } from "react";
import { AppState, type AppStateStatus } from "react-native";

// Android는 앱이 백그라운드에 다녀오면 Skia 캔버스를 다시 그리지 않아 빈칸이 된다
// (그림은 남아 있어 한 번 터치하면 다시 보인다). 앱이 돌아올 때마다 값이 바뀌는
// 키를 캔버스 key로 써서 다시 만들게 한다. 그림 캐시는 그대로라 다시 불러오지 않는다.
let resumeCount = 0;
let lastState: AppStateStatus = AppState.currentState;
const listeners = new Set<() => void>();

AppState.addEventListener("change", (state) => {
  // 앱 시작 직후 unknown → active 같은 변화에는 다시 만들지 않는다
  if (state === "active" && lastState === "background") {
    resumeCount += 1;
    listeners.forEach((listener) => listener());
  }
  lastState = state;
});

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useCanvasResumeKey() {
  return useSyncExternalStore(subscribe, () => resumeCount);
}
