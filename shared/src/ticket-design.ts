import { z } from "zod";
import { findDesign } from "./designs/registry.js";
import { memoStyleSchema } from "./designs/schema.js";

// 개인 티켓 디자인 (TicketDesign)
// AI 초안 응답, 개인 티켓 저장(발권) 요청, tickets.design 칸이 모두 이 형식을 쓴다.
// 디자인은 레포의 디자인 목록(shared/src/designs) 중 하나를 id로 가리킨다 (AGENTS.md "티켓 디자인").
// 서버는 AI가 고른 것이든 앱이 보낸 것이든 저장 전에 이 스키마로 다시 검증한다.
//
// 중간 발표 때의 템플릿·팔레트 형식(version 1, method "composite")은 11/24에 없앴다.
// 그 형식으로 저장된 예전 티켓은 조회 때 design이 null로 내려간다 (shared-ticket.ts).
export const TICKET_DESIGN_VERSION = 2;
export const TICKET_STICKER_MAX = 10;
// 스티커 크기 = 개인 쪽 짧은 변 × scale (12/2 임시값). 꾸미기 화면 슬라이더와 서버 저장 검사가 같은 범위를 쓴다.
// 하한은 손가락으로 다시 집을 수 있는 크기, 상한 1은 이미 저장된 값이 깨지지 않게 기존 상한을 그대로 둔 것이다
export const TICKET_STICKER_SCALE_MIN = 0.1;
export const TICKET_STICKER_SCALE_MAX = 1;
export const TICKET_STICKER_SCALE_DEFAULT = 0.25;
export const stickerIdSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

const stickerInkBoundsSchema = z
  .object({
    left: z.number().min(0).max(1),
    top: z.number().min(0).max(1),
    right: z.number().min(0).max(1),
    bottom: z.number().min(0).max(1),
  })
  .refine(({ left, top, right, bottom }) => left < right && top < bottom);

export type StickerInkBounds = z.infer<typeof stickerInkBoundsSchema>;

const stickerPlacementSchema = z.object({
  stickerId: stickerIdSchema,
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
  scale: z.number().min(TICKET_STICKER_SCALE_MIN).max(TICKET_STICKER_SCALE_MAX),
  rotation: z.number().min(0).lt(360),
  inkBounds: stickerInkBoundsSchema.optional(),
});

export const ticketDesignSchema = z.object({
  version: z.literal(TICKET_DESIGN_VERSION),
  method: z.literal("design"),
  designId: z
    .string()
    .min(1)
    .refine((designId) => findDesign(designId) !== undefined),
  stickers: z.array(stickerPlacementSchema).max(TICKET_STICKER_MAX).optional(),
  // 꾸미기에서 사용자가 바꾼 뒷면 메모 글꼴·크기 (12/2). 없으면 디자인 값 그대로
  memoStyle: memoStyleSchema.optional(),
});

export type TicketDesign = z.infer<typeof ticketDesignSchema>;
