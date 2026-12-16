import {
  DESIGN_LAYOUTS,
  PHOTO_UPLOAD_MAX_COUNT,
  buildBackDrawList,
  buildDrawList,
  findDesign,
  withStickerOps,
  type DrawList,
  type DrawOp,
  type DrawText,
  type DesignPhotoSlot,
  type StickerPlacement,
  type MemoStyle,
  type TicketTextValues,
} from "@mind-do/shared";
import {
  Canvas,
  drawAsImage,
  FontSlant,
  FontWeight,
  Group,
  Image,
  Paragraph,
  PaintStyle,
  PathOp,
  Skia,
  TextAlign,
  TextDecoration,
  useCanvasRef,
  type SkImage,
  type SkPath,
  type SkTypefaceFontProvider,
} from "@shopify/react-native-skia";
import {
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useState,
  type ReactElement,
  type Ref,
} from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { DESIGN_ASSETS } from "../designs/assets.generated";
import {
  cachedPhotoImage,
  loadPhotoImage,
  useDisplayPhotos,
} from "../lib/display-photos";
import { createImageCache, loadImage } from "../lib/skia-image";
import { useCanvasResumeKey } from "../hooks/use-canvas-resume-key";
import { useStickerImages } from "../lib/sticker-images";
import { bundledFontFamily, useTicketFonts } from "../lib/ticket-fonts";

// 개인 티켓 한 장(공동 쪽 + 개인 쪽)을 디자인 파일대로 그린다 (AGENTS.md "티켓 디자인").
// 무엇을 어디에 그릴지는 shared의 buildDrawList가 정하고, 여기서는 그 목록대로 칠하기만 한다.
// 캔버스 좌표(가로형 2000×800, 세로형 800×2000 px)를 화면 너비에 맞춰 줄여 그린다.

type TicketRendererProps = {
  designId: string;
  // 사용자 사진 (0번 = 대표 사진). 4장보다 많으면 앞의 4장만 쓴다
  photoUris: string[];
  values: TicketTextValues;
  width: number;
  // 꾸미기에서 붙인 스티커 배치 (티켓 디자인 정보의 stickers). 앞면에만 그린다.
  // 그림 링크는 꾸미기 화면처럼 배치에 previewUrl을 같이 넘기거나, 조회 화면처럼 stickerUris(티켓 응답의
  // stickerImages로 만든 스티커 id → 링크)로 넘긴다. 링크가 없거나 그림을 못 읽은 스티커는 건너뛴다
  stickers?: readonly (StickerPlacement & { previewUrl?: string })[];
  stickerUris?: Readonly<Partial<Record<number, string>>>;
  // 세로형을 시계 방향으로 90도 눕혀 공동 쪽이 왼쪽에 오게 그린다 (일괄 보기, 11/18). 가로형에는 영향 없음
  lieDown?: boolean;
  part?: "stub" | "body";
  // 뒷면(디자인의 뒷면 그림 + 메모)을 그린다. 뒷면이 없는 디자인이면 아무것도 그리지 않는다
  side?: "front" | "back";
  // 뒷면 메모 (개인 티켓 뒷면 메모). side="back"일 때만 쓴다
  memo?: string | null;
  // 꾸미기에서 사용자가 바꾼 뒷면 메모 글꼴·크기 (티켓 디자인 정보의 memoStyle). side="back"일 때만 쓴다
  memoStyle?: MemoStyle;
  scrollMemo?: boolean;
  // 넓은 미리보기에서는 로딩·실패 안내 문구도 표시한다.
  showPhotoLoading?: boolean;
  // 발권 연출 중에는 준비 로딩 UI 없이 티켓이 준비된 뒤 표시한다.
  hideLoadingIndicator?: boolean;
  preparedPhotoUris?: (string | null)[];
  onPreviewReady?: (image: SkImage, height: number) => void;
  snapshotRef?: Ref<() => Promise<Uint8Array | null>>;
};

