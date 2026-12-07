import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Camera, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EntityImage } from "./entity-image";
import { changePhoto, PhotoError, type PhotoTarget } from "@/lib/photo-upload";
import { pickCopy, type Lang } from "@/lib/i18n";

const COPY = {
  en: { change: "Change photo", confirm: "Replace this photo? You can undo after saving.", saved: "Photo updated", undo: "Undo", undone: "Photo restored", invalid: "Choose a JPEG, PNG or WebP image up to 5 MB.", decode: "This image could not be opened.", signin: "Sign in to change your photo.", storage: "Photo storage is unavailable. Public photo storage must be enabled by a workspace owner.", save: "Could not save this photo. Please try again." },
  mn: { change: "Зураг солих", confirm: "Энэ зургийг солих уу? Хадгалсны дараа буцааж болно.", saved: "Зураг шинэчлэгдлээ", undo: "Буцаах", undone: "Зураг сэргээгдлээ", invalid: "5 MB хүртэлх JPEG, PNG эсвэл WebP зураг сонгоно уу.", decode: "Энэ зургийг нээж чадсангүй.", signin: "Зураг солихын тулд нэвтэрнэ үү.", storage: "Зураг хадгалах боломжгүй. Workspace эзэмшигч нийтийн зураг хадгалалтыг зөвшөөрөх шаардлагатай.", save: "Зургийг хадгалж чадсангүй. Дахин оролдоно уу." },
  ko: { change: "사진 변경", confirm: "이 사진을 변경할까요? 저장 후 되돌릴 수 있습니다.", saved: "사진이 변경되었습니다", undo: "실행 취소", undone: "사진이 복원되었습니다", invalid: "5 MB 이하의 JPEG, PNG 또는 WebP 이미지를 선택하세요.", decode: "이미지를 열 수 없습니다.", signin: "사진을 변경하려면 로그인하세요.", storage: "사진 저장소를 사용할 수 없습니다. 워크스페이스 소유자가 공개 사진 저장소를 허용해야 합니다.", save: "사진을 저장하지 못했습니다. 다시 시도하세요." },
} as const;

export function PhotoPicker({ target, name, src, lang, onChanged, className = "h-14 w-14", }: {
  target: PhotoTarget; name: string; src?: string | null | undefined; lang: Lang;
  onChanged?: ((url: string | null) => void) | undefined; className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);
  const queryClient = useQueryClient();
  const t = pickCopy(COPY, lang);
  const refresh = async (url: string | null) => {
    await Promise.all(["entity-images", "home-feed", "search-index", "personas", "project-overviews"].map((key) => queryClient.invalidateQueries({ queryKey: [key] })));
    onChanged?.(url);
  };
  const upload = async (file: File | undefined) => {
    if (!file || inFlight.current) return;
    if (!window.confirm(t.confirm)) { if (input.current) input.current.value = ""; return; }
    inFlight.current = true; setBusy(true);
    try {
      const result = await changePhoto(file, target);
      await refresh(result.url);
      toast.success(t.saved, { duration: 10000, action: { label: t.undo, onClick: () => {
        void result.undo().then(() => refresh(result.previous)).then(() => toast.success(t.undone)).catch(() => toast.error(t.save));
      } } });
    } catch (error) { toast.error(error instanceof PhotoError ? t[error.code] : t.save); }
    finally { inFlight.current = false; setBusy(false); if (input.current) input.current.value = ""; }
  };
  return <>
    <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(event) => void upload(event.target.files?.[0])} />
    <Button type="button" variant="ghost" disabled={busy} aria-label={`${t.change}: ${name}`} title={t.change}
      className={`relative shrink-0 overflow-hidden rounded-full p-0 ${className}`} onClick={() => input.current?.click()}>
      <EntityImage kind={target.kind} entityId={target.id} src={src} name={name} />
      <span className="absolute inset-x-0 bottom-0 flex justify-center bg-background/80 py-0.5 text-foreground">{busy ? <Loader2 className="size-3 animate-spin" /> : <Camera className="size-3" />}</span>
    </Button>
  </>;
}