import { Prisma } from "../../generated/prisma/client.js";
import { getPrismaClient } from "../../lib/prisma.js";

const ownedTicketSelect = {
  id: true,
  visitDate: true,
  memo: true,
  design: true,
  images: {
    orderBy: { sortOrder: "asc" },
    select: { s3Key: true, sortOrder: true },
  },
} satisfies Prisma.TicketSelect;

type OwnedTicketRow = Prisma.TicketGetPayload<{
  select: typeof ownedTicketSelect;
}>;

const toOwnedTicket = (ticket: OwnedTicketRow) => ({
  ticketId: ticket.id,
  visitDate: toDateOnly(ticket.visitDate),
  memo: ticket.memo,
  design: ticket.design,
  photos: ticket.images.map(({ s3Key, sortOrder }) => ({
    photoKey: s3Key,
    sortOrder,
  })),
});

export async function findOwnedCompletedTickets(userId: number) {
  const tickets = await getPrismaClient().ticket.findMany({
    where: { userId, status: "COMPLETED", deletedAt: null },
    orderBy: [{ visitDate: "desc" }, { id: "desc" }],
    select: ownedTicketSelect,
  });
  return tickets.map(toOwnedTicket);
}

export async function findOwnedCompletedTicket(
  userId: number,
  ticketId: number,
) {
  const ticket = await getPrismaClient().ticket.findFirst({
    where: { id: ticketId, userId, status: "COMPLETED", deletedAt: null },
    select: { ...ownedTicketSelect, completedAt: true },
  });
  return ticket
    ? { ...toOwnedTicket(ticket), completedAt: ticket.completedAt }
    : null;
}

type CheckPhotoUploadAccessInput = {
  sharedTicketId: number;
  userId: number;
};

export const checkPhotoUploadAccess = async ({
  sharedTicketId,
  userId,
}: CheckPhotoUploadAccessInput) => {
  const sharedTicket = await getPrismaClient().sharedTicket.findFirst({
    where: {
      id: sharedTicketId,
      group: {
        deletedAt: null,
        members: { some: { userId, leftAt: null } },
      },
    },
    select: {
      invitees: {
        where: { userId },
        select: { id: true },
      },
      tickets: {
        where: { userId, status: "COMPLETED", deletedAt: null },
        select: { id: true },
      },
    },
  });

  if (!sharedTicket) return { status: "shared_ticket_not_found" as const };
  if (sharedTicket.invitees.length === 0) {
    return { status: "not_invited" as const };
  }
  if (sharedTicket.tickets.length > 0) {
    return { status: "ticket_already_completed" as const };
  }
  return { status: "allowed" as const };
};

const toDateOnly = (date: Date) => date.toISOString().slice(0, 10);
const fromDateOnly = (value: string) => new Date(`${value}T00:00:00.000Z`);

const isUniqueViolation = (error: unknown) =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

type CreateSharedTicketInput = {
  groupId: number;
  userId: number;
  ticketDate: string;
  title: string | null;
  font: string | null;
  // 생성자가 맨 앞. 이 순서대로 행을 넣어 슬롯 순서(생성자 → 초대 순서)가 된다.
  inviteeIds: number[];
};

