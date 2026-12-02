import {
  GetObjectCommand,
  HeadObjectCommand,
  S3Client,
  S3ServiceException,
} from "@aws-sdk/client-s3";
import {
  PHOTO_CONTENT_TYPES,
  VIP_AI_REGENERATION_DAILY_LIMIT,
  PHOTO_UPLOAD_MIN_SIZE_BYTES,
  PHOTO_UPLOAD_MAX_SIZE_BYTES,
} from "@mind-do/shared";
import type { Prisma } from "../../generated/prisma/client.js";
import { getPrismaClient } from "../../lib/prisma.js";
import { aiDraftsConfig } from "./ai-drafts.config.js";

const s3Client = new S3Client({ region: aiDraftsConfig.region });

export type AiDraftAccessStatus =
  | "allowed"
  | "shared_ticket_not_found"
  | "not_invited"
  | "ticket_already_completed";

export async function checkAiDraftAccess(
  sharedTicketId: number,
  userId: number,
): Promise<AiDraftAccessStatus> {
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

  if (!sharedTicket) return "shared_ticket_not_found";
  if (sharedTicket.invitees.length === 0) return "not_invited";
  if (sharedTicket.tickets.length > 0) return "ticket_already_completed";
  return "allowed";
}

export async function verifyPhotoObject(photoKey: string): Promise<boolean> {
  try {
    const head = await s3Client.send(
      new HeadObjectCommand({
        Bucket: aiDraftsConfig.bucketName,
        Key: photoKey,
      }),
    );
    if (
      !isPhotoContentType(head.ContentType) ||
      !isValidSize(head.ContentLength)
    ) {
      return false;
    }
    return true;
  } catch (error: unknown) {
    if (isMissingS3Object(error)) return false;
    throw error;
  }
}

export async function readPhotoObject(
  photoKey: string,
): Promise<Buffer | undefined> {
  try {
    const object = await s3Client.send(
      new GetObjectCommand({
        Bucket: aiDraftsConfig.bucketName,
        Key: photoKey,
      }),
    );
    if (
      !object.Body ||
      !isPhotoContentType(object.ContentType) ||
      !isValidSize(object.ContentLength)
    ) {
      return undefined;
    }
    const bytes = await object.Body.transformToByteArray();
    if (
      !isValidSize(bytes.byteLength) ||
      bytes.byteLength !== object.ContentLength
    ) {
      return undefined;
    }
    return Buffer.from(bytes);
  } catch (error: unknown) {
    if (isMissingS3Object(error)) return undefined;
    throw error;
  }
}

function regenerationKey(userId: number, groupId: number, now: Date) {
  const kstDate = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return { userId, groupId, usageDate: new Date(`${kstDate}T00:00:00Z`) };
}

async function getRegenerationState(
  db: Prisma.TransactionClient,
  sharedTicketId: number,
  userId: number,
) {
  const slot = await db.sharedTicketInvitee.findFirst({
    where: {
      sharedTicketId,
      userId,
      sharedTicket: {
        group: { deletedAt: null, members: { some: { userId, leftAt: null } } },
        tickets: { none: { userId, status: "COMPLETED", deletedAt: null } },
      },
    },
    select: { aiDraftCount: true, sharedTicket: { select: { groupId: true } } },
  });
  if (!slot) return { status: "unavailable" } as const;

  const now = new Date();
  // 후속 Issue #152: VIP 확인을 구독 서비스의 공통 함수로 옮긴다.
  const subscription = await db.subscription.findFirst({
    where: { userId, startedAt: { lte: now }, expiresAt: { gt: now } },
    select: { id: true },
  });
  if (!subscription) return { status: "not_vip" } as const;

  const key = regenerationKey(userId, slot.sharedTicket.groupId, now);
  const usage = await db.aiRegenerationUsage.findUnique({
    where: { userId_groupId_usageDate: key },
    select: { count: true },
  });
  return {
    status: "vip",
    key,
    hasDraft: slot.aiDraftCount > 0,
    remaining: Math.max(
      0,
      VIP_AI_REGENERATION_DAILY_LIMIT - (usage?.count ?? 0),
    ),
  } as const;
}

