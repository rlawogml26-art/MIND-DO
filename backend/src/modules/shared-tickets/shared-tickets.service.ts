import {
  SLOT_STATUS_COMPLETED,
  SLOT_STATUS_EMPTY,
  ticketDesignSchema,
  type CreateSharedTicketRequest,
  type TicketDesign,
  type IssueTicketRequest,
  type SharedTicketListResponse,
  type SharedTicketSummary,
  type SharedTicketPhotoUploadRequest,
} from "@mind-do/shared";
import {
  getAccessTokenFromCookieHeader,
  getAuthenticatedUserId,
} from "../auth/auth.service.js";
import {
  createPhotoUpload,
  createPhotoViewUrl,
  getPhotoUploadExpiresInSeconds,
  photoObjectExists,
} from "../../lib/photo-storage.js";
import * as repository from "./shared-tickets.repository.js";
import {
  getStickerImageUrls,
  getVipSubscriptionStatus,
  requireStickerPermissions,
} from "../store/store.service.js";

export class SharedTicketNotFoundError extends Error {}
export class NotInvitedError extends Error {}
export class TicketAlreadyCompletedError extends Error {}
export class GroupNotFoundError extends Error {}
export class InvalidTicketDateError extends Error {}
export class InvalidInviteeError extends Error {}
export class CreatorInviteeRequiredError extends Error {}
export class SharedTicketDateTakenError extends Error {}
export class InvalidPhotoKeyError extends Error {}
export class InvalidDesignError extends Error {}
export class NotSharedTicketEditorError extends Error {}
export class InviteeNotFoundError extends Error {}

export const createSharedTicketPhotoUploadUrls = async (
  cookieHeader: string | undefined,
  sharedTicketId: number,
  input: SharedTicketPhotoUploadRequest,
) => {
  const userId = getAuthenticatedUserId(
    getAccessTokenFromCookieHeader(cookieHeader),
  );
  const access = await repository.checkPhotoUploadAccess({
    sharedTicketId,
    userId,
  });
  if (access.status === "shared_ticket_not_found") {
    throw new SharedTicketNotFoundError();
  }
  if (access.status === "not_invited") throw new NotInvitedError();
  if (access.status === "ticket_already_completed") {
    throw new TicketAlreadyCompletedError();
  }

  const expiresInSeconds = getPhotoUploadExpiresInSeconds();
  const uploads = await Promise.all(
    input.files.map(({ contentType }) =>
      createPhotoUpload(
        `tickets/${sharedTicketId}/${userId}`,
        contentType,
        expiresInSeconds,
      ),
    ),
  );
  return { uploads, expiresInSeconds };
};

export const getRequesterId = (cookieHeader: string | undefined) =>
  getAuthenticatedUserId(getAccessTokenFromCookieHeader(cookieHeader));

// "오늘"은 한국시간 기준이다 (API 공통 규칙). en-CA 형식이 YYYY-MM-DD라서 그대로 비교한다.
const todayInKst = () =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

const toPhotoResponses = (photos: { photoKey: string; sortOrder: number }[]) =>
  Promise.all(
    photos.map(async ({ photoKey, sortOrder }) => ({
      url: await createPhotoViewUrl(photoKey),
      sortOrder,
    })),
  );

// 저장된 디자인을 지금 형식으로 검사한다. 맞지 않으면(디자인 형식이 바뀐 뒤의 예전 티켓) null로 내려
// 그 티켓만 빈 디자인으로 보이게 하고, 공동 티켓 전체 조회는 실패하지 않게 한다
const toStoredDesign = (design: unknown) => {
  const parsed = ticketDesignSchema.safeParse(design);
  return parsed.success ? parsed.data : null;
};

const stickerIdsOf = (design: TicketDesign | null) =>
  design?.stickers?.map(({ stickerId }) => stickerId) ?? [];

// 여러 티켓에 붙은 스티커의 그림 링크를 한꺼번에 받는다 (티켓 수만큼 조회하지 않게)
const loadStickerUrls = (designs: (TicketDesign | null)[]) =>
  getStickerImageUrls(designs.flatMap(stickerIdsOf));

