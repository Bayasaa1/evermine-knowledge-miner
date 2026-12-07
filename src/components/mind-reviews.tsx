import { useCallback, useEffect, useMemo, useState } from "react";
import { BadgeCheck, Loader2, ChevronDown, Send, Star, Trash2, Video } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EntityImage } from "@/components/entity-image";
import { filterReviews, summarizeRatings, validReviewRating } from "@/lib/mind-review-summary";

import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { pickCopy, type Lang } from "@/lib/i18n";

type Review = {
  id: string;
  user_id: string;
  rating: number;
  body: string;
  video_proof_url: string | null;
  author_name: string;
  verified_deployment: boolean;
  paid_owner: boolean;
  created_at: string;
};

type Comment = { id: string; user_id: string; body: string; author_name: string; created_at: string };

/** One feed item: a star review or a plain comment, both kept in their original tables. */
type Entry =
  | ({ kind: "review" } & Review)
  | ({ kind: "comment" } & Comment);

type Filter = "all" | number;

/** Only plain web links are ever stored or rendered — other schemes can run code in a visitor's browser. */
function safeHttpUrl(raw: string | null | undefined): string | null {
  const value = (raw ?? "").trim();
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

const copy = {
  en: {
    title: "Comments & reviews",
    none: "Nothing yet. Chat or call this mind, then share how it went.",
    placeholder: "Ask a question, share a reaction, or rate your chat/call…",
    proof: "Proof link (optional)",
    submit: "Post",
    signIn: "Sign in to comment or rate.",
    verified: "Verified Robot Deployment",
    owner: "Paid Owner",
    tester: "Verified Tester",
    trust: "Mind Trust Score",
    posted: "Thanks — posted.",
    failed: "Could not save",
    hint: "Stars are optional: add them to rate the chat, voice or video call experience.",
    clear: "Remove stars",
    all: "All",
    rated: "Rated",
    comments: "Comments", reviews: "Reviews", writeReview: "Write a review", ratingRequired: "Choose 1–5 stars.", commentPlaceholder: "Add a comment…", reviewPlaceholder: "Share your experience…", send: "Send", noComments: "No comments yet.", noReviews: "No reviews yet.", breakdown: "Rating breakdown", videoProof: "Video proof", stars: "stars",
    remove: "Delete",
    deleted: "Deleted",
    proofBad: "Proof link must start with http:// or https://",
    of: (n: number) => `${n} review${n === 1 ? "" : "s"}`,
  },
  mn: {
    title: "Сэтгэгдэл ба үнэлгээ",
    none: "Одоогоор алга. Майндтай чатлаж эсвэл ярьсныхаа дараа бичээрэй.",
    placeholder: "Асуулт, сэтгэгдлээ бичих эсвэл чат/дуудлагаа үнэлэх…",
    proof: "Нотолгоо холбоос (заавал биш)",
    submit: "Нийтлэх",
    signIn: "Сэтгэгдэл бичих, үнэлэхийн тулд нэвтэрнэ үү.",
    verified: "Баталгаажсан робот байршуулалт",
    owner: "Худалдан авсан эзэмшигч",
    tester: "Баталгаажсан туршигч",
    trust: "Майнд итгэлцлийн оноо",
    posted: "Баярлалаа — нийтлэгдлээ.",
    failed: "Хадгалж чадсангүй",
    hint: "Од заавал биш: чат, дуут болон видео дуудлагын туршлагаа үнэлэх бол од тавина уу.",
    clear: "Од арилгах",
    all: "Бүгд",
    rated: "Үнэлгээтэй",
    comments: "Сэтгэгдэл", reviews: "Үнэлгээ", writeReview: "Үнэлгээ бичих", ratingRequired: "1–5 од сонгоно уу.", commentPlaceholder: "Сэтгэгдэл бичих…", reviewPlaceholder: "Туршлагаа хуваалцах…", send: "Илгээх", noComments: "Сэтгэгдэл хараахан алга.", noReviews: "Үнэлгээ хараахан алга.", breakdown: "Үнэлгээний задаргаа", videoProof: "Видео нотолгоо", stars: "од",
    remove: "Устгах",
    deleted: "Устгагдлаа",
    proofBad: "Холбоос http:// эсвэл https://-ээр эхлэх ёстой",
    of: (n: number) => `${n} үнэлгээ`,
  },
  ko: {
    title: "댓글 및 리뷰",
    none: "아직 없습니다. 이 마인드와 채팅하거나 통화한 뒤 남겨주세요.",
    placeholder: "질문, 소감을 남기거나 채팅/통화를 평가하세요…",
    proof: "증빙 링크 (선택 사항)",
    submit: "게시",
    signIn: "댓글이나 평가를 남기려면 로그인하세요.",
    verified: "검증된 로봇 배포",
    owner: "구매한 소유자",
    tester: "검증된 테스터",
    trust: "마인드 신뢰 점수",
    posted: "감사합니다 — 게시되었습니다.",
    failed: "저장하지 못했습니다",
    hint: "별점은 선택 사항입니다: 채팅·음성·영상 통화 경험을 평가할 때 추가하세요.",
    clear: "별점 지우기",
    all: "전체",
    rated: "별점",
    comments: "댓글", reviews: "리뷰", writeReview: "리뷰 작성", ratingRequired: "별점 1–5개를 선택하세요.", commentPlaceholder: "댓글 추가…", reviewPlaceholder: "경험을 공유하세요…", send: "보내기", noComments: "아직 댓글이 없습니다.", noReviews: "아직 리뷰가 없습니다.", breakdown: "별점 분포", videoProof: "영상 증빙", stars: "별",
    remove: "삭제",
    deleted: "삭제되었습니다",
    proofBad: "링크는 http:// 또는 https://로 시작해야 합니다",
    of: (n: number) => `리뷰 ${n}개`,
  },
} as const;

/**
 * Separate discussion and rating tabs; writes retain their original tables and ownership rules.
 */
export function MindReviews({ mindId, lang = "en" }: { mindId: string; lang?: Lang }) {
  const t = pickCopy(copy, lang);
  const { user, profile } = useAuth();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [comments, setComments] = useState<Comment[]>([]);
  const [rating, setRating] = useState(0);
  const [body, setBody] = useState("");
  const [proof, setProof] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<Filter>("all");
  const [tab, setTab] = useState<"comments" | "reviews">("comments");
  const [commentBody, setCommentBody] = useState("");
  const [writingReview, setWritingReview] = useState(false);

  const load = useCallback(async () => {
    const [r, c] = await Promise.all([
      supabase
        .from("mind_reviews")
        .select("id,user_id,rating,body,video_proof_url,author_name,verified_deployment,paid_owner,created_at")
        .eq("mind_id", mindId)
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("mind_comments")
        .select("id,user_id,body,author_name,created_at")
        .eq("mind_id", mindId)
        .order("created_at", { ascending: false })
        .limit(100),
    ]);
    setReviews((r.data as Review[] | null) ?? []);
    setComments((c.data as Comment[] | null) ?? []);
  }, [mindId]);

  useEffect(() => {
    void load();
  }, [load]);

  const entries = useMemo<Entry[]>(() => tab === "comments"
    ? comments.map((comment) => ({ kind: "comment" as const, ...comment }))
    : filterReviews(reviews, filter).map((review) => ({ kind: "review" as const, ...review })),
  [reviews, comments, filter, tab]);

  const { average, breakdown } = summarizeRatings(reviews);
  const trustScore = reviews.length
    ? Math.round(
        (average / 5) * 100 * 0.85 +
          (reviews.filter((r) => r.paid_owner || r.verified_deployment).length / reviews.length) * 100 * 0.15,
      )
    : 0;

  const submit = async () => {
    if (!user) {
      toast.error(t.signIn);
      return;
    }
    const isReview = tab === "reviews";
    const text = (isReview ? body : commentBody).trim();
    if (isReview && !validReviewRating(rating)) { toast.error(t.ratingRequired); return; }
    if (!isReview && !text) return;
    const cleanProof = isReview ? safeHttpUrl(proof) : null;
    if (isReview && proof.trim() && !cleanProof) {
      toast.error(t.proofBad);
      return;
    }
    const author_name = profile?.displayName || user.email?.split("@")[0] || "Evermind user";
    setBusy(true);
    const { error } = isReview
      ? await supabase.from("mind_reviews").upsert(
          { user_id: user.id, mind_id: mindId, rating, body: text, video_proof_url: cleanProof, author_name },
          { onConflict: "user_id,mind_id" },
        )
      : await supabase.from("mind_comments").insert({ user_id: user.id, mind_id: mindId, body: text, author_name });
    setBusy(false);
    if (error) {
      toast.error(`${t.failed}: ${error.message}`);
      return;
    }
    if (isReview) {
      setBody("");
      setProof("");
      setRating(0);
      setWritingReview(false);
    } else {
      setCommentBody("");
    }
    toast.success(t.posted);
    void load();
  };

  const remove = async (e: Entry) => {
    const { error } = await supabase
      .from(e.kind === "review" ? "mind_reviews" : "mind_comments")
      .delete()
      .eq("id", e.id);
    if (error) {
      toast.error(`${t.failed}: ${error.message}`);
      return;
    }
    toast.success(t.deleted);
    void load();
  };

  return (
    <section>
      <div role="tablist" aria-label={t.title} className="mb-4 flex border-b border-border">
        {(["comments", "reviews"] as const).map((value) => (
          <Button key={value} role="tab" variant="ghost" aria-selected={tab === value}
            id={`feedback-${mindId}-${value}`} aria-controls={`feedback-${mindId}-panel`}
            onClick={() => setTab(value)} className={`h-11 flex-1 rounded-none border-b-2 ${tab === value ? "border-primary text-foreground" : "border-transparent text-muted-foreground"}`}>
            {t[value]} <span className="text-xs text-muted-foreground">({value === "comments" ? comments.length : reviews.length})</span>
          </Button>
        ))}
      </div>
      <div role="tabpanel" id={`feedback-${mindId}-panel`} aria-labelledby={`feedback-${mindId}-${tab}`}>
      {tab === "reviews" && (
        <>
          <div className="mb-4 grid grid-cols-[auto_minmax(0,1fr)] gap-5 border-b border-border pb-4">
            <div>
              <p className="text-4xl font-semibold text-foreground">{reviews.length ? average.toFixed(1) : "—"}</p>
              <Stars value={Math.round(average)} />
              <p className="mt-1 text-xs text-muted-foreground">{t.of(reviews.length)}</p>
              {reviews.length > 0 && <p className="mt-2 max-w-32 text-[10px] text-muted-foreground">{t.trust}: {trustScore}%</p>}
            </div>
            <div className="space-y-1.5" aria-label={t.breakdown}>
              {breakdown.map((row) => (
                <div key={row.rating} className="flex items-center gap-2 text-xs">
                  <span className="w-5 shrink-0">{row.rating}★</span>
                  <progress aria-label={`${row.rating} ${t.stars}`} max={100} value={row.percent}
                    className="h-2 w-full min-w-0 flex-1 overflow-hidden rounded-full bg-muted [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary" />
                  <span className="w-9 shrink-0 text-right text-muted-foreground">{Math.round(row.percent)}%</span>
                </div>
              ))}
            </div>
          </div>
          <div className="mb-4 flex flex-wrap gap-1.5" aria-label={t.reviews}>
            {(["all", 5, 4, 3, 2, 1] as const).map((value) => (
              <Button key={value} size="sm" variant={filter === value ? "default" : "outline"}
                aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {value === "all" ? t.all : `${value}★`}
              </Button>
            ))}
          </div>
          <Button variant="outline" className="mb-3 max-w-full" aria-expanded={writingReview}
            onClick={() => setWritingReview((open) => !open)}>
            {t.writeReview}<ChevronDown className={writingReview ? "rotate-180" : ""} />
          </Button>
          {writingReview && (
            <form className="mb-4 space-y-3 border-b border-border pb-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
              <div className="flex gap-1" aria-label={t.ratingRequired}>
                {[1, 2, 3, 4, 5].map((value) => (
                  <Button key={value} type="button" variant="ghost" size="icon" aria-label={`${value} ${t.stars}`}
                    aria-pressed={rating === value} onClick={() => setRating(value)}>
                    <Star className={value <= rating ? "fill-primary text-primary" : "text-muted-foreground"} />
                  </Button>
                ))}
              </div>
              <textarea value={body} onChange={(event) => setBody(event.target.value)} rows={3}
                aria-label={t.reviewPlaceholder} placeholder={t.reviewPlaceholder}
                className="w-full resize-none rounded-lg border border-border bg-card px-3 py-2 text-sm text-foreground outline-none focus:border-primary" />
              <input value={proof} onChange={(event) => setProof(event.target.value)} type="url"
                aria-label={t.proof} placeholder={`${t.proof} · https://`}
                className="w-full min-w-0 rounded-lg border border-border bg-card px-3 py-2 text-xs text-foreground outline-none focus:border-primary" />
              <Button type="submit" size="sm" disabled={busy || !user || !validReviewRating(rating)}>
                {busy ? <Loader2 className="animate-spin" /> : <Send />}{t.submit}
              </Button>
              {!user && <p className="text-xs text-muted-foreground">{t.signIn}</p>}
            </form>
          )}
        </>
      )}

      {entries.length === 0 ? (
        <p className="text-xs text-muted-foreground">{tab === "comments" ? t.noComments : t.noReviews}</p>
      ) : (
        <ul className="space-y-3">
          {entries.map((e) => (
            <li key={`${e.kind}:${e.id}`} className={e.kind === "comment" ? "border-b border-border py-3" : "rounded-lg border border-border p-3"}>
              <div className="mb-1 flex flex-wrap items-center gap-2">
                <EntityImage entityId={e.user_id} name={e.author_name} className="h-7 w-7 rounded-full text-[10px] font-semibold" />
                <span className="text-xs font-semibold text-foreground">{e.author_name}</span>
                {e.kind === "review" && (
                  <>
                    <Stars value={e.rating} />
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        e.paid_owner || e.verified_deployment ? "bg-primary/15 text-primary" : "bg-muted text-muted-foreground"
                      }`}
                    >
                      <BadgeCheck className="h-3 w-3" />
                      {e.verified_deployment ? t.verified : e.paid_owner ? t.owner : t.tester}
                    </span>
                  </>
                )}
                <span className="ml-auto text-[10px] text-muted-foreground">
                  {new Date(e.created_at).toLocaleDateString(lang === "mn" ? "mn-MN" : lang === "ko" ? "ko-KR" : "en-US", { month: "short", day: "numeric" })}
                </span>
                {user?.id === e.user_id && (
                  <Button
                    type="button" variant="ghost" size="icon-sm"
                    aria-label={t.remove}
                    onClick={() => void remove(e)}
                    className="text-muted-foreground hover:text-destructive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                )}
              </div>
              {e.body && <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-foreground">{e.body}</p>}
              {e.kind === "review" && safeHttpUrl(e.video_proof_url) && (
                <a
                  href={safeHttpUrl(e.video_proof_url) as string}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline"
                >
                  <Video className="h-3 w-3" /> {t.videoProof}
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
      {tab === "comments" && (
        <form className="sticky bottom-0 mt-4 border-t border-border bg-background py-3" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
          <div className="flex items-center gap-2">
            <input value={commentBody} onChange={(event) => setCommentBody(event.target.value)}
              aria-label={t.commentPlaceholder} placeholder={t.commentPlaceholder}
              className="h-10 min-w-0 flex-1 rounded-lg border border-border bg-muted px-3 text-sm text-foreground outline-none focus:border-primary" />
            <Button type="submit" disabled={busy || !user || !commentBody.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : <Send />}{t.send}
            </Button>
          </div>
          {!user && <p className="mt-2 text-xs text-muted-foreground">{t.signIn}</p>}
        </form>
      )}
      </div>
    </section>
  );
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-3.5 w-3.5 ${n <= value ? "fill-primary text-primary" : "text-muted-foreground"}`} />
      ))}
    </span>
  );
}
