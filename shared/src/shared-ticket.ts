import { z } from "zod";
import { GROUP_MAX_MEMBERS } from "./groups.js";
import {
  PHOTO_UPLOAD_MAX_COUNT,
  PHOTO_UPLOAD_MIN_COUNT,
} from "./photo-upload.js";
import { DESIGN_FONT_IDS, MEMO_FONT_IDS } from "./designs/constants.js";
import { stickerIdSchema, ticketDesignSchema } from "./ticket-design.js";

export const JOINT_TITLE_MAX = 12;

export const jointTitleSchema = z.string().trim().max(JOINT_TITLE_MAX);

// 개인 티켓 뒷면 메모 (분위기 프롬프트와 다른 값)
export const PERSONAL_TICKET_MEMO_MAX = 500;
// 생성자 본인은 자동으로 들어가므로 따로 고를 수 있는 초대자는 정원 - 1명
export const SHARED_TICKET_INVITEES_MAX = GROUP_MAX_MEMBERS - 1;

export const SLOT_STATUS_EMPTY = "EMPTY";
export const SLOT_STATUS_COMPLETED = "COMPLETED";

const positiveIdSchema = z
  .number()
  .int()
  .positive()
  .max(Number.MAX_SAFE_INTEGER);

const idParamSchema = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(positiveIdSchema);

// YYYY-MM-DD이면서 실제로 있는 날짜(2026-02-30 같은 값은 거부)
export const ticketDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    );
  });

// 공백만 있거나 비운 값은 null로 본다 (API 공통 규칙)
const optionalTrimmedText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

export const sharedTicketIdParamsSchema = z.object({
  sharedTicketId: idParamSchema,
});

export const ticketIdParamsSchema = z.object({
  ticketId: idParamSchema,
});

export const deleteTicketResponseSchema = z.object({
  ticketId: positiveIdSchema,
});

// 초대자 제외 (DELETE /api/shared-tickets/{sharedTicketId}/invitees/{userId})
export const removeInviteeParamsSchema = z.object({
  sharedTicketId: idParamSchema,
  userId: idParamSchema,
});

export const createSharedTicketRequestSchema = z.object({
  ticketDate: ticketDateSchema,
  title: optionalTrimmedText(JOINT_TITLE_MAX),
  // 공동 쪽 글자 글꼴 (12/15). 글꼴 파일이 있는 글꼴만 고를 수 있다. 없으면 디자인 파일의 글꼴
  font: z.enum(MEMO_FONT_IDS).nullish(),
  inviteeIds: z
    .array(positiveIdSchema)
    .max(SHARED_TICKET_INVITEES_MAX)
    .refine((ids) => new Set(ids).size === ids.length),
});

export const replaceSharedTicketInviteesRequestSchema = z.object({
  inviteeIds: z
    .array(positiveIdSchema)
    .min(1)
    .max(GROUP_MAX_MEMBERS)
    .refine((ids) => new Set(ids).size === ids.length),
});

// design은 여기서 검사하지 않는다. 형식이 틀리면 INVALID_INPUT이 아니라 INVALID_DESIGN으로 알려야 해서
// 서버가 ticketDesignSchema로 따로 검사한다.
export const issueTicketRequestSchema = z.object({
  photoKeys: z
    .array(z.string().min(1))
    .min(PHOTO_UPLOAD_MIN_COUNT)
    .max(PHOTO_UPLOAD_MAX_COUNT)
    .refine((keys) => new Set(keys).size === keys.length),
  memo: optionalTrimmedText(PERSONAL_TICKET_MEMO_MAX),
  design: z.unknown(),
});

export const ticketPhotoResponseSchema = z.object({
  url: z.url(),
  sortOrder: z.number().int().positive(),
});

// 티켓에 붙은 스티커의 그림 링크 (12/2). design.stickers의 스티커마다 하나. 사진처럼 시간 제한 링크라
// 앱은 저장하지 않고, 만료되면 티켓을 다시 받는다. 지워진 스티커는 빠질 수 있다
export const ticketStickerImageSchema = z.object({
  stickerId: stickerIdSchema,
  url: z.url(),
});

export const myTicketListResponseSchema = z.object({
  tickets: z.array(
    z.object({
      ticketId: z.number().int().positive(),
      visitDate: ticketDateSchema,
      photos: z.array(ticketPhotoResponseSchema),
      memo: z.string().nullable(),
      design: ticketDesignSchema.nullable(),
      stickerImages: z.array(ticketStickerImageSchema),
    }),
  ),
});