const stickerImagesFor = (
  design: TicketDesign | null,
  urls: Map<number, string>,
) =>
  [...new Set(stickerIdsOf(design))].flatMap((stickerId) => {
    const url = urls.get(stickerId);
    return url ? [{ stickerId, url }] : [];
  });

// 초대자 추가·제외 권한 (공동 티켓 자체는 생성 후 고칠 수 없다). 요청자가 그룹의 현재 멤버로 확인된 뒤에만 부르므로
// "생성자이면서 현재 멤버"는 creatorId 비교만으로 충분하다 (생성자가 나가면 그룹장만 남는다)
const canEditSharedTicket = (
  sharedTicket: { creatorId: number; leaderId: number },
  userId: number,
) => sharedTicket.creatorId === userId || sharedTicket.leaderId === userId;

export async function getMyTickets(cookieHeader: string | undefined) {
  const userId = getRequesterId(cookieHeader);
  const tickets = await repository.findOwnedCompletedTickets(userId);
  const designs = tickets.map((ticket) => toStoredDesign(ticket.design));
  const stickerUrls = await loadStickerUrls(designs);
  return {
    tickets: await Promise.all(
      tickets.map(async (ticket, index) => {
        const design = designs[index] ?? null;
        return {
          ...ticket,
          design,
          photos: await toPhotoResponses(ticket.photos),
          stickerImages: stickerImagesFor(design, stickerUrls),
        };
      }),
    ),
  };
}

export async function getPersonalTicketDetail(
  cookieHeader: string | undefined,
  ticketId: number,
) {
  const userId = getRequesterId(cookieHeader);
  const ticket = await repository.findOwnedCompletedTicket(userId, ticketId);
  if (!ticket) return null;
  const now = new Date();
  const [photos, subscriptionStatus] = await Promise.all([
    toPhotoResponses(ticket.photos),
    getVipSubscriptionStatus(userId, now),
  ]);
  const design = toStoredDesign(ticket.design);
  const stickerUrls = await loadStickerUrls([design]);
  return {
    ...ticket,
    design,
    stickerImages: stickerImagesFor(design, stickerUrls),
    status: SLOT_STATUS_COMPLETED,
    completedAt: ticket.completedAt?.toISOString() ?? null,
    photos,
    subscriptionStatus,
  };
}

export const getSharedTicketDetail = async (
  cookieHeader: string | undefined,
  sharedTicketId: number,
) => {
  const userId = getRequesterId(cookieHeader);
  return buildSharedTicketDetail(sharedTicketId, userId);
};

export async function canViewPersonalTicketInSharedTicket(
  sharedTicketId: number,
  ticketId: number,
  requesterId: number,
) {
  const detail = await repository.findSharedTicketDetail({
    sharedTicketId,
    userId: requesterId,
  });
  if (!detail) return false;

  const ticket = detail.tickets.find((entry) => entry.ticketId === ticketId);
  return (
    !!ticket && detail.invitees.some(({ userId }) => userId === ticket.userId)
  );
}

async function buildSharedTicketDetail(sharedTicketId: number, userId: number) {
  const detail = await repository.findSharedTicketDetail({
    sharedTicketId,
    userId,
  });
  if (!detail) throw new SharedTicketNotFoundError();
  return toSharedTicketDetail(detail, userId);
}

