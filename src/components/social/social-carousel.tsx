import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { slideIndex } from "@/lib/social-grid";
import { pickCopy, useLang } from "@/lib/i18n";

export function SocialCarousel({ id, items }: { id: string; items: ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);
  const { lang } = useLang();
  const label = pickCopy({ en: "Slide", mn: "Слайд", ko: "슬라이드" }, lang);
  useEffect(() => {
    const node = track.current;
    if (!node) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const restore = () => {
      if (desktop.matches) return;
      const saved = slideIndex(Number(sessionStorage.getItem(`social-slide:${id}`) ?? 0), items.length);
      node.scrollLeft = saved * node.clientWidth;
      setActive(saved);
    };
    restore();
    desktop.addEventListener("change", restore);
    return () => desktop.removeEventListener("change", restore);
  }, [id, items.length]);
  if (!items.length) return null;
  return <section aria-label={label} className="relative">
    <div ref={track} className="lg:grid lg:grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] lg:gap-5 lg:snap-none lg:overflow-visible lg:[&_h3]:break-words flex snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none]" onScroll={(event) => {
      const node = event.currentTarget;
      if (node.scrollWidth <= node.clientWidth) return;
      const next = slideIndex(node.scrollLeft / Math.max(1, node.clientWidth), items.length);
      setActive(next);
      sessionStorage.setItem(`social-slide:${id}`, String(next));
    }}>{items.map((item, index) => <div key={index} className="w-full shrink-0 snap-center lg:min-w-0">{item}</div>)}</div>
    <span className="lg:hidden pointer-events-none absolute right-3 top-3 rounded-full bg-background/90 px-2 py-1 text-xs tabular-nums">{active + 1}/{items.length}</span>
    <div className="lg:hidden flex flex-wrap justify-center gap-0.5 py-2">{items.map((_, index) => <Button key={index} size="icon-sm" variant="ghost" aria-label={`${label} ${index + 1}`} aria-current={index === active ? "true" : undefined} onClick={() => { const node = track.current; if (node) node.scrollTo({ left: index * node.clientWidth, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" }); }}><span className={`size-1.5 rounded-full ${index === active ? "bg-foreground" : "bg-muted-foreground/40"}`} /></Button>)}</div>
  </section>;
}