export const createSharedTicket = async ({
  groupId,
  userId,
  ticketDate,
  title,
  font,
  inviteeIds,
}: CreateSharedTicketInput) => {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      const group = await transaction.group.findFirst({
        where: {
          id: groupId,
          deletedAt: null,
          members: { some: { userId, leftAt: null } },
        },
        select: { name: true },
      });
      if (!group) return { status: "group_not_found" as const };

      const members = await transaction.groupMember.findMany({
        where: { groupId, leftAt: null, userId: { in: inviteeIds } },
        select: { userId: true, user: { select: { nickname: true } } },
      });
      if (members.length !== inviteeIds.length) {
        return { status: "invalid_invitee" as const };
      }
      const nicknameByUserId = new Map(
        members.map((member) => [member.userId, member.user.nickname]),
      );

      const sharedTicket = await transaction.sharedTicket.create({
        data: {
          groupId,
          ticketDate: fromDateOnly(ticketDate),
          title,
          font,
          groupName: group.name,
          creatorId: userId,
        },
        select: { id: true },
      });
      for (const inviteeId of inviteeIds) {
        await transaction.sharedTicketInvitee.create({
          data: {
            sharedTicketId: sharedTicket.id,
            userId: inviteeId,
            nickname: nicknameByUserId.get(inviteeId) ?? "",
          },
        });
      }
      return { status: "created" as const, sharedTicketId: sharedTicket.id };
    });
  } catch (error: unknown) {
    // 같은 그룹·같은 날짜를 두 사람이 동시에 만들면 늦은 쪽이 고유 키에 걸린다.
    if (isUniqueViolation(error)) return { status: "date_taken" as const };
    throw error;
  }
};

type FindSharedTicketDetailInput = {
  sharedTicketId: number;
  userId: number;
};

// 요청자가 그 그룹의 현재 멤버일 때만 찾는다. 초대자가 아니어도 볼 수 있다.
export const findSharedTicketDetail = async (
  { sharedTicketId, userId }: FindSharedTicketDetailInput,
  client: Prisma.TransactionClient = getPrismaClient(),
) => {
  const sharedTicket = await client.sharedTicket.findFirst({
    where: {
      id: sharedTicketId,
      group: {
        deletedAt: null,
        members: { some: { userId, leftAt: null } },
      },
    },
    select: {
      id: true,
      groupId: true,
      groupName: true,
      ticketDate: true,
      title: true,
      font: true,
      creatorId: true,
      createdAt: true,
      group: {
        select: {
          leaderId: true,
          members: { where: { leftAt: null }, select: { userId: true } },
        },
      },
      invitees: {
        orderBy: { id: "asc" },
        select: { userId: true, nickname: true },
      },
      tickets: {
        where: { status: "COMPLETED", deletedAt: null },
        select: {
          id: true,
          userId: true,
          memo: true,
          design: true,
          createdAt: true,
          images: {
            orderBy: { sortOrder: "asc" },
            select: { s3Key: true, sortOrder: true },
          },
        },
      },
    },
  });
  if (!sharedTicket) return null;

  return {
    sharedTicketId: sharedTicket.id,
    groupId: sharedTicket.groupId,
    groupName: sharedTicket.groupName,
    ticketDate: toDateOnly(sharedTicket.ticketDate),
    title: sharedTicket.title,
    font: sharedTicket.font,
    creatorId: sharedTicket.creatorId,
    createdAt: sharedTicket.createdAt,
    leaderId: sharedTicket.group.leaderId,
    currentMemberIds: sharedTicket.group.members.map((member) => member.userId),
    invitees: sharedTicket.invitees,
    tickets: sharedTicket.tickets.map((ticket) => ({
      ticketId: ticket.id,
      userId: ticket.userId,
      memo: ticket.memo,
      design: ticket.design,
      createdAt: ticket.createdAt,
      photos: ticket.images.map((image) => ({
        photoKey: image.s3Key,
        sortOrder: image.sortOrder,
      })),
    })),
  };
};

type CreateIssuedTicketInput = {
  sharedTicketId: number;
  userId: number;
  photoKeys: string[];
  memo: string | null;
  design: Prisma.InputJsonValue;
};