export const readAiRegenerationState = (
  sharedTicketId: number,
  userId: number,
) => getRegenerationState(getPrismaClient(), sharedTicketId, userId);

export const completeAiRegeneration = (
  sharedTicketId: number,
  userId: number,
) =>
  getPrismaClient().$transaction(async (transaction) => {
    // 여러 API 컨테이너에서 같은 사용자의 일일 한도를 동시에 차감하지 않도록 잠근다.
    await transaction.$queryRaw`SELECT id FROM users WHERE id = ${userId} FOR UPDATE`;
    const state = await getRegenerationState(
      transaction,
      sharedTicketId,
      userId,
    );
    if (state.status !== "vip" || !state.hasDraft || state.remaining === 0)
      return state;

    const updated = await transaction.sharedTicketInvitee.updateMany({
      where: {
        sharedTicketId,
        userId,
        aiDraftCount: { gt: 0 },
        sharedTicket: {
          group: {
            deletedAt: null,
            members: { some: { userId, leftAt: null } },
          },
          tickets: { none: { userId, status: "COMPLETED", deletedAt: null } },
        },
      },
      data: { aiDraftCount: { increment: 1 } },
    });
    if (updated.count !== 1) return { status: "unavailable" } as const;
    await transaction.aiRegenerationUsage.upsert({
      where: { userId_groupId_usageDate: state.key },
      create: { ...state.key, count: 1 },
      update: { count: { increment: 1 } },
    });
    return { status: "completed", remaining: state.remaining - 1 } as const;
  });

export async function reserveAiDraft(
  sharedTicketId: number,
  userId: number,
): Promise<boolean> {
  const result = await getPrismaClient().sharedTicketInvitee.updateMany({
    where: {
      sharedTicketId,
      userId,
      aiDraftCount: 0,
      sharedTicket: {
        is: {
          group: {
            is: {
              deletedAt: null,
              members: { some: { userId, leftAt: null } },
            },
          },
          tickets: {
            none: { userId, status: "COMPLETED", deletedAt: null },
          },
        },
      },
    },
    data: { aiDraftCount: { increment: 1 } },
  });
  return result.count === 1;
}

export async function saveAiDraftResult(
  sharedTicketId: number,
  userId: number,
  result: Prisma.InputJsonValue,
): Promise<void> {
  await getPrismaClient().sharedTicketInvitee.updateMany({
    where: { sharedTicketId, userId, aiDraftCount: { gt: 0 } },
    data: { aiDraftResult: result },
  });
}

export async function findAiDraftResult(
  sharedTicketId: number,
  userId: number,
): Promise<unknown> {
  const slot = await getPrismaClient().sharedTicketInvitee.findFirst({
    where: { sharedTicketId, userId, aiDraftCount: { gt: 0 } },
    select: { aiDraftResult: true },
  });
  return slot?.aiDraftResult ?? null;
}

export async function releaseAiDraft(
  sharedTicketId: number,
  userId: number,
): Promise<void> {
  await getPrismaClient().sharedTicketInvitee.updateMany({
    where: { sharedTicketId, userId, aiDraftCount: 1 },
    data: { aiDraftCount: { decrement: 1 } },
  });
}

function isPhotoContentType(
  value: string | undefined,
): value is (typeof PHOTO_CONTENT_TYPES)[number] {
  return PHOTO_CONTENT_TYPES.some((contentType) => contentType === value);
}

function isValidSize(value: number | undefined): value is number {
  return (
    value !== undefined &&
    value >= PHOTO_UPLOAD_MIN_SIZE_BYTES &&
    value <= PHOTO_UPLOAD_MAX_SIZE_BYTES
  );
}

function isMissingS3Object(error: unknown): boolean {
  return (
    error instanceof S3ServiceException &&
    (error.name === "NoSuchKey" ||
      error.name === "NotFound" ||
      error.$metadata.httpStatusCode === 404)
  );
}
