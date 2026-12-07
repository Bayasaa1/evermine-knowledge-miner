import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { pickCopy, type Lang } from "@/lib/i18n";
import { deletePersonaWithChoice } from "@/lib/persona-delete.functions";

/** Asks the owner what happens to a persona's projects before deleting it. */
export function PersonaDeleteDialog({
  lang, personaId, name, open, onOpenChange, onDone,
}: {
  lang: Lang; personaId: string; name: string; open: boolean;
  onOpenChange: (open: boolean) => void; onDone: () => void | Promise<void>;
}) {
  const run = useServerFn(deletePersonaWithChoice);
  const [busy, setBusy] = useState<"keep" | "all" | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const t = (c: { en: string; mn: string; ko: string }) => pickCopy(c, lang);

  const go = async (mode: "keep" | "all") => {
    setBusy(mode);
    try {
      await run({ data: { personaId, mode } });
      toast.success(t({ en: "Removed", mn: "Устгагдлаа", ko: "삭제되었습니다" }));
      onOpenChange(false);
      await onDone();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      setConfirmAll(false);
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={(v) => { if (!v) setConfirmAll(false); onOpenChange(v); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t({ en: `Delete ${name}?`, mn: `${name}-г устгах уу?`, ko: `${name}을(를) 삭제할까요?` })}</AlertDialogTitle>
          <AlertDialogDescription>
            {confirmAll
              ? t({ en: "Every project, video and mined knowledge of this persona will be permanently deleted. This cannot be undone.", mn: "Энэ дүрийн бүх төсөл, бичлэг, mine хийсэн мэдлэг бүр мөсөн устна. Буцаах боломжгүй.", ko: "이 페르소나의 모든 프로젝트, 영상, 마이닝된 지식이 영구 삭제됩니다. 되돌릴 수 없습니다." })
              : t({ en: "What should happen to its projects and videos? Either way it leaves every chat.", mn: "Түүний төсөл, бичлэгүүдийг яах вэ? Аль ч тохиолдолд бүх чатаас хасагдана.", ko: "프로젝트와 영상은 어떻게 할까요? 어느 쪽이든 모든 채팅에서 제거됩니다." })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-col gap-2 sm:flex-col sm:space-x-0">
          {confirmAll ? (
            <Button variant="destructive" disabled={busy !== null} onClick={() => void go("all")}>
              {t({ en: "Yes, delete everything", mn: "Тийм, бүгдийг устга", ko: "네, 모두 삭제" })}
            </Button>
          ) : (
            <>
              <Button disabled={busy !== null} onClick={() => void go("keep")}>
                {t({ en: "Move projects to my main account", mn: "Төслүүдийг үндсэн аккаунт руу шилжүүлэх", ko: "프로젝트를 기본 계정으로 이동" })}
              </Button>
              <Button variant="destructive" disabled={busy !== null} onClick={() => setConfirmAll(true)}>
                {t({ en: "Delete everything", mn: "Бүгдийг цуг устгах", ko: "모두 삭제" })}
              </Button>
            </>
          )}
          <AlertDialogCancel disabled={busy !== null}>{t({ en: "Cancel", mn: "Болих", ko: "취소" })}</AlertDialogCancel>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