export const createIssuedTicket = async ({
  sharedTicketId,
  userId,
  photoKeys,
  memo,
  design,
}: CreateIssuedTicketInput) => {
  try {
    return await getPrismaClient().$transaction(async (transaction) => {
      const sharedTicket = await transaction.sharedTicket.findUnique({
        where: { id: sharedTicketId },
        select: { ticketDate: true },
      });
      if (!sharedTicket) return { status: "shared_ticket_not_found" as const };

      // 초대자 제외(removeInvitee)와 같은 행을 잠가 순서를 정한다. 제외가 먼저 끝났으면 슬롯이 없어 저장을 막고,
      // 저장이 먼저 끝났으면 제외할 때 이 티켓의 연결도 함께 끊긴다
      const invitees = await transaction.$queryRaw<Array<{ id: number }>>`
        SELECT id FROM shared_ticket_invitees
        WHERE shared_ticket_id = ${sharedTicketId} AND user_id = ${userId}
        FOR UPDATE
      `;
      if (invitees.length === 0) return { status: "not_invited" as const };

      const ticket = await transaction.ticket.create({
        data: {
          userId,
          sharedTicketId,
          visitDate: sharedTicket.ticketDate,
          memo,
          design,
          status: "COMPLETED",
          completedAt: new Date(),
          images: {
            create: photoKeys.map((photoKey, index) => ({
              s3Key: photoKey,
              sortOrder: index + 1,
            })),
          },
        },
        select: { id: true, createdAt: true },
      });
      return {
        status: "created" as const,
        ticketId: ticket.id,
        createdAt: ticket.createdAt,
      };
    });
  } catch (error: unknown) {
    // 같은 슬롯에 동시에 두 번 저장하면 (shared_ticket_id, user_id) 고유 키에 걸린다.
    if (isUniqueViolation(error)) {
      return { status: "ticket_already_completed" as const };
    }
    throw error;
  }
};

type FindGroupSharedTicketsInput = {
  groupId: number;
  userId: number;
  month?: string;
};

// 그룹의 공동 티켓 목록 (날짜 최신순). 요청자가 그룹의 현재 멤버가 아니면 null.
// 초대자·완성 티켓·대표 사진을 관계 조회로 한 번에 가져온다 (공동 티켓마다 따로 조회하지 않는다)
export const findGroupSharedTickets = async ({
  groupId,
  userId,
  month,
}: FindGroupSharedTicketsInput) => {
  const membership = await getPrismaClient().groupMember.findFirst({
    where: { groupId, userId, leftAt: null, group: { deletedAt: null } },
    select: { id: true },
  });
  if (!membership) return null;

  const monthRange = month
    ? {
        gte: fromDateOnly(`${month}-01`),
        lt: new Date(
          Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 1),
        ),
      }
    : undefined;

  const sharedTickets = await getPrismaClient().sharedTicket.findMany({
    where: { groupId, ...(monthRange ? { ticketDate: monthRange } : {}) },
    orderBy: [{ ticketDate: "desc" }],
    select: {
      id: true,
      ticketDate: true,
      title: true,
      creatorId: true,
      invitees: { select: { userId: true } },
      tickets: {
        where: { status: "COMPLETED", deletedAt: null },
        orderBy: { createdAt: "asc" },
        select: {
          userId: true,
          images: {
            orderBy: { sortOrder: "asc" },
            take: 1,
            select: { s3Key: true },
          },
        },
      },
    },
  });

  return sharedTickets.map((sharedTicket) => ({
    sharedTicketId: sharedTicket.id,
    ticketDate: toDateOnly(sharedTicket.ticketDate),
    title: sharedTicket.title,
    creatorId: sharedTicket.creatorId,
    inviteeIds: sharedTicket.invitees.map((invitee) => invitee.userId),
    completedUserIds: sharedTicket.tickets.map((ticket) => ticket.userId),
    coverPhotoKey: sharedTicket.tickets[0]?.images[0]?.s3Key ?? null,
  }));
};

type RemoveInviteeInput = {
  sharedTicketId: number;
  inviteeUserId: number;
};

const unlinkInvitees = async (
  transaction: Prisma.TransactionClient,
  sharedTicketId: number,
  userIds: number[],
) => {
  const where = { sharedTicketId, userId: { in: userIds } };
  // 소프트 삭제된 행도 연결을 끊어 재초대 후 발권할 때 고유 키 충돌을 피한다.
  await transaction.ticket.updateMany({
    where,
    data: { sharedTicketId: null },
  });
  await transaction.sharedTicketInvitee.deleteMany({ where });
};

