import {
  DESIGN_LAYOUTS,
  DESIGN_PHOTO_COUNTS,
  MEMO_STYLE_BASE_SIZE,
  type DesignFontId,
  type DesignOrientation,
} from "./constants.js";
import type {
  DesignFile,
  DesignMemo,
  DesignPhotoSlot,
  MemoStyle,
  DesignText,
} from "./schema.js";
import type { StickerInkBounds } from "../ticket-design.js";

// 디자인 파일을 "무엇을 어디에 어떤 순서로 그릴지" 목록으로 바꾼다 (AGENTS.md "티켓 디자인").
// 앱 렌더러와 피그마 플러그인 미리보기가 이 목록대로 칠하기만 하도록, 판단은 여기 한 곳에만 둔다.
// 다른 라이브러리를 쓰지 않는 순수 계산으로 유지한다.

// 공동 티켓에서 오는 글자 값 (글자 모양은 디자인 파일이 정한다)
export type TicketTextValues = {
  title?: string | null;
  // 공동 티켓 글꼴 (12/15). 있으면 공동 쪽 글자만 이 글꼴로 그린다
  font?: DesignFontId | null;
  // YYYY-MM-DD
  date: string;
  groupName: string;
  participants: string[];
};

export type DrawImage = {
  kind: "image";
  // 디자인 폴더 안의 그림 파일 이름 (stub.png 등). 실제 그림은 앱·플러그인이 찾는다
  file: string;
  x: number;
  y: number;
  w: number;
  h: number;
};

export type DrawPhoto = {
  kind: "photo";
  // 사용자가 올린 사진 순서 (0 = 대표 사진)
  photoIndex: number;
  slot: DesignPhotoSlot;
};

export type DrawText = {
  kind: "text";
  text: string;
  // lineHeight는 뒷면 메모처럼 여러 줄인 글자만 쓴다 (글자 크기 대비 줄 높이). 없으면 글꼴 기본 줄 높이.
  // 나머지 선택 칸은 사용자가 꾸민 뒷면 메모 서식에서만 온다 (투명도는 0~1)
  style: Omit<DesignText, "bind" | "value" | "fallback" | "maxLines"> & {
    maxLines?: number;
    lineHeight?: number;
    opacity?: number;
    italic?: boolean;
    underline?: boolean;
    strike?: boolean;
    background?: { color: string; opacity: number };
    shadowOpacity?: number;
    shadowBlur?: number;
  };
};

// 꾸미기에서 사용자가 붙인 스티커 (12/2). 그림은 스티커 링크로 앱이 찾는다.
// x·y·size는 스티커가 들어가는 정사각형 칸(캔버스 px), 그림은 비율을 지켜 칸 안에 넣는다
export type DrawSticker = {
  kind: "sticker";
  stickerId: number;
  x: number;
  y: number;
  size: number;
  // 칸 가운데를 기준으로 시계 방향 각도 (도)
  rotate: number;
  // 스티커가 그려질 수 있는 영역(개인 쪽). 배치 값은 앱이 보내므로, 값이 어긋나도
  // 공동 쪽 글자 위로 넘어가지 않게 렌더러는 이 영역 밖을 잘라 그린다
  clip: { x: number; y: number; w: number; h: number };
};

export type DrawOp = DrawImage | DrawPhoto | DrawText | DrawSticker;

// 티켓 디자인 정보의 스티커 배치 (shared의 ticketDesignSchema.stickers와 같은 모양).
// 꾸미기 화면(#190) 기준: 스티커는 개인 쪽 안에 들어가고, 크기는 개인 쪽 짧은 변 × scale인 정사각형,
// x·y(0~1)는 이동 범위에서의 위치다(0 = 왼쪽·위, 1 = 오른쪽·아래).
// inkBounds가 있는 스티커는 회전한 그림의 범위를 쓰고, 기존 스티커는 정사각형 칸을 쓴다.
export type StickerPlacement = {
  stickerId: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  inkBounds?: StickerInkBounds;
};