// 그룹 카드가 다시 열릴 때 바로 그릴 수 있도록 공동 쪽 그림만 공유한다.
const stubImages = new Map<number, SkImage>();
const backImages = createImageCache<{ image: SkImage }>(24 * 1024 * 1024);
type ImageSide = "front" | "back";

function cachedArtwork(source: number, side: ImageSide) {
  return side === "back"
    ? backImages.get(String(source))?.image
    : stubImages.get(source);
}

const pendingArtwork = new Map<string, Promise<SkImage | null>>();

function loadArtwork(source: number, side: ImageSide) {
  const key = `${side}:${source}`;
  const cached = cachedArtwork(source, side);
  if (cached) return Promise.resolve(cached);
  const pending = pendingArtwork.get(key);
  if (pending) return pending;

  const loading = loadImage(source).then((image) => {
    if (image) {
      if (side === "back") backImages.put(String(source), { image });
      else stubImages.set(source, image);
    }
    pendingArtwork.delete(key);
    return image;
  });
  pendingArtwork.set(key, loading);
  return loading;
}

function useTicketImage(source: number | null, side?: ImageSide) {
  const [loaded, setLoaded] = useState<{
    source: number;
    image: SkImage | null;
  }>();
  const cached =
    source !== null && side ? cachedArtwork(source, side) : undefined;
  useEffect(() => {
    if (source === null || cached) return;
    let active = true;
    const loading = side ? loadArtwork(source, side) : loadImage(source);
    void loading.then((image) => {
      if (active) setLoaded({ source, image });
    });
    return () => {
      active = false;
    };
  }, [source, side, cached]);
  return cached ?? (loaded?.source === source ? loaded.image : undefined);
}

// 사진은 티켓끼리 같은 그림을 같이 쓴다 (lib/display-photos의 loadPhotoImage)
function usePhotoImage(source: string | null) {
  const [loaded, setLoaded] = useState<{
    source: string;
    image: SkImage | null;
  }>();
  const cached = source === null ? undefined : cachedPhotoImage(source);
  useEffect(() => {
    if (source === null || cached) return;
    let active = true;
    void loadPhotoImage(source).then((image) => {
      if (active) setLoaded({ source, image });
    });
    return () => {
      active = false;
    };
  }, [source, cached]);
  return cached ?? (loaded?.source === source ? loaded.image : undefined);
}

// 글꼴 파일이 없는 예전 임시 글꼴 id → 기기 글꼴 이름 (한글은 기기 글꼴이 자동으로 대신함).
// 파일을 넣은 글꼴(lib/ticket-fonts)은 등록한 이름으로 그린다
const SYSTEM_FONT_FAMILIES: Partial<
  Record<DrawText["style"]["font"], string[]>
> = {
  serif: ["serif"],
};
const fontFamilies = (font: DrawText["style"]["font"]) => {
  const bundled = bundledFontFamily(font);
  return bundled ? [bundled] : (SYSTEM_FONT_FAMILIES[font] ?? ["sans-serif"]);
};

const TEXT_ALIGN: Record<DrawText["style"]["align"], TextAlign> = {
  left: TextAlign.Left,
  center: TextAlign.Center,
  right: TextAlign.Right,
};

const deg = (d: number) => (d * Math.PI) / 180;

function ticketClip(list: DrawList): SkPath {
  const outline = Skia.Path.RRect(
    Skia.RRectXY(
      Skia.XYWHRect(0, 0, list.width, list.height),
      list.cornerRadius,
      list.cornerRadius,
    ),
  );
  if (list.notchRadius <= 0) return outline;
  return list.notches.reduce(
    (path, n) =>
      Skia.Path.MakeFromOp(
        path,
        Skia.Path.Circle(n.x, n.y, list.notchRadius),
        PathOp.Difference,
      ) ?? path,
    outline,
  );
}

