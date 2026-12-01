import { useEffect, useState } from "react";
import { displayPhotoUri } from "../lib/display-photos";

export function useArchivePhotoPreviews(
  uris: readonly string[],
  enabled: boolean,
) {
  const key = enabled ? [...new Set(uris)].join("\n") : "";
  const [ready, setReady] = useState<{
    key: string;
    previews: Map<string, string | null>;
    done: boolean;
  }>();

  useEffect(() => {
    if (!key) {
      setReady(undefined);
      return;
    }

    let active = true;
    async function prepare() {
      const sources = key.split("\n");
      const previews = new Map<string, string | null>();
      for (const uri of sources) {
        if (!active) return;
        const displayUri = await displayPhotoUri(uri);
        if (!active) return;
        // 축소에 실패하면 공통 함수는 원본 주소를 돌려준다.
        // 보관함에서는 큰 원본을 다시 디코딩하지 않고 재시도를 안내한다.
        previews.set(uri, displayUri === uri ? null : displayUri);
        setReady({
          key,
          previews: new Map(previews),
          done: previews.size === sources.length,
        });
      }
    }
    void prepare();
    return () => {
      active = false;
    };
  }, [key]);

  const result = ready?.key === key ? ready : undefined;
  return {
    previews: result?.previews,
    loading: !!key && !result?.done,
    failed:
      !!result?.done &&
      [...result.previews.values()].some((uri) => uri === null),
  };
}
