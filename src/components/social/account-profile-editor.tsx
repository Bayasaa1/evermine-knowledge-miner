import { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PhotoPicker } from "@/components/photo-picker";
import { supabase } from "@/integrations/supabase/client";
import { USERNAME_RE } from "@/lib/friends";
import { pickCopy, useLang } from "@/lib/i18n";

const COPY = {
  en: { title: "Edit Profile", description: "Your public name, handle, bio and photo.", name: "Display name", handle: "Handle", bio: "Bio", save: "Save changes", saving: "Saving…", saved: "Profile updated", undo: "Undo", undone: "Previous profile restored", confirm: "Save these public profile changes? You can undo afterwards.", invalidName: "Enter a display name.", invalidHandle: "Use 3–24 lowercase letters, numbers or underscores for your handle.", taken: "That handle is already taken.", failed: "Could not save your profile." },
  mn: { title: "Профайл засах", description: "Олон нийтийн нэр, хаяг, био ба зураг.", name: "Харагдах нэр", handle: "Хаяг", bio: "Бион", save: "Өөрчлөлт хадгалах", saving: "Хадгалж байна…", saved: "Профайл шинэчлэгдлээ", undo: "Буцаах", undone: "Өмнөх профайл сэргээгдлээ", confirm: "Профайлын эдгээр өөрчлөлтийг хадгалах уу? Дараа нь буцааж болно.", invalidName: "Харагдах нэрээ оруулна уу.", invalidHandle: "Хаягтаа 3–24 жижиг үсэг, тоо эсвэл доогуур зураас ашиглана уу.", taken: "Энэ хаяг бүртгэлтэй байна.", failed: "Профайлыг хадгалж чадсангүй." },
  ko: { title: "프로필 편집", description: "공개 이름, 핸들, 소개와 사진입니다.", name: "표시 이름", handle: "핸들", bio: "소개", save: "변경 저장", saving: "저장 중…", saved: "프로필이 업데이트되었습니다", undo: "실행 취소", undone: "이전 프로필이 복원되었습니다", confirm: "공개 프로필 변경을 저장할까요? 저장 후 되돌릴 수 있습니다.", invalidName: "표시 이름을 입력하세요.", invalidHandle: "핸들에는 3–24자의 영문 소문자, 숫자 또는 밑줄을 사용하세요.", taken: "이미 사용 중인 핸들입니다.", failed: "프로필을 저장하지 못했습니다." },
} as const;

export type AccountEditResult = { name: string; username: string; bio: string; avatarUrl: string | null };

export function AccountProfileEditor({ userId, open, onClose, fallbackName, fallbackHandle, fallbackAvatar, fallbackBio = "", onSaved }: {
  userId: string;
  open: boolean;
  onClose: () => void;
  fallbackName: string;
  fallbackHandle: string;
  fallbackAvatar: string | null;
  fallbackBio?: string;
  onSaved: (value: AccountEditResult) => void;
}) {
  const { lang } = useLang();
  const t = pickCopy(COPY, lang);
  const [name, setName] = useState(fallbackName);
  const [username, setUsername] = useState(fallbackHandle);
  const [bio, setBio] = useState(fallbackBio);
  const [avatarUrl, setAvatarUrl] = useState(fallbackAvatar);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    let live = true;
    setName(fallbackName); setUsername(fallbackHandle); setBio(fallbackBio); setAvatarUrl(fallbackAvatar);
    void supabase.from("profiles").select("display_name,username,bio,avatar_url").eq("id", userId).maybeSingle().then(({ data }) => {
      if (!live || !data) return;
      setName(data.display_name ?? fallbackName); setUsername(data.username ?? fallbackHandle); setBio(data.bio ?? ""); setAvatarUrl(data.avatar_url);
    });
    return () => { live = false; };
  }, [open, userId, fallbackName, fallbackHandle, fallbackAvatar, fallbackBio]);

  const result = () => ({ name: name.trim(), username: username.trim().replace(/^@/, "").toLowerCase(), bio: bio.trim(), avatarUrl });
  const save = async () => {
    const next = result();
    if (!next.name) { toast.error(t.invalidName); return; }
    if (!USERNAME_RE.test(next.username)) { toast.error(t.invalidHandle); return; }
    if (!window.confirm(t.confirm) || busy) return;
    const previous = { name: fallbackName, username: fallbackHandle, bio: fallbackBio, avatarUrl: fallbackAvatar };
    setBusy(true);
    try {
      const { error } = await supabase.from("profiles").update({ display_name: next.name, username: next.username, bio: next.bio }).eq("id", userId);
      if (error) throw error;
      onSaved(next);
      toast.success(t.saved, { duration: 10000, action: { label: t.undo, onClick: () => {
        void (async () => {
          const { error } = await supabase.from("profiles").update({ display_name: previous.name, username: previous.username, bio: previous.bio }).eq("id", userId);
          if (error) throw error;
          onSaved(previous); toast.success(t.undone);
        })().catch(() => toast.error(t.failed));
      } } });
      onClose();
    } catch (error) {
      toast.error(typeof error === "object" && error && "code" in error && error.code === "23505" ? t.taken : t.failed);
    } finally { setBusy(false); }
  };

  const input = "mt-1.5 h-10 w-full rounded-lg border border-border bg-background px-3 text-base outline-none focus:border-primary";
  return <Dialog open={open} onOpenChange={(value) => { if (!value) onClose(); }}>
    <DialogContent closeLabel={pickCopy({ en: "Close", mn: "Хаах", ko: "닫기" }, lang)} className="max-h-[88dvh] overflow-y-auto sm:max-w-md">
      <DialogHeader><DialogTitle>{t.title}</DialogTitle><DialogDescription>{t.description}</DialogDescription></DialogHeader>
      <div className="flex justify-center py-2"><PhotoPicker target={{ kind: "user", id: userId }} name={name} src={avatarUrl} lang={lang} className="size-24" onChanged={(url) => { setAvatarUrl(url); onSaved({ ...result(), avatarUrl: url }); }} /></div>
      <label className="block text-xs font-medium text-muted-foreground">{t.name}<input value={name} maxLength={80} onChange={(event) => setName(event.target.value)} className={input} /></label>
      <label className="block text-xs font-medium text-muted-foreground">{t.handle}<div className="relative"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">@</span><input value={username} maxLength={24} onChange={(event) => setUsername(event.target.value)} className={`${input} pl-7`} autoCapitalize="none" autoCorrect="off" /></div></label>
      <label className="block text-xs font-medium text-muted-foreground">{t.bio}<textarea value={bio} maxLength={600} rows={4} onChange={(event) => setBio(event.target.value)} className="mt-1.5 w-full resize-none rounded-lg border border-border bg-background px-3 py-2 text-base outline-none focus:border-primary" /></label>
      <Button onClick={() => void save()} disabled={busy} className="w-full">{busy ? <Loader2 className="animate-spin" /> : <Save />}{busy ? t.saving : t.save}</Button>
    </DialogContent>
  </Dialog>;
}