export function stickerGeometry(
  width: number,
  height: number,
  sticker: StickerPlacement,
) {
  const size = Math.min(width, height) * sticker.scale;
  const bounds = sticker.inkBounds;
  if (!bounds) {
    const travelX = width - size;
    const travelY = height - size;
    return {
      size,
      x: sticker.x * travelX,
      y: sticker.y * travelY,
      travelX,
      travelY,
    };
  }

  // 이미지 칸 중앙을 기준으로 실제 그림의 외접 사각형을 회전한다.
  const radians = (sticker.rotation * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const inkWidth = bounds.right - bounds.left;
  const inkHeight = bounds.bottom - bounds.top;
  const rotatedWidth = Math.abs(cos) * inkWidth + Math.abs(sin) * inkHeight;
  const rotatedHeight = Math.abs(sin) * inkWidth + Math.abs(cos) * inkHeight;
  const centerX = (bounds.left + bounds.right - 1) / 2;
  const centerY = (bounds.top + bounds.bottom - 1) / 2;
  const left = 0.5 + centerX * cos - centerY * sin - rotatedWidth / 2;
  const top = 0.5 + centerX * sin + centerY * cos - rotatedHeight / 2;
  const fittedSize = Math.min(
    size,
    width / rotatedWidth,
    height / rotatedHeight,
  );
  const travelX = Math.max(0, width - fittedSize * rotatedWidth);
  const travelY = Math.max(0, height - fittedSize * rotatedHeight);
  return {
    size: fittedSize,
    x: sticker.x * travelX - left * fittedSize,
    y: sticker.y * travelY - top * fittedSize,
    travelX,
    travelY,
  };
}

export function stickerOp(
  orientation: DesignOrientation,
  sticker: StickerPlacement,
): DrawSticker {
  const { body } = DESIGN_LAYOUTS[orientation];
  const { x, y, size } = stickerGeometry(body.w, body.h, sticker);
  return {
    kind: "sticker",
    stickerId: sticker.stickerId,
    x: body.x + x,
    y: body.y + y,
    size,
    rotate: sticker.rotation,
    clip: { x: body.x, y: body.y, w: body.w, h: body.h },
  };
}

export type DrawList = {
  orientation: DesignOrientation;
  // 티켓 한 장의 캔버스 (px). 가로형 2000×800, 세로형 800×2000. 렌더러는 화면 크기에 맞춰 줄여 그린다
  width: number;
  height: number;
  // 바깥 모양: 둥근 모서리 + 절취선 양 끝의 반원 홈
  cornerRadius: number;
  notchRadius: number;
  notches: { x: number; y: number }[];
  ops: DrawOp[];
};

export function formatTicketDate(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${m[1]}.${m[2]}.${m[3]}` : date;
}

export const PARTICIPANT_SEPARATOR = " · ";

function textFor(t: DesignText, values: TicketTextValues): string {
  const raw = (() => {
    switch (t.bind) {
      case "static":
        return t.value ?? "";
      case "title":
        return values.title ?? "";
      case "date":
        return formatTicketDate(values.date);
      case "groupName":
        return values.groupName;
      case "participants":
        return values.participants.join(PARTICIPANT_SEPARATOR);
    }
  })().trim();
  return raw || (t.fallback ?? "").trim();
}

function textOps(
  texts: DesignText[],
  values: TicketTextValues,
  offset: { x: number; y: number },
  font?: DesignFontId | null,
): DrawText[] {
  const ops: DrawText[] = [];
  for (const t of texts) {
    const text = textFor(t, values);
    if (!text) continue;
    ops.push({
      kind: "text",
      text,
      style: {
        x: t.x + offset.x,
        y: t.y + offset.y,
        w: t.w,
        h: t.h,
        font: font ?? t.font,
        size: t.size,
        weight: t.weight,
        color: t.color,
        align: t.align,
        rotate: t.rotate,
        maxLines: t.maxLines,
        letterSpacing: t.letterSpacing,
        stroke: t.stroke,
        shadow: t.shadow,
      },
    });
  }
  return ops;
}

// 사진 수는 1~4로 맞춘다 (사진이 4장보다 많으면 앞의 4장만 쓴다)
export function photoVariantKey(
  photoCount: number,
): (typeof DESIGN_PHOTO_COUNTS)[number] {
  const n = Math.min(Math.max(Math.trunc(photoCount), 1), 4);
  return DESIGN_PHOTO_COUNTS[n - 1] ?? "1";
}

export function buildDrawList(
  design: DesignFile,
  photoCount: number,
  values: TicketTextValues,
  stickers: readonly StickerPlacement[] = [],
): DrawList {
  const layout = DESIGN_LAYOUTS[design.orientation];
  const { stub, body } = layout;
  const variant = design.body[photoVariantKey(photoCount)];

  const ops: DrawOp[] = [];
  // 1. 아래 그림: 공동 쪽 그림 + 개인 쪽 아래 그림
  ops.push({ kind: "image", file: design.stub.image, ...stub });
  ops.push({ kind: "image", file: variant.under, ...body });
  // 2. 사진: 겹치면 1번(대표) 사진이 맨 위에 오도록 뒤 번호부터 그린다
  variant.photos
    .map((slot, photoIndex) => ({
      slot: { ...slot, x: slot.x + body.x, y: slot.y + body.y },
      photoIndex,
    }))
    .reverse()
    .forEach(({ slot, photoIndex }) =>
      ops.push({ kind: "photo", photoIndex, slot }),
    );
  // 3. 위 그림
  if (variant.over) {
    ops.push({ kind: "image", file: variant.over, ...body });
  }
  // 4. 글자
  ops.push(...textOps(design.stub.texts, values, stub, values.font));
  ops.push(...textOps(variant.texts, values, body));
  return withStickerOps(
    {
      orientation: design.orientation,
      width: layout.ticket.w,
      height: layout.ticket.h,
      cornerRadius: design.shape.cornerRadius,
      notchRadius: design.shape.notchRadius,
      notches: layout.notches,
      ops,
    },
    stickers,
  );
}

export function withStickerOps(
  list: DrawList,
  stickers: readonly StickerPlacement[],
): DrawList {
  if (stickers.length === 0) return list;
  return {
    ...list,
    ops: [
      ...list.ops,
      ...stickers.map((sticker) => stickerOp(list.orientation, sticker)),
    ],
  };
}

// 편집기 미리보기에서 쓰는 기본값 (꾸미기 화면 #190과 같은 값)
const MEMO_SHADOW_DISTANCE = 2;
const MEMO_SHADOW_BLUR = 4;
const MEMO_SHADOW_ANGLE = 45;
const MEMO_OUTLINE_COLOR = "#282B33";

function memoOp(
  memo: DesignMemo,
  text: string,
  style: MemoStyle | undefined,
  fullMemo = false,
): DrawText {
  // 편집기 단위(기준 글자 크기 14)를 디자이너가 정한 메모 크기에 비례해 캔버스 px로 바꾼다
  const unit = memo.size / MEMO_STYLE_BASE_SIZE;
  const size = style?.size === undefined ? memo.size : style.size * unit;
  const lineHeight = style?.lineSpacing ?? memo.lineHeight;
  const outline = style?.outlineWidth ?? 0;
  const angle = ((style?.shadowAngle ?? MEMO_SHADOW_ANGLE) * Math.PI) / 180;
  return {
    kind: "text",
    text,
    style: {
      x: memo.x,
      y: memo.y,
      w: memo.w,
      h: memo.h,
      font: style?.font ?? memo.font,
      size,
      weight:
        style?.bold === undefined
          ? memo.weight
          : style.bold
            ? "bold"
            : "regular",
      color: style?.color ?? memo.color,
      align: style?.align ?? memo.align,
      rotate: 0,
      // 기본 미리보기는 칸에 들어가는 줄까지만 그리고, 전체 메모 보기에서는 제한하지 않는다.
      maxLines: fullMemo
        ? undefined
        : Math.max(1, Math.floor(memo.h / (size * lineHeight))),
      letterSpacing:
        style?.letterSpacing === undefined
          ? memo.letterSpacing
          : style.letterSpacing * unit,
      lineHeight,
      opacity: style?.opacity,
      italic: style?.italic,
      underline: style?.underline,
      strike: style?.strike,
      ...(outline > 0 && {
        stroke: {
          color: style?.outlineColor ?? MEMO_OUTLINE_COLOR,
          width: outline * unit,
        },
      }),
      ...(style?.shadowColor && {
        shadow: {
          color: style.shadowColor,
          dx: Math.cos(angle) * MEMO_SHADOW_DISTANCE * unit,
          dy: Math.sin(angle) * MEMO_SHADOW_DISTANCE * unit,
        },
        shadowOpacity: style.shadowOpacity,
        shadowBlur: MEMO_SHADOW_BLUR * unit,
      }),
      ...(style?.backgroundColor && {
        background: {
          color: style.backgroundColor,
          opacity: style.backgroundOpacity ?? 1,
        },
      }),
    },
  };
}

// 뒷면: 뒷면 그림 → 메모 글자. 뒷면이 없는 디자인이면 null (앱이 기본 뒷면을 쓴다)
export function buildBackDrawList(
  design: DesignFile,
  memo: string | null | undefined,
  memoStyle?: MemoStyle,
  options: { fullMemo?: boolean } = {},
): DrawList | null {
  if (!design.back) return null;
  const layout = DESIGN_LAYOUTS[design.orientation];
  const ops: DrawOp[] = [
    {
      kind: "image",
      file: design.back.image,
      x: 0,
      y: 0,
      w: layout.ticket.w,
      h: layout.ticket.h,
    },
  ];
  const text = (memo ?? "").trim();
  if (text)
    ops.push(memoOp(design.back.memo, text, memoStyle, options.fullMemo));
  return {
    orientation: design.orientation,
    width: layout.ticket.w,
    height: layout.ticket.h,
    cornerRadius: design.shape.cornerRadius,
    notchRadius: design.shape.notchRadius,
    notches: layout.notches,
    ops,
  };
}
