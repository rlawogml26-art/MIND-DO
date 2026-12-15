import {
  SLOT_STATUS_COMPLETED,
  type MyTicket,
  type SharedTicketSummary,
  type TicketTextValues,
} from "@mind-do/shared";
import {
  getGroupSharedTickets,
  getMyGroups,
  getSharedTicketDetail,
} from "./api";

type ArchiveText = { ticketId: number; values: TicketTextValues };
type CacheEntry = {
  title: string | null;
  slotCount: number;
  result: Promise<ArchiveText | undefined>;
};

// 세션마다 Map을 교체해 로그아웃 전에 시작한 요청을 새 세션과 분리한다.
let cache = new Map<number, CacheEntry>();

export function clearArchiveTextCache() {
  cache = new Map();
}

async function readText(
  summary: SharedTicketSummary,
  owned: Set<number>,
  session: Map<number, CacheEntry>,
) {
  const { sharedTicketId, title, slotCount } = summary;
  const previous = session.get(sharedTicketId);
  if (
    previous &&
    previous.title === title &&
    previous.slotCount === slotCount
  ) {
    const cached = await previous.result;
    if (cached && owned.has(cached.ticketId)) return cached;
    if (cache !== session) return;
  }

  // 응답 전체(사진 링크·메모)는 보관하지 않고, 진행 중인 요청도 함께 재사용한다.
  const result = getSharedTicketDetail(sharedTicketId).then((detail) => {
    const ticket = detail.slots.find(
      (slot) => slot.ticket && owned.has(slot.ticket.ticketId),
    )?.ticket;
    if (!ticket) return;
    return {
      ticketId: ticket.ticketId,
      values: {
        title: detail.title,
        date: detail.ticketDate,
        groupName: detail.groupName,
        participants: detail.slots.map((slot) => slot.name),
      },
    };
  });
  session.set(sharedTicketId, { title, slotCount, result });
  try {
    const text = await result;
    if (!text && session.get(sharedTicketId)?.result === result)
      session.delete(sharedTicketId);
    return text;
  } catch (error) {
    if (session.get(sharedTicketId)?.result === result)
      session.delete(sharedTicketId);
    throw error;
  }
}

export async function loadArchiveTexts(
  tickets: MyTicket[],
  month: string | undefined,
  active: () => boolean,
  onText: (text: ArchiveText) => void,
  onError: () => void,
) {
  const session = cache;
  const current = () => active() && session === cache;
  const owned = new Set(tickets.map((ticket) => ticket.ticketId));
  const dates = new Set(tickets.map((ticket) => ticket.visitDate));
  const failed = () => {
    if (current()) onError();
  };
  async function loadGroup(groupId: number) {
    const { sharedTickets } = await getGroupSharedTickets(groupId, month);
    if (!current()) return;
    const visible = sharedTickets.filter(
      (item) =>
        item.myStatus === SLOT_STATUS_COMPLETED && dates.has(item.ticketDate),
    );
    await Promise.all(
      visible.map((item) =>
        readText(item, owned, session).then((text) => {
          if (text && current()) onText(text);
        }, failed),
      ),
    );
  }

  // 그룹 소속과 내 슬롯 상태를 다시 확인한 뒤에만 캐시를 사용한다.
  const result = await getMyGroups().catch(failed);
  if (!result || !current()) return;
  await Promise.all(
    result.groups.map(({ groupId }) => loadGroup(groupId).catch(failed)),
  );
}