function photoClip(slot: DesignPhotoSlot): SkPath {
  const box = Skia.XYWHRect(slot.x, slot.y, slot.w, slot.h);
  if (slot.shape === "ellipse") return Skia.Path.Oval(box);
  if (slot.shape === "polygon" && slot.points) {
    return Skia.Path.Polygon(
      slot.points.map(([px, py]) =>
        Skia.Point(slot.x + px * slot.w, slot.y + py * slot.h),
      ),
      true,
    );
  }
  return Skia.Path.RRect(Skia.RRectXY(box, slot.radius, slot.radius));
}

// "#RRGGBB" + 투명도(0~1) → Skia 색. 투명도가 없으면 불투명
function withOpacity(hex: string, opacity = 1) {
  const color = Skia.Color(hex);
  color[3] = Math.min(Math.max(opacity, 0), 1);
  return color;
}

function buildParagraph(
  op: DrawText,
  stroke: boolean,
  fonts: SkTypefaceFontProvider | null,
) {
  const s = op.style;
  const paragraphStyle = {
    ...(s.maxLines === undefined
      ? {}
      : { maxLines: s.maxLines, ellipsis: "…" }),
    textAlign: TEXT_ALIGN[s.align],
  };
  // 파일로 넣은 글꼴만 등록한 글꼴 묶음에서 찾고, 나머지는 기기 글꼴로 그린다
  const builder =
    fonts && bundledFontFamily(s.font)
      ? Skia.ParagraphBuilder.Make(paragraphStyle, fonts)
      : Skia.ParagraphBuilder.Make(paragraphStyle);
  const color = withOpacity(s.color, s.opacity);
  // 외곽선이 있으면 외곽선 글자를 먼저 그리므로, 바탕은 먼저 그리는 쪽에만 깔아 외곽선을 덮지 않게 한다
  const drawsBackground = !!s.background && stroke === !!s.stroke;
  const textStyle = {
    color,
    fontFamilies: fontFamilies(s.font),
    fontSize: s.size,
    fontStyle: {
      weight: s.weight === "bold" ? FontWeight.Bold : FontWeight.Normal,
      slant: s.italic ? FontSlant.Italic : FontSlant.Upright,
    },
    letterSpacing: s.letterSpacing,
    ...(s.lineHeight ? { heightMultiplier: s.lineHeight } : {}),
    ...(!stroke && (s.underline || s.strike)
      ? {
          decoration:
            (s.underline ? TextDecoration.Underline : 0) |
            (s.strike ? TextDecoration.LineThrough : 0),
          decorationColor: color,
        }
      : {}),
    ...(drawsBackground && s.background
      ? {
          backgroundColor: withOpacity(
            s.background.color,
            s.background.opacity,
          ),
        }
      : {}),
    shadows:
      !stroke && s.shadow
        ? [
            {
              color: withOpacity(s.shadow.color, s.shadowOpacity),
              offset: { x: s.shadow.dx, y: s.shadow.dy },
              blurRadius: s.shadowBlur ?? 0,
            },
          ]
        : [],
  };
  if (stroke && s.stroke) {
    const paint = Skia.Paint();
    paint.setStyle(PaintStyle.Stroke);
    paint.setStrokeWidth(s.stroke.width * 2);
    paint.setColor(withOpacity(s.stroke.color, s.opacity));
    builder.pushStyle(textStyle, paint);
  } else {
    builder.pushStyle(textStyle);
  }
  const paragraph = builder.addText(op.text).build();
  paragraph.layout(s.w);
  return paragraph;
}

const TextOp = memo(function TextOp({
  op,
  fonts,
}: {
  op: DrawText;
  fonts: SkTypefaceFontProvider | null;
}) {
  const s = op.style;
  const fill = useMemo(() => buildParagraph(op, false, fonts), [op, fonts]);
  const outline = useMemo(
    () => (s.stroke ? buildParagraph(op, true, fonts) : null),
    [op, s.stroke, fonts],
  );
  // 칸(x·y·w·h)은 돌리기 전 상자이고, 칸 가운데를 기준으로 돌린다 (피그마 플러그인과 같은 기준).
  // 테두리·그림자가 칸 밖으로 조금 나가도 잘리지 않게 자르지 않는다. 줄 수는 maxLines가 막는다
  return (
    <Group
      origin={{ x: s.x + s.w / 2, y: s.y + s.h / 2 }}
      transform={[{ rotate: deg(s.rotate) }]}
    >
      {outline && <Paragraph paragraph={outline} x={s.x} y={s.y} width={s.w} />}
      <Paragraph paragraph={fill} x={s.x} y={s.y} width={s.w} />
    </Group>
  );
});

