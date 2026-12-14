import type { DesignFontId } from "@mind-do/shared";
import { Skia, type SkTypefaceFontProvider } from "@shopify/react-native-skia";
import { useEffect, useState } from "react";
import { Image } from "react-native";

import chaiHwaljjak from "../../assets/fonts/ChaiHwaljjak-Regular.ttf";
import tteokbokki from "../../assets/fonts/HakgyoansimTteokbokki-Bold.ttf";
import incheonHimchan from "../../assets/fonts/IncheonEduHimchan.ttf";
import ownglyphDaisy from "../../assets/fonts/OwnglyphDaisy.ttf";
import ownglyphOkticon from "../../assets/fonts/OwnglyphOkticon-Regular.ttf";
import paperlogy from "../../assets/fonts/Paperlogy-Regular.ttf";

// 앱에 파일로 넣은 글꼴 (12/2 확정). 용량 때문에 글꼴마다 한 굵기만 넣는다 (6개 약 19MB).
// 티켓 렌더러(Skia)는 기기 글꼴과 따로 글꼴을 등록해야 해서, 앱이 켜져 있는 동안 한 번만 읽어 모든 티켓이 같이 쓴다
export const FONT_FILES: Partial<Record<DesignFontId, number>> = {
  paperlogy,
  chai_hwaljjak: chaiHwaljjak,
  incheon_himchan: incheonHimchan,
  tteokbokki,
  ownglyph_daisy: ownglyphDaisy,
  ownglyph_okticon: ownglyphOkticon,
};

// 파일이 없는 글꼴(예전 임시값 sans 등)은 기기 기본 글꼴로 그린다
export const bundledFontFamily = (font: DesignFontId) =>
  FONT_FILES[font] === undefined ? null : font;

let provider: SkTypefaceFontProvider | null = null;
let loading: Promise<SkTypefaceFontProvider | null> | null = null;

function loadTicketFonts() {
  loading ??= Promise.all(
    Object.entries(FONT_FILES).map(async ([family, file]) => {
      const data = await Skia.Data.fromURI(Image.resolveAssetSource(file).uri);
      return [family, Skia.Typeface.MakeFreeTypeFaceFromData(data)] as const;
    }),
  )
    .then((typefaces) => {
      const next = Skia.TypefaceFontProvider.Make();
      for (const [family, typeface] of typefaces)
        if (typeface) next.registerFont(typeface, family);
      provider = next;
      return next;
    })
    .catch(() => {
      // 읽지 못하면 다음에 다시 시도한다. 그동안 글자는 기기 기본 글꼴로 그린다
      loading = null;
      return null;
    });
  return loading;
}

// 글꼴을 다 읽기 전에는 null. 렌더러는 글꼴 파일이 필요한 글자만 기다린다
export function useTicketFonts() {
  const [loaded, setLoaded] = useState(provider);
  useEffect(() => {
    if (loaded) return;
    let active = true;
    void loadTicketFonts().then((next) => {
      if (active && next) setLoaded(next);
    });
    return () => {
      active = false;
    };
  }, [loaded]);
  return loaded;
}