async function toSharedTicketDetail(
  detail: NonNullable<
    Awaited<ReturnType<typeof repository.findSharedTicketDetail>>
  >,
  userId: number,
) {
  const currentMemberIds = new Set(detail.currentMemberIds);
  const ticketByUserId = new Map(
    detail.tickets.map((ticket) => [ticket.userId, ticket]),
  );

  const stickerUrls = await loadStickerUrls(
    detail.tickets.map((ticket) => toStoredDesign(ticket.design)),
  );

  const slots = await Promise.all(
    detail.invitees.map(async (invitee) => {
      const ticket = ticketByUserId.get(invitee.userId);
      const design = ticket ? toStoredDesign(ticket.design) : null;
      return {
        userId: invitee.userId,
        name: invitee.nickname,
        status: ticket ? SLOT_STATUS_COMPLETED : SLOT_STATUS_EMPTY,
        isCurrentMember: currentMemberIds.has(invitee.userId),
        ticket: ticket
          ? {
              ticketId: ticket.ticketId,
              photos: await toPhotoResponses(ticket.photos),
              memo: ticket.memo,
              design,
              stickerImages: stickerImagesFor(design, stickerUrls),
              createdAt: ticket.createdAt.toISOString(),
            }
          : null,
      };
    }),
  );

  return {
    sharedTicketId: detail.sharedTicketId,
    groupId: detail.groupId,
    groupName: detail.groupName,
    ticketDate: detail.ticketDate,
    title: detail.title,
    font: detail.font,
    creatorId: detail.creatorId,
    canEdit: canEditSharedTicket(detail, userId),
    createdAt: detail.createdAt.toISOString(),
    slots,
  };
}

export const replaceSharedTicketInvitees = async (
  userId: number,
  sharedTicketId: number,
  inviteeIds: number[],
) => {
  const detail = await repository.replaceInvitees(
    { sharedTicketId, userId },
    inviteeIds,
    (state) => {
      if (!state.currentMemberIds.has(userId))
        throw new SharedTicketNotFoundError();
      if (!canEditSharedTicket(state, userId))
        throw new NotSharedTicketEditorError();
      if (
        state.currentMemberIds.has(state.creatorId) &&
        !inviteeIds.includes(state.creatorId)
      ) {
        throw new CreatorInviteeRequiredError();
      }
      if (inviteeIds.some((id) => !state.currentMemberIds.has(id))) {
        throw new InvalidInviteeError();
      }
    },
  );
  if (!detail) throw new SharedTicketNotFoundError();
  return toSharedTicketDetail(detail, userId);
};

export const createSharedTicket = async (
  cookieHeader: string | undefined,
  groupId: number,
  input: CreateSharedTicketRequest,
) => {
  const userId = getRequesterId(cookieHeader);
  if (input.ticketDate > todayInKst()) throw new InvalidTicketDateError();

  const inviteeIds = [
    userId,
    ...input.inviteeIds.filter((inviteeId) => inviteeId !== userId),
  ];
  const result = await repository.createSharedTicket({
    groupId,
    userId,
    ticketDate: input.ticketDate,
    title: input.title,
    font: input.font ?? null,
    inviteeIds,
  });
  if (result.status === "group_not_found") throw new GroupNotFoundError();
  if (result.status === "invalid_invitee") throw new InvalidInviteeError();
  if (result.status === "date_taken") throw new SharedTicketDateTakenError();

  return buildSharedTicketDetail(result.sharedTicketId, userId);
};

export const issueTicket = async (
  cookieHeader: string | undefined,
  sharedTicketId: number,
  input: IssueTicketRequest,
) => {
  const userId = getRequesterId(cookieHeader);
  const access = await repository.checkPhotoUploadAccess({
    sharedTicketId,
    userId,
  });
  if (access.status === "shared_ticket_not_found") {
    throw new SharedTicketNotFoundError();
  }
  if (access.status === "not_invited") throw new NotInvitedError();
  if (access.status === "ticket_already_completed") {
    throw new TicketAlreadyCompletedError();
  }

  const design = ticketDesignSchema.safeParse(input.design);
  if (!design.success) throw new InvalidDesignError();

  // 사진 업로드 API가 만든 키(tickets/{공동 티켓}/{본인}/...)만 받는다. 남의 슬롯 사진을 가져다 쓰지 못하게 한다.
  const prefix = `tickets/${sharedTicketId}/${userId}/`;
  if (input.photoKeys.some((photoKey) => !photoKey.startsWith(prefix))) {
    throw new InvalidPhotoKeyError();
  }
  const exists = await Promise.all(input.photoKeys.map(photoObjectExists));
  if (exists.includes(false)) throw new InvalidPhotoKeyError();
  await requireStickerPermissions(
    userId,
    design.data.stickers?.map(({ stickerId }) => stickerId) ?? [],
  );

  const result = await repository.createIssuedTicket({
    sharedTicketId,
    userId,
    photoKeys: input.photoKeys,
    memo: input.memo,
    design: design.data,
  });
  if (result.status === "shared_ticket_not_found") {
    throw new SharedTicketNotFoundError();
  }
  if (result.status === "not_invited") throw new NotInvitedError();
  if (result.status === "ticket_already_completed") {
    throw new TicketAlreadyCompletedError();
  }

  return {
    ticketId: result.ticketId,
    sharedTicketId,
    status: SLOT_STATUS_COMPLETED,
    photos: await toPhotoResponses(
      input.photoKeys.map((photoKey, index) => ({
        photoKey,
        sortOrder: index + 1,
      })),
    ),
    memo: input.memo,
    design: design.data,
    stickerImages: stickerImagesFor(
      design.data,
      await loadStickerUrls([design.data]),
    ),
    createdAt: result.createdAt.toISOString(),
  };
};