const PhotoOp = memo(function PhotoOp({
  slot,
  image,
}: {
  slot: DesignPhotoSlot;
  image: SkImage | null;
}) {
  const clip = useMemo(() => photoClip(slot), [slot]);
  return (
    <Group
      origin={{ x: slot.x + slot.w / 2, y: slot.y + slot.h / 2 }}
      transform={[{ rotate: deg(slot.rotate) }]}
      clip={clip}
    >
      {image && (
        <Image
          image={image}
          x={slot.x}
          y={slot.y}
          width={slot.w}
          height={slot.h}
          fit="cover"
        />
      )}
    </Group>
  );
});

// 앱 그림은 숫자(번들 모듈)로 들어온다. 다른 형태면 그리지 않는다
const assetSource = (designId: string, file: string | undefined) => {
  const src = file ? DESIGN_ASSETS[designId]?.[file] : undefined;
  return typeof src === "number" ? src : null;
};

export function preloadTicketBackImage(designId: string) {
  const source = assetSource(designId, findDesign(designId)?.back?.image);
  return typeof source === "number"
    ? loadArtwork(source, "back")
    : Promise.resolve(null);
}

// 보관함을 벗어나면 비우고, 스크롤 중에는 최근에 본 축소본만 남긴다.
export function createPreviewCache() {
  return createImageCache<{ image: SkImage; height: number }>(24 * 1024 * 1024);
}

export function ArchivePreview({
  cache,
  cacheKey,
  ...props
}: TicketRendererProps & {
  cache: ReturnType<typeof createPreviewCache>;
  cacheKey: string;
}) {
  const resumeKey = useCanvasResumeKey();
  const [preview, setPreview] = useState(() => cache.get(cacheKey));
  useEffect(() => {
    if (preview) cache.put(cacheKey, preview);
  }, [cache, cacheKey, preview]);
  if (!preview)
    return (
      <TicketRenderer
        {...props}
        onPreviewReady={(image, height) => setPreview({ image, height })}
      />
    );
  return (
    <Canvas
      key={resumeKey}
      style={{ width: props.width, height: preview.height }}
    >
      <Image
        image={preview.image}
        x={0}
        y={0}
        width={props.width}
        height={preview.height}
        fit="fill"
      />
    </Canvas>
  );
}

function ScrollableMemo({
  op,
  box,
  scale,
  fonts,
}: {
  op: DrawText;
  box: { x: number; y: number; w: number; h: number };
  scale: number;
  fonts: SkTypefaceFontProvider | null;
}) {
  const resumeKey = useCanvasResumeKey();
  const paragraph = useMemo(
    () => buildParagraph(op, false, fonts),
    [op, fonts],
  );
  const outline = useMemo(
    () => (op.style.stroke ? buildParagraph(op, true, fonts) : null),
    [op, fonts],
  );
  const paragraphHeight = paragraph.getHeight();
  const viewportHeight = box.h / scale;
  const contentHeight = Math.max(viewportHeight, paragraphHeight);
  return (
    <ScrollView
      nestedScrollEnabled
      scrollEnabled={paragraphHeight > viewportHeight}
      style={{
        position: "absolute",
        left: box.x,
        top: box.y,
        width: box.w,
        height: box.h,
      }}
    >
      <Canvas
        key={resumeKey}
        style={{ width: box.w, height: contentHeight * scale }}
      >
        <Group transform={[{ scale }]}>
          {outline && (
            <Paragraph paragraph={outline} x={0} y={0} width={op.style.w} />
          )}
          <Paragraph paragraph={paragraph} x={0} y={0} width={op.style.w} />
        </Group>
      </Canvas>
    </ScrollView>
  );
}

