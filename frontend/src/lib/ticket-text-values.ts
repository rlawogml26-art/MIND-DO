import type {
  SharedTicketDetailResponse,
  TicketTextValues,
} from "@mind-do/shared";

// 공동 쪽 글자 값. 티켓을 그리는 모든 화면이 같은 값(글꼴 포함)을 쓰도록 한 곳에서 만든다
export function sharedTicketTextValues(
  detail: SharedTicketDetailResponse,
): TicketTextValues {
  return {
    title: detail.title,
    font: detail.font,
    date: detail.ticketDate,
    groupName: detail.groupName,
    participants: detail.slots.map((slot) => slot.name),
  };
}