// 공동 티켓 목록. 초대받지 않은 공동 티켓도 그룹의 현재 멤버면 볼 수 있다 (API 명세)
export const getGroupSharedTicketList = async (
  cookieHeader: string | undefined,
  groupId: number,
  month: string | undefined,
): Promise<SharedTicketListResponse> => {
  const userId = getRequesterId(cookieHeader);
  const rows = await repository.findGroupSharedTickets({
    groupId,
    userId,
    month,
  });
  if (!rows) throw new GroupNotFoundError();

  const sharedTickets = await Promise.all(
    rows.map(async (row): Promise<SharedTicketSummary> => {
      const isInvited = row.inviteeIds.includes(userId);
      return {
        sharedTicketId: row.sharedTicketId,
        ticketDate: row.ticketDate,
        title: row.title,
        creatorId: row.creatorId,
        slotCount: row.inviteeIds.length,
        completedCount: row.completedUserIds.length,
        isInvited,
        myStatus: isInvited
          ? row.completedUserIds.includes(userId)
            ? SLOT_STATUS_COMPLETED
            : SLOT_STATUS_EMPTY
          : null,
        // 사진 링크는 열람 권한(그룹 현재 멤버)을 확인한 뒤에만 발급한다
        coverPhotoUrl: row.coverPhotoKey
          ? await createPhotoViewUrl(row.coverPhotoKey)
          : null,
      };
    }),
  );
  return { sharedTickets };
};

// 초대자 제외. 이미 개인 티켓을 저장한 사람도 제외할 수 있고, 그 티켓은 연결만 끊겨 본인 보관함에 남는다 (11/18 결정)
export const removeSharedTicketInvitee = async (
  cookieHeader: string | undefined,
  sharedTicketId: number,
  inviteeUserId: number,
) => {
  const userId = getRequesterId(cookieHeader);
  const detail = await repository.findSharedTicketDetail({
    sharedTicketId,
    userId,
  });
  if (!detail) throw new SharedTicketNotFoundError();
  if (!canEditSharedTicket(detail, userId)) {
    throw new NotSharedTicketEditorError();
  }

  if (
    inviteeUserId === detail.creatorId &&
    detail.currentMemberIds.includes(inviteeUserId)
  ) {
    throw new CreatorInviteeRequiredError();
  }

  const result = await repository.removeInvitee({
    sharedTicketId,
    inviteeUserId,
  });
  if (result.status === "invitee_not_found") throw new InviteeNotFoundError();

  return buildSharedTicketDetail(sharedTicketId, userId);
};

export const deletePersonalTicket = async (
  cookieHeader: string | undefined,
  ticketId: number,
) => {
  const requesterId = getRequesterId(cookieHeader);
  const ticket = await repository.findActivePersonalTicket(ticketId);
  if (!ticket) return "not_found";

  if (ticket.userId !== requesterId) {
    const canView =
      ticket.sharedTicketId !== null &&
      (await canViewPersonalTicketInSharedTicket(
        ticket.sharedTicketId,
        ticketId,
        requesterId,
      ));
    return canView ? "not_owner" : "not_found";
  }

  const count = await repository.softDeleteOwnedPersonalTicket(
    ticketId,
    requesterId,
  );
  return count === 1 ? "deleted" : "not_found";
};