export const replaceInvitees = async (
  { sharedTicketId, userId }: FindSharedTicketDetailInput,
  inviteeIds: number[],
  validate: (state: {
    creatorId: number;
    leaderId: number;
    currentMemberIds: ReadonlySet<number>;
  }) => void,
) => {
  const prisma = getPrismaClient();
  const ticket = await prisma.sharedTicket.findUnique({
    where: { id: sharedTicketId },
    select: { groupId: true, creatorId: true },
  });
  if (!ticket) return null;

  return prisma.$transaction(
    async (transaction) => {
      // 그룹 탈퇴·가입과 같은 그룹 행을 먼저 잠그고, 발권·제외와는 슬롯 행에서 순서를 맞춘다.
      const [group] = await transaction.$queryRaw<Array<{ leaderId: number }>>`
      SELECT leader_id AS leaderId FROM \`groups\`
      WHERE id = ${ticket.groupId} AND deleted_at IS NULL
      FOR UPDATE
    `;
      if (!group) return null;
      const members = await transaction.groupMember.findMany({
        where: { groupId: ticket.groupId, leftAt: null },
        select: { userId: true, user: { select: { nickname: true } } },
      });
      const nicknames = new Map(
        members.map(({ userId, user }) => [userId, user.nickname]),
      );
      validate({
        creatorId: ticket.creatorId,
        leaderId: Number(group.leaderId),
        currentMemberIds: new Set(nicknames.keys()),
      });

      const slots = await transaction.$queryRaw<Array<{ userId: number }>>`
      SELECT user_id AS userId FROM shared_ticket_invitees
      WHERE shared_ticket_id = ${sharedTicketId}
      FOR UPDATE
    `;
      const existing = new Set(slots.map((slot) => Number(slot.userId)));
      const requested = new Set(inviteeIds);
      const removed = [...existing].filter((id) => !requested.has(id));
      if (removed.length)
        await unlinkInvitees(transaction, sharedTicketId, removed);

      const added = inviteeIds.filter((id) => !existing.has(id));
      for (const id of added) {
        const nickname = nicknames.get(id);
        if (nickname === undefined)
          throw new Error("초대자의 이름을 찾을 수 없습니다.");
        await transaction.sharedTicketInvitee.create({
          data: { sharedTicketId, userId: id, nickname },
        });
      }
      return findSharedTicketDetail({ sharedTicketId, userId }, transaction);
    },
    { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
  );
};

// 초대자 제외. 슬롯(초대자 행)은 지우고, 그 사람의 개인 티켓은 공동 티켓 연결만 끊는다.
// 원본은 지우지 않으므로 본인 보관함에 그대로 남는다. 공동 티켓은 지우지 않는다.
export const removeInvitee = ({
  sharedTicketId,
  inviteeUserId,
}: RemoveInviteeInput) =>
  getPrismaClient().$transaction(async (transaction) => {
    const invitees = await transaction.$queryRaw<Array<{ id: number }>>`
      SELECT id FROM shared_ticket_invitees
      WHERE shared_ticket_id = ${sharedTicketId} AND user_id = ${inviteeUserId}
      FOR UPDATE
    `;
    const invitee = invitees[0];
    if (!invitee) return { status: "invitee_not_found" as const };

    await unlinkInvitees(transaction, sharedTicketId, [inviteeUserId]);
    return { status: "removed" as const };
  });

export const findActivePersonalTicket = (ticketId: number) =>
  getPrismaClient().ticket.findFirst({
    where: { id: ticketId, deletedAt: null },
    select: { userId: true, sharedTicketId: true },
  });

export const softDeleteOwnedPersonalTicket = (
  ticketId: number,
  userId: number,
) =>
  getPrismaClient().$executeRaw`
    UPDATE tickets
    SET deleted_at = CURRENT_TIMESTAMP(3), shared_ticket_id = NULL
    WHERE id = ${ticketId} AND user_id = ${userId} AND deleted_at IS NULL
  `;