export type MyTicket = z.infer<
  typeof myTicketListResponseSchema
>["tickets"][number];

export const personalTicketDetailResponseSchema =
  myTicketListResponseSchema.shape.tickets.element.extend({
    status: z.literal(SLOT_STATUS_COMPLETED),
    completedAt: z.iso.datetime().nullable(),
    subscriptionStatus: z.object({
      isVipActive: z.boolean(),
      expiredAt: z.iso.datetime().nullable(),
    }),
  });

export const issuedTicketResponseSchema = z.object({
  ticketId: z.number().int().positive(),
  sharedTicketId: z.number().int().positive(),
  status: z.literal(SLOT_STATUS_COMPLETED),
  photos: z.array(ticketPhotoResponseSchema),
  memo: z.string().nullable(),
  design: ticketDesignSchema,
  stickerImages: z.array(ticketStickerImageSchema),
  createdAt: z.iso.datetime(),
});

export const sharedTicketSlotResponseSchema = z.object({
  userId: z.number().int().positive(),
  name: z.string(),
  status: z.enum([SLOT_STATUS_EMPTY, SLOT_STATUS_COMPLETED]),
  isCurrentMember: z.boolean(),
  ticket: z
    .object({
      ticketId: z.number().int().positive(),
      photos: z.array(ticketPhotoResponseSchema),
      memo: z.string().nullable(),
      // 저장된 디자인이 지금 형식과 맞지 않으면(디자인 형식이 바뀐 뒤의 예전 티켓) null.
      // 티켓 하나 때문에 공동 티켓 전체 조회가 실패하지 않게 한다
      design: ticketDesignSchema.nullable(),
      stickerImages: z.array(ticketStickerImageSchema),
      createdAt: z.iso.datetime(),
    })
    .nullable(),
});

export const sharedTicketDetailResponseSchema = z.object({
  sharedTicketId: z.number().int().positive(),
  groupId: z.number().int().positive(),
  groupName: z.string(),
  ticketDate: ticketDateSchema,
  title: z.string().nullable(),
  // 저장된 값이 글꼴 목록에 없으면(목록이 바뀐 경우) 디자인 파일의 글꼴로 그리도록 null
  font: z.enum(DESIGN_FONT_IDS).nullable().catch(null),
  creatorId: z.number().int().positive(),
  canEdit: z.boolean(),
  createdAt: z.iso.datetime(),
  slots: z.array(sharedTicketSlotResponseSchema),
});

export type CreateSharedTicketRequest = z.infer<
  typeof createSharedTicketRequestSchema
>;
export type IssueTicketRequest = z.infer<typeof issueTicketRequestSchema>;
export type IssuedTicketResponse = z.infer<typeof issuedTicketResponseSchema>;
export type SharedTicketDetailResponse = z.infer<
  typeof sharedTicketDetailResponseSchema
>;

// 공동 티켓 목록 조회 (GET /api/groups/{groupId}/shared-tickets)
// month: 이 달만 (YYYY-MM). 없으면 전체
export const sharedTicketListQuerySchema = z.object({
  month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/)
    .optional(),
});

export const sharedTicketSummarySchema = z.object({
  sharedTicketId: positiveIdSchema,
  ticketDate: ticketDateSchema,
  title: z.string().nullable(),
  creatorId: positiveIdSchema,
  // 슬롯 수(= 초대자 수) / 개인 티켓을 저장한 수
  slotCount: z.number().int().min(0).max(GROUP_MAX_MEMBERS),
  completedCount: z.number().int().min(0).max(GROUP_MAX_MEMBERS),
  isInvited: z.boolean(),
  // 내 슬롯 상태. 초대자가 아니면 null
  myStatus: z.enum([SLOT_STATUS_EMPTY, SLOT_STATUS_COMPLETED]).nullable(),
  // 가장 먼저 저장된 개인 티켓의 대표 사진(1번). 없으면 null
  coverPhotoUrl: z.url().nullable(),
});

export const sharedTicketListResponseSchema = z.object({
  sharedTickets: z.array(sharedTicketSummarySchema),
});

export type SharedTicketListQuery = z.infer<typeof sharedTicketListQuerySchema>;
export type SharedTicketSummary = z.infer<typeof sharedTicketSummarySchema>;
export type SharedTicketListResponse = z.infer<
  typeof sharedTicketListResponseSchema
>;
