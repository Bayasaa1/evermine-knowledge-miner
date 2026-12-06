import { Button } from "@/components/ui/button";

export const ARCHITECT_OPEN_EVENT = "evermind:open-architect";

export function openArchitectCoPilot(projectId?: string | null) {
  window.dispatchEvent(new CustomEvent(ARCHITECT_OPEN_EVENT, { detail: { projectId: projectId ?? null } }));
}

export function ArchitectLauncher({ projectId, lang }: { projectId?: string | null; lang?: string }) {
  const label = lang === "mn"
    ? "🤖 AI Architect Co-Pilot (Видео хайх / Шинжлэх / Brain засах)"
    : lang === "ko"
      ? "🤖 AI Architect Co-Pilot (영상 찾기 / 분석 / 브레인 자동 수정)"
      : "🤖 AI Architect Co-Pilot (Scout Videos / Analyze / Auto-Fix Brain)";
  return <Button onClick={() => openArchitectCoPilot(projectId)} className="w-full">{label}</Button>;
}