function PreviewDrawing({
  children,
  width,
  height,
  onReady,
}: {
  children: ReactElement;
  width: number;
  height: number;
  onReady: (image: SkImage, height: number) => void;
}) {
  // 같은 목록 항목의 다른 사진이 준비되어도 완성된 그림은 한 번만 합성한다.
  const [drawing] = useState(() => ({ children, width, height, onReady }));
  const [failed, setFailed] = useState(false);
  const resumeKey = useCanvasResumeKey();
  useEffect(() => {
    let active = true;
    const scale = 2;
    void drawAsImage(
      <Group transform={[{ scale }]}>{drawing.children}</Group>,
      {
        width: Math.ceil(drawing.width * scale),
        height: Math.ceil(drawing.height * scale),
      },
    )
      .then((image) => {
        if (!active) return;
        if (image) drawing.onReady(image, drawing.height);
        else setFailed(true);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
    };
  }, [drawing]);
  // 합성 전후에 캔버스를 교체하면 스크롤 중 빈 프레임이 보인다.
  return failed ? (
    <Canvas key={resumeKey} style={{ width, height }}>
      {children}
    </Canvas>
  ) : (
    <View style={[styles.photoStatus, { width, height }]}>
      <ActivityIndicator accessibilityLabel="티켓을 불러오는 중이에요." />
    </View>
  );
}

export default function TicketRenderer({
  designId,
  photoUris,
  values,
  width,
  stickers,
  stickerUris,
  lieDown = false,
  part,
  side = "front",
  memo,
  memoStyle,
  scrollMemo = false,
  showPhotoLoading = false,
  hideLoadingIndicator = false,
  preparedPhotoUris,
  onPreviewReady,
  snapshotRef,
}: TicketRendererProps) {
  const resumeKey = useCanvasResumeKey();
  const design = findDesign(designId);
  const photoCount = Math.min(
    Math.max(photoUris.length, 1),
    PHOTO_UPLOAD_MAX_COUNT,
  );
  // 부르는 쪽이 매번 새 values 객체를 넘겨도 내용이 같으면 다시 계산하지 않는다 (일괄 보기에서 여러 장을 그림)
  const valuesKey = JSON.stringify(values);
  const stickersKey = JSON.stringify(
    stickers?.map(({ stickerId, x, y, scale, rotation, inkBounds }) => ({
      stickerId,
      x,
      y,
      scale,
      rotation,
      inkBounds,
    })) ?? [],
  );
  const memoStyleKey = JSON.stringify(memoStyle ?? null);
  const back = side === "back";
  const baseList = useMemo(() => {
    if (!design) return null;
    return back
      ? buildBackDrawList(design, memo, memoStyle, {
          fullMemo:
            scrollMemo && !(lieDown && design.orientation === "vertical"),
        })
      : buildDrawList(design, photoCount, values);
    // memoStyle은 객체라 내용으로 비교한다
  }, [
    design,
    back,
    memo,
    memoStyleKey,
    photoCount,
    valuesKey,
    scrollMemo,
    lieDown,
  ]);
  const list = useMemo(
    () =>
      baseList && !back && stickers
        ? withStickerOps(baseList, stickers)
        : baseList,
    [baseList, back, stickersKey],
  );
  const images = useMemo(
    () => baseList?.ops.filter((op) => op.kind === "image") ?? [],
    [baseList],
  );

  // 훅 개수가 바뀌지 않도록 그림 3칸(공동 쪽·아래·위) + 사진 4칸(PHOTO_UPLOAD_MAX_COUNT)을 늘 부른다.
  // 뒷면은 그림이 하나(뒷면 그림)라 첫 칸만 쓰고 사진은 부르지 않는다
  const stubSource = assetSource(designId, images[0]?.file);
  const showBody = part !== "stub" && !back;
  const stickerUrlById = new Map<number, string>();
  for (const [id, url] of Object.entries(stickerUris ?? {}))
    if (url) stickerUrlById.set(Number(id), url);
  for (const { stickerId, previewUrl } of stickers ?? [])
    if (previewUrl) stickerUrlById.set(stickerId, previewUrl);
  const stickerUrls = showBody
    ? [
        ...new Set(
          (stickers ?? []).flatMap(
            ({ stickerId }) => stickerUrlById.get(stickerId) ?? [],
          ),
        ),
      ]
    : [];
  const stickerImage = useStickerImages(stickerUrls);
  const underSource = showBody ? assetSource(designId, images[1]?.file) : null;
  const overSource = showBody ? assetSource(designId, images[2]?.file) : null;
  const stubImg = useTicketImage(stubSource, side);
  const underImg = useTicketImage(underSource);
  const overImg = useTicketImage(overSource);
  // 원본 대신 화면용으로 줄인 사본을 그린다 (lib/display-photos)
  const displayPhotos = useDisplayPhotos(
    showBody && !preparedPhotoUris
      ? photoUris.slice(0, PHOTO_UPLOAD_MAX_COUNT)
      : [],
  );
  const shownPhotos = showBody ? (preparedPhotoUris ?? displayPhotos) : [];
  const p0 = usePhotoImage(shownPhotos[0] ?? null);
  const p1 = usePhotoImage(shownPhotos[1] ?? null);
  const p2 = usePhotoImage(shownPhotos[2] ?? null);
  const p3 = usePhotoImage(shownPhotos[3] ?? null);

  const clip = useMemo(
    () => (baseList ? ticketClip(baseList) : null),
    [baseList],
  );
  const fonts = useTicketFonts();
  // 글꼴 파일이 필요한 글자가 있으면 글꼴을 다 읽을 때까지 그리지 않는다 (기본 글꼴로 그렸다가 바뀌지 않게)
  const fontsPending =
    !fonts &&
    !!list?.ops.some(
      (op) => op.kind === "text" && bundledFontFamily(op.style.font),
    );
  const canvasRef = useCanvasRef();
  const photoImages = [p0, p1, p2, p3];
  const imageByFile = new Map<string, SkImage>();
  if (images[0] && stubImg) imageByFile.set(images[0].file, stubImg);
  if (images[1] && underImg) imageByFile.set(images[1].file, underImg);
  if (images[2] && overImg) imageByFile.set(images[2].file, overImg);
  useImperativeHandle(snapshotRef, () => async () => {
    if (!list || !canvasRef.current) return null;
    const ready = list.ops.every((op) => {
      if (op.kind === "image") return imageByFile.get(op.file) != null;
      if (op.kind === "photo") return photoImages[op.photoIndex] != null;
      return true;
    });
    if (!ready || fontsPending) return null;
    const image = await canvasRef.current.makeImageSnapshotAsync();
    return image.encodeToBytes();
  });

  if (!list || !clip) return null;

  const rotated = lieDown && list.orientation === "vertical";
  // 눕히면 화면에서 가로·세로가 바뀐다
  const region = part
    ? DESIGN_LAYOUTS[list.orientation][part]
    : { x: 0, y: 0, w: list.width, h: list.height };
  const shownW = rotated ? region.h : region.w;
  const shownH = rotated ? region.w : region.h;
  const scale = width / shownW;
  const offsetX = rotated ? list.height - region.y - region.h : region.x;
  const offsetY = rotated ? region.x : region.y;
  // 시계 방향 90도: (x, y) → (높이 - y, x). 아래쪽 공동 쪽이 왼쪽으로 온다
  const transform = rotated
    ? [{ scale }, { translateX: list.height }, { rotate: Math.PI / 2 }]
    : [{ scale }];
  const expectedImages = showBody ? photoImages.slice(0, photoUris.length) : [];
  if (images[0]) expectedImages.push(stubSource === null ? null : stubImg);
  if (showBody && images[1]) {
    expectedImages.push(underSource === null ? null : underImg);
  }
  if (showBody && images[2]) {
    expectedImages.push(overSource === null ? null : overImg);
  }
  const failed = expectedImages.includes(null);
  const preparingStickers =
    onPreviewReady &&
    stickerUrls.some((url) => stickerImage(url) === undefined);
  if (
    failed ||
    fontsPending ||
    preparingStickers ||
    expectedImages.includes(undefined)
  ) {
    return (
      <View style={[styles.photoStatus, { width, height: shownH * scale }]}>
        {!failed && !hideLoadingIndicator && (
          <ActivityIndicator
            accessibilityLabel={
              showPhotoLoading ? undefined : "티켓을 불러오는 중이에요."
            }
          />
        )}
        {showPhotoLoading && !hideLoadingIndicator && (
          <Text accessibilityLiveRegion="polite">
            {failed
              ? "티켓 이미지를 불러오지 못했어요."
              : "티켓을 불러오는 중이에요."}
          </Text>
        )}
      </View>
    );
  }

  const render = (op: DrawOp, i: number) => {
    if (scrollMemo && back && !rotated && op.kind === "text") return null;
    switch (op.kind) {
      case "image": {
        const img = imageByFile.get(op.file) ?? null;
        return img ? (
          <Image
            key={i}
            image={img}
            x={op.x}
            y={op.y}
            width={op.w}
            height={op.h}
            fit="fill"
          />
        ) : null;
      }
      case "photo":
        return (
          <PhotoOp
            key={i}
            slot={op.slot}
            image={photoImages[op.photoIndex] ?? null}
          />
        );
      case "text":
        return <TextOp key={i} op={op} fonts={fonts} />;
      case "sticker": {
        if (!showBody) return null;
        const url = stickerUrlById.get(op.stickerId);
        const image = url ? stickerImage(url) : null;
        return image ? (
          <Group
            key={i}
            clip={Skia.XYWHRect(op.clip.x, op.clip.y, op.clip.w, op.clip.h)}
          >
            <Group
              origin={{ x: op.x + op.size / 2, y: op.y + op.size / 2 }}
              transform={[{ rotate: deg(op.rotate) }]}
            >
              <Image
                image={image}
                x={op.x}
                y={op.y}
                width={op.size}
                height={op.size}
                fit="contain"
              />
            </Group>
          </Group>
        ) : null;
      }
    }
  };

  const drawing = (
    <Group
      transform={[
        { translateX: -offsetX * scale },
        { translateY: -offsetY * scale },
      ]}
    >
      <Group transform={transform}>
        <Group clip={clip}>{list.ops.map(render)}</Group>
      </Group>
    </Group>
  );
  const height = shownH * scale;
  const canScrollMemo = scrollMemo && back && !rotated;
  const memoOp = canScrollMemo
    ? list.ops.find((op): op is DrawText => op.kind === "text")
    : undefined;
  const memoBox = design?.back?.memo;
  const displayedMemoBox = memoBox
    ? rotated
      ? {
          x: (list.height - memoBox.y - memoBox.h) * scale,
          y: memoBox.x * scale,
          w: memoBox.h * scale,
          h: memoBox.w * scale,
        }
      : {
          x: (memoBox.x - offsetX) * scale,
          y: (memoBox.y - offsetY) * scale,
          w: memoBox.w * scale,
          h: memoBox.h * scale,
        }
    : undefined;
  if (onPreviewReady && stickerUrls.every(stickerImage)) {
    return (
      <PreviewDrawing width={width} height={height} onReady={onPreviewReady}>
        {drawing}
      </PreviewDrawing>
    );
  }
  return (
    <View style={{ width, height }}>
      <Canvas
        key={resumeKey}
        ref={snapshotRef ? canvasRef : undefined}
        style={{ width, height }}
        pointerEvents={canScrollMemo ? "none" : "auto"}
      >
        {drawing}
      </Canvas>
      {memoOp && displayedMemoBox && (
        <ScrollableMemo
          op={memoOp}
          box={displayedMemoBox}
          scale={scale}
          fonts={fonts}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photoStatus: {
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
});
