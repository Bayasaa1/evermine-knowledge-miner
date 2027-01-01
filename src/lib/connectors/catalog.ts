import { CONNECTOR_PRESETS, type ConnectorPresetId } from "./presets";

export const groups = [
  ["Google Workspace", "Google Workspace", "Google Workspace"],
  ["Microsoft 365", "Microsoft 365", "Microsoft 365"],
  ["Design & engineering", "Дизайн ба инженерчлэл", "디자인 및 엔지니어링"],
  ["Web & development", "Вэб ба хөгжүүлэлт", "웹 및 개발"],
  ["Team & automation", "Баг ба автоматжуулалт", "팀 및 자동화"],
  ["Custom connections", "Бусад холболт", "사용자 지정 연결"],
];

type Listing = [number, ConnectorPresetId, string, string, string, string, string];
// Each entry configures a transport. The remote server determines actual tools.
const entries: Listing[] = [
  [
    0,
    "drive_mcp",
    "Google Drive",
    "google-drive-2020",
    "List app files and create folders",
    "Аппын файл хайх, хавтас үүсгэх",
    "앱 파일 검색 및 폴더 생성",
  ],
  [
    0,
    "sheets_mcp",
    "Google Sheets",
    "sheets",
    "Update cells and format tables",
    "Нүд шинэчлэх, хүснэгт форматлах",
    "셀 업데이트 및 표 서식 설정",
  ],
  [
    0,
    "drive_mcp",
    "Google Docs",
    "docs",
    "Draft and edit documents",
    "Баримт үүсгэх, засах",
    "문서 작성 및 편집",
  ],
  [
    0,
    "generic_mcp",
    "Gmail",
    "google-gmail-2020",
    "Search mail and draft replies",
    "Имэйл хайх, хариу бэлтгэх",
    "메일 검색 및 답장 작성",
  ],
  [
    0,
    "generic_mcp",
    "Google Calendar",
    "google-calendar-2020",
    "Check availability and plan events",
    "Сул цаг харах, уулзалт товлох",
    "일정 확인 및 회의 예약",
  ],
  [
    0,
    "drive_mcp",
    "Google Slides",
    "slides",
    "Build and export presentations",
    "Танилцуулга үүсгэх, экспортлох",
    "프레젠테이션 작성 및 내보내기",
  ],
  [
    1,
    "office_mcp",
    "OneDrive",
    "microsoft-onedrive",
    "Find and organize Office files",
    "Office файл хайх, ангилах",
    "Office 파일 검색 및 정리",
  ],
  [
    1,
    "office_mcp",
    "Microsoft Excel",
    "excel",
    "Analyze data and update workbooks",
    "Өгөгдөл шинжлэх, хүснэгт засах",
    "데이터 분석 및 통합 문서 편집",
  ],
  [
    1,
    "office_mcp",
    "Microsoft Word",
    "word",
    "Write and revise reports",
    "Тайлан бичих, засах",
    "보고서 작성 및 수정",
  ],
  [
    1,
    "office_mcp",
    "PowerPoint",
    "ppt",
    "Create and edit slide decks",
    "Слайд үүсгэх, засах",
    "슬라이드 만들기 및 편집",
  ],
  [
    2,
    "figma_mcp",
    "Figma",
    "figma",
    "Inspect designs and components",
    "Дизайн, компонент шалгах",
    "디자인 및 구성 요소 확인",
  ],
  [
    2,
    "adobe_mcp",
    "Adobe Creative Cloud",
    "adobe-icon",
    "Work with Photoshop, Illustrator and PDF",
    "Photoshop, Illustrator, PDF ашиглах",
    "Photoshop, Illustrator 및 PDF 작업",
  ],
  [
    2,
    "autocad_mcp",
    "Autodesk AutoCAD",
    "cad",
    "Process DWG drawings and automate jobs",
    "DWG зураг боловсруулах, автоматжуулах",
    "DWG 도면 처리 및 자동화",
  ],
  [
    2,
    "adobe_mcp",
    "Adobe Photoshop",
    "adobe-photoshop",
    "Edit layers and export images",
    "Давхарга засах, зураг экспортлох",
    "레이어 편집 및 이미지 내보내기",
  ],
  [
    3,
    "github_linear_mcp",
    "GitHub",
    "github-icon",
    "Browse code and review pull requests",
    "Код үзэх, өөрчлөлт хянах",
    "코드 탐색 및 PR 검토",
  ],
  [
    3,
    "web_mcp",
    "Webflow",
    "webflow",
    "Manage CMS collections",
    "CMS цуглуулга удирдах",
    "CMS 컬렉션 관리",
  ],
  [
    3,
    "web_mcp",
    "WordPress",
    "wordpress-icon",
    "Edit posts and publish pages",
    "Нийтлэл засах, хуудас нийтлэх",
    "게시물 편집 및 페이지 게시",
  ],
  [
    3,
    "deploy_mcp",
    "Vercel",
    "vercel-icon",
    "Preview and deploy websites",
    "Сайт урьдчилан үзэх, нийтлэх",
    "사이트 미리보기 및 배포",
  ],
  [
    3,
    "deploy_mcp",
    "Netlify",
    "netlify-icon",
    "Check builds and deploy sites",
    "Build шалгах, сайт нийтлэх",
    "빌드 확인 및 배포",
  ],
  [
    4,
    "notion_mcp",
    "Notion",
    "notion-icon",
    "Find notes and organize projects",
    "Тэмдэглэл хайх, төсөл зохион байгуулах",
    "노트 검색 및 프로젝트 정리",
  ],
  [
    4,
    "generic_mcp",
    "Linear",
    "linear-icon",
    "Track issues and project milestones",
    "Даалгавар, төслийн явц хянах",
    "이슈 및 프로젝트 진행 관리",
  ],
  [
    4,
    "slack_discord_webhook",
    "Slack",
    "slack-icon",
    "Post channel updates via webhook",
    "Сувагт webhook мэдэгдэл илгээх",
    "웹훅으로 채널에 게시",
  ],
  [
    4,
    "slack_discord_webhook",
    "Discord",
    "discord-icon",
    "Send notifications via webhook",
    "Webhook ашиглан мэдэгдэл илгээх",
    "웹훅 알림 보내기",
  ],
  [
    4,
    "automation_mcp",
    "n8n",
    "n8n-icon",
    "Run automated workflows",
    "Автомат ажлын урсгал ажиллуулах",
    "워크플로 실행",
  ],
  [
    4,
    "automation_mcp",
    "Zapier",
    "zapier-icon",
    "Automate actions across apps",
    "Апп хооронд үйлдэл автоматжуулах",
    "앱 간 작업 자동화",
  ],
  [
    4,
    "automation_mcp",
    "Make",
    "flow",
    "Connect scenarios across services",
    "Үйлчилгээ хооронд урсгал холбох",
    "서비스 간 시나리오 연결",
  ],
  [
    5,
    "generic_mcp",
    "MCP Server",
    "plug",
    "Bring your own tools",
    "Өөрийн хэрэгслийг холбох",
    "내 도구 연결",
  ],
  [
    5,
    "docs_allowlist",
    "Docs / API",
    "web",
    "Read a trusted website",
    "Итгэмжлэгдсэн сайт унших",
    "신뢰할 수 있는 사이트 읽기",
  ],
  [
    5,
    "slack_discord_webhook",
    "Webhook",
    "hook",
    "Deliver signed events",
    "Гарын үсэгтэй үйл явдал илгээх",
    "서명된 이벤트 전송",
  ],
];

export const catalog = entries.map(([group, id, name, icon, ...copy]) => {
  const base = CONNECTOR_PRESETS.find((p) => p.id === id)!;
  const urlPlaceholder =
    name === "Discord"
      ? "https://discord.com/api/webhooks/…"
      : name === "Webhook"
        ? "https://example.com/webhook"
        : ["Make", "Zapier", "Google Sheets"].includes(name)
          ? "https://example.com/mcp"
          : base.urlPlaceholder;
  return { group, icon, copy, preset: { ...base, name, urlPlaceholder } };
});
export function filterApps(search: string, group: number) {
  const terms = search.trim().toLowerCase().split(/\s+/);
  return catalog.filter((app) => {
    const keywords = [app.preset.name, app.preset.badge, ...app.copy, ...groups[app.group]!]
      .join(" ")
      .toLowerCase();
    return (group < 0 || group === app.group) && terms.every((t) => keywords.includes(t));
  });
}
