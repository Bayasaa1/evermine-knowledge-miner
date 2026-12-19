import { Home, Search, MessageCircle, Plus, User, Boxes, KeyRound, Settings } from "lucide-react";

const profile = {
  to: "/profile",
  icon: User,
  label: { en: "Profile", mn: "Профайл", ko: "프로필" },
} as const;

export const APP_NAV = [
  { to: "/", icon: Home, label: { en: "Home", mn: "Нүүр", ko: "홈" } },
  { to: "/search", icon: Search, label: { en: "Search", mn: "Хайлт", ko: "검색" } },
  { to: "/chats", icon: MessageCircle, label: { en: "Chats", mn: "Чат", ko: "채팅" } },
  { to: "/creator", icon: Plus, label: { en: "Create", mn: "Бүтээх", ko: "만들기" } },
  profile,
] as const;

export const ACCOUNT_NAV = [
  profile,
  { to: "/vaults", icon: Boxes, label: { en: "My Vaults", mn: "Миний Vault-ууд", ko: "내 볼트" } },
  {
    to: "/keys",
    icon: KeyRound,
    label: { en: "API Manager", mn: "API удирдлага", ko: "API 관리" },
  },
  {
    to: "/creator",
    icon: Plus,
    label: { en: "Creator Studio", mn: "Бүтээгчийн студи", ko: "크리에이터 스튜디오" },
  },
  { to: "/settings", icon: Settings, label: { en: "Settings", mn: "Тохиргоо", ko: "설정" } },
] as const;

export const ACCOUNT_COPY = {
  en: { menu: "Account menu", signIn: "Sign in", signOut: "Sign out" },
  mn: { menu: "Бүртгэлийн цэс", signIn: "Нэвтрэх", signOut: "Гарах" },
  ko: { menu: "계정 메뉴", signIn: "로그인", signOut: "로그아웃" },
};
