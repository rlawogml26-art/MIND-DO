// 초대 링크({INVITE_BASE_URL}/invite/{토큰})의 경로에서 토큰을 꺼낸다.
// 붙여넣기 참여와 링크로 앱이 열릴 때(+native-intent) 같은 규칙을 쓴다
export function inviteTokenFromPath(pathname: string): string | null {
  const match = /^\/invite\/([^/]+)\/?$/.exec(pathname);
  if (!match) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return null;
  }
}
