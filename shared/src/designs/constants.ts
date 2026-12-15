// 티켓 디자인 파일 형식의 고정 값 (AGENTS.md "티켓 디자인").
// 앱·서버·피그마 플러그인이 같은 값을 써야 해서 여기 한 곳에만 둔다.

// 카테고리 (임시값 4개, 11/16). 늘리면 여기와 디자인 폴더를 같이 추가한다
export const DESIGN_CATEGORIES = [
  "ticket",
  "polaroid",
  "four_cut",
  "film",
] as const;

// 피그마 페이지 이름 → 카테고리 (플러그인이 페이지 이름으로 카테고리를 채운다)
export const DESIGN_CATEGORY_PAGE_NAMES: Record<
  (typeof DESIGN_CATEGORIES)[number],
  string
> = {
  ticket: "티켓",
  polaroid: "폴라로이드",
  four_cut: "인생네컷",
  film: "필름",
};

// 방향 (11/18). 티켓 한 장 = 공동 쪽 + 개인 쪽 (2.5:1).
// 세로형은 위 1600이 개인 쪽, 아래 400이 공동 쪽이다
export const DESIGN_ORIENTATIONS = ["horizontal", "vertical"] as const;
export type DesignOrientation = (typeof DESIGN_ORIENTATIONS)[number];

type LayoutRect = { x: number; y: number; w: number; h: number };
// 방향별 배치: 티켓 전체 크기, 그 안의 공동 쪽·개인 쪽 자리, 절취선 양 끝의 홈 가운데.
// 디자인 파일의 칸 좌표는 공동 쪽·개인 쪽 각자의 왼쪽 위가 기준이다
export const DESIGN_LAYOUTS: Record<
  DesignOrientation,
  {
    ticket: { w: number; h: number };
    stub: LayoutRect;
    body: LayoutRect;
    notches: [{ x: number; y: number }, { x: number; y: number }];
  }
> = {
  horizontal: {
    ticket: { w: 2000, h: 800 },
    stub: { x: 0, y: 0, w: 400, h: 800 },
    body: { x: 400, y: 0, w: 1600, h: 800 },
    notches: [
      { x: 400, y: 0 },
      { x: 400, y: 800 },
    ],
  },
  vertical: {
    ticket: { w: 800, h: 2000 },
    stub: { x: 0, y: 1600, w: 800, h: 400 },
    body: { x: 0, y: 0, w: 800, h: 1600 },
    notches: [
      { x: 0, y: 1600 },
      { x: 800, y: 1600 },
    ],
  },
};

// 사진 수별 판
export const DESIGN_PHOTO_COUNTS = ["1", "2", "3", "4"] as const;

// 글꼴 id → 피그마 글꼴 이름 (플러그인이 이 이름으로 id를 찾는다).
// 위 4개는 기기 기본 글꼴로 그리는 예전 임시값(11/16)이고, 아래 6개는 앱에 글꼴 파일을 넣은 글꼴이다 (12/2 확정,
// 상업적 사용 가능, 라이선스는 frontend/assets/fonts/LICENSES.md). 이미 저장된 값이 깨지지 않게 지우지 않고 늘리기만 한다
export const DESIGN_FONTS = {
  sans: "Noto Sans KR",
  serif: "Noto Serif KR",
  script: "Nanum Pen Script",
  display: "Black Han Sans",
  paperlogy: "Paperlogy",
  chai_hwaljjak: "Chai Hwaljjak TTF",
  incheon_himchan: "iceHimchan",
  tteokbokki: "Hakgyoansim TTeokbokki B",
  ownglyph_daisy: "Ownglyph daisy",
  ownglyph_okticon: "Ownglyph okticon",
} as const;
export const DESIGN_FONT_IDS = Object.keys(DESIGN_FONTS) as [
  keyof typeof DESIGN_FONTS,
  ...(keyof typeof DESIGN_FONTS)[],
];
export type DesignFontId = keyof typeof DESIGN_FONTS;

// 화면에 보여 줄 글꼴 이름
export const DESIGN_FONT_LABELS: Record<DesignFontId, string> = {
  sans: "고딕",
  serif: "명조",
  script: "손글씨",
  display: "제목",
  paperlogy: "페이퍼로지",
  chai_hwaljjak: "차이 활짝체",
  incheon_himchan: "인천교육힘찬",
  tteokbokki: "학교안심 떡볶이",
  ownglyph_daisy: "온글잎 데이지",
  ownglyph_okticon: "온글잎 오케이티콘",
};

// 사용자가 꾸미기에서 고를 수 있는 메모 글꼴. script·display는 글꼴 파일이 없어 기기 기본 고딕으로
// 그려지므로 고를 수 없게 뺀다 (디자이너가 예전에 쓴 디자인은 그대로 그린다).
// serif(명조)도 뺀다 (12/15): 안드로이드에 한글 명조가 없어 한글은 고딕, 숫자·영어만 명조로 섞여 그려진다.
// 이미 명조로 저장된 티켓은 지금처럼 그린다
export const MEMO_FONT_IDS = [
  "sans",
  "paperlogy",
  "chai_hwaljjak",
  "incheon_himchan",
  "tteokbokki",
  "ownglyph_daisy",
  "ownglyph_okticon",
] as const satisfies readonly DesignFontId[];

// 뒷면 메모 글자 크기 범위 (캔버스 px). 디자이너가 정하는 값과 사용자가 꾸미기에서 바꾸는 값이 같은 범위를 쓴다
export const DESIGN_MEMO_SIZE_MIN = 16;
export const DESIGN_MEMO_SIZE_MAX = 120;

// 꾸미기 화면의 뒷면 메모 서식 범위 (12/2, 꾸미기 화면 #190의 조절 막대와 같은 값).
// 크기·자간·외곽선 두께는 편집기 단위(기준 글자 크기 14)이고, 렌더러는 디자이너 메모 크기에 비례해 바꿔 그린다
export const MEMO_STYLE_BASE_SIZE = 14;
export const MEMO_STYLE_LIMITS = {
  size: { min: 8, max: 32 },
  letterSpacing: { min: 0, max: 5 },
  lineSpacing: { min: 1, max: 2.5 },
  outlineWidth: { min: 0, max: 4 },
} as const;

// 글자 칸에 넣는 값. static이면 디자인에 적힌 고정 문구.
// participants는 공동 티켓 초대자 이름 목록 (초대자를 고르면 자동으로 채워짐)
export const DESIGN_TEXT_BINDS = [
  "title",
  "date",
  "groupName",
  "participants",
  "static",
] as const;

// 공동 쪽에 꼭 있어야 하는 글자 칸 수 (요구사항: 공동 필수 정보는 날짜·그룹명·참여자, 제목은 선택)
export const DESIGN_STUB_TEXT_COUNTS: Record<
  Exclude<(typeof DESIGN_TEXT_BINDS)[number], "static">,
  { min: number; max: number }
> = {
  date: { min: 1, max: 1 },
  groupName: { min: 1, max: 1 },
  participants: { min: 1, max: 1 },
  title: { min: 0, max: 1 },
};

export const DESIGN_PHOTO_SHAPES = ["rect", "ellipse", "polygon"] as const;
