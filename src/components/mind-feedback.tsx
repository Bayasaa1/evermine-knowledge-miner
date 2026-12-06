import { MindReviews } from "@/components/mind-reviews";
import { MindSpecs } from "@/components/mind-specs";
import type { Lang } from "@/lib/i18n";
import { pickCopy } from "@/lib/i18n";
import { ChevronDown } from "lucide-react";


/** Dual feedback surface: comments react to the content; reviews rate the mind's chat/voice/video-call experience. */
export function MindFeedback({
  mindId,
  lang = "en",
  purchased = false,
  canEditSpecs = false,
}: {
  mindId: string;
  lang?: Lang;
  purchased?: boolean;
  /** Creator-side surfaces let the owner publish a new version + release notes. */
  canEditSpecs?: boolean;
}) {
  // Keep specifications available without pushing discussion below the fold.
  void purchased;
  return (
    <div className="space-y-3">
      <details className="group border-b border-border pb-3">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-foreground">
          {pickCopy({ en: "Mind specifications", mn: "Майндын үзүүлэлт", ko: "마인드 사양" }, lang)}
          <ChevronDown className="h-4 w-4 shrink-0 transition-transform group-open:rotate-180" />
        </summary>
        <div className="mt-3"><MindSpecs mindId={mindId} lang={lang} canEdit={canEditSpecs} /></div>
      </details>
      <section>
        <MindReviews mindId={mindId} lang={lang} />
      </section>
    </div>
  );
}

