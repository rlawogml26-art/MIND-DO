import { inviteTokenFromPath } from "../lib/invite-link";

// 카톡 등에서 https://memore.site/invite/{토큰} 을 누르면 안드로이드가 이 앱을 연다 (app.json intentFilters).
// 앱에는 /invite 화면이 없으므로 첫 화면으로 보내고 토큰만 넘긴다. 초대 화면은 index.tsx가 연다
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  try {
    const token = inviteTokenFromPath(
      new URL(path, "https://memore.site").pathname,
    );
    if (token) return `/?invite=${encodeURIComponent(token)}`;
  } catch {
    // 주소 형식이 아니면 그대로 둔다
  }
  return path;
}
