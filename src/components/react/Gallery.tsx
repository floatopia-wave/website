import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, ImageIcon, Play, X } from "lucide-react";
import type { GalleryItem } from "@/config/media";

type Props = { items: GalleryItem[]; categories: readonly string[]; markTemp: boolean };

const srcset = (s: string) => [640, 1280, 1920].map((w) => `${s}-${w}.webp ${w}w`).join(", ");
const poster = (it: GalleryItem) => (it.kind === "video" ? it.poster : it);

function Thumb({ it, index }: { it: GalleryItem; index: number }) {
  const p = poster(it);
  return (
    <>
      {p.src ? (
        <img src={`${p.src}-640.webp`} srcSet={srcset(p.src)} sizes="(min-width:1024px) 33vw, (min-width:640px) 50vw, 100vw" alt={it.alt} loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-cover transition duration-[1.2s] ease-[cubic-bezier(.22,1,.36,1)] group-hover:scale-105" style={p.focus ? { objectPosition: p.focus } : undefined} />
      ) : (
        <span className={`wave-pattern absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center ${index % 2 ? "bg-sea-700" : "bg-deep-800"}`}>
          <span className="grid size-10 place-items-center rounded-full border border-white/25 text-white/80">{it.kind === "video" ? <Play size={16} /> : <ImageIcon size={16} />}</span>
          <span className="font-display text-sm font-semibold text-white/90">{it.brief}</span>
          <span className="text-[0.6rem] font-bold uppercase tracking-[0.2em] text-white/45">{it.kind === "video" ? "Video placeholder" : "Photo placeholder"}</span>
        </span>
      )}
      {it.kind === "video" && p.src && <span className="absolute inset-0 grid place-items-center"><span className="grid size-14 place-items-center rounded-full bg-white/90 text-deep-900"><Play size={20} fill="currentColor" /></span></span>}
    </>
  );
}

export default function Gallery({ items, categories, markTemp }: Props) {
  const [cat, setCat] = useState<string>("All");
  const [open, setOpen] = useState<number | null>(null);
  const shown = useMemo(() => (cat === "All" ? items : items.filter((i) => i.category === cat)), [cat, items]);
  const closeRef = useRef<HTMLButtonElement>(null);
  const lastFocus = useRef<HTMLElement | null>(null);

  const go = useCallback((d: number) => setOpen((o) => (o === null ? o : (o + d + shown.length) % shown.length)), [shown.length]);

  useEffect(() => {
    const hash = decodeURIComponent(location.hash.slice(1));
    const i = items.findIndex((x) => x.id === hash);
    if (i >= 0) { setOpen(i); }
    // The photo arc at the top of the page asks for a photo by id.
    const onOpen = (e: Event) => {
      const j = items.findIndex((x) => x.id === (e as CustomEvent<string>).detail);
      if (j >= 0) { lastFocus.current = document.activeElement as HTMLElement | null; setCat("All"); setOpen(j); }
    };
    addEventListener("gallery:open", onOpen);
    return () => removeEventListener("gallery:open", onOpen);
  }, [items]);

  useEffect(() => {
    if (open === null) return;
    document.documentElement.style.overflow = "hidden";
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(null);
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    addEventListener("keydown", onKey);
    return () => { removeEventListener("keydown", onKey); document.documentElement.style.overflow = ""; lastFocus.current?.focus(); };
  }, [open, go]);

  const current = open !== null ? shown[open] : null;
  const cp = current ? poster(current) : null;

  return (
    <div>
      <div className="scrollbar-none -mx-5 flex gap-2 overflow-x-auto px-5 pb-2 sm:mx-0 sm:flex-wrap sm:px-0" role="tablist" aria-label="Filter gallery">
        {["All", ...categories].map((c) => (
          <button key={c} type="button" role="tab" aria-selected={cat === c} onClick={() => setCat(c)}
            className={`min-h-11 flex-none rounded-full px-5 text-sm font-bold transition ${cat === c ? "bg-deep-900 text-white" : "bg-white text-deep-900 ring-1 ring-deep-900/15 hover:ring-sea-400"}`}>
            {c}
          </button>
        ))}
      </div>

      <ul className="mt-8 columns-1 gap-4 sm:columns-2 lg:columns-3" aria-live="polite">
        {shown.map((it, i) => (
          <li key={it.id} id={it.id} className="mb-4 break-inside-avoid animate-[fade-in_.5s_ease_both]">
            <button type="button" onClick={(e) => { lastFocus.current = e.currentTarget; setOpen(i); }}
              className="group relative block w-full overflow-hidden rounded-[1.5rem] border-[5px] border-white bg-deep-900 shadow-card" style={{ aspectRatio: it.aspect.replace("/", " / ") }}
              aria-label={`Open ${it.kind === "video" ? "video" : "photo"}: ${it.alt}`}>
              <Thumb it={it} index={i} />
              <span className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-deep-950/70 to-transparent p-4 opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                <span className="text-left text-sm font-semibold text-white">{it.category}</span>
              </span>
              {markTemp && it.temporary && poster(it).src && <span className="absolute top-3 left-3 rounded-full bg-deep-950/70 px-2.5 py-1 text-[0.6rem] font-bold uppercase tracking-[0.16em] text-sun-300">Temporary photo</span>}
            </button>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="py-16 text-center text-muted">No photos in this category yet.</p>}

      {current && cp && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-deep-950/95 text-white backdrop-blur" role="dialog" aria-modal="true" aria-label={current.alt} onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
          <div className="flex items-center justify-between p-4 sm:p-6">
            <p className="text-sm text-white/70">{current.category} · {open! + 1} / {shown.length}</p>
            <button ref={closeRef} type="button" onClick={() => setOpen(null)} className="grid size-11 place-items-center rounded-full border border-white/25 hover:bg-white hover:text-deep-900" aria-label="Close"><X /></button>
          </div>
          <div className="relative flex flex-1 items-center justify-center px-4 pb-6 sm:px-20" onClick={(e) => { if (e.target === e.currentTarget) setOpen(null); }}>
            {current.kind === "video" && current.youtubeId ? (
              <div key={current.id} className="aspect-video w-full max-w-5xl overflow-hidden rounded-xl bg-black">
                <iframe src={`https://www.youtube-nocookie.com/embed/${current.youtubeId}?autoplay=1&rel=0&playsinline=1`} title={current.alt} allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen className="h-full w-full" />
              </div>
            ) : current.kind === "video" && current.src ? (
              <video key={current.id} src={current.src} poster={cp.src ? `${cp.src}-1280.webp` : undefined} controls autoPlay playsInline className="max-h-[78vh] max-w-full rounded-xl" aria-label={current.alt} />
            ) : cp.src ? (
              <img key={current.id} src={`${cp.src}-1920.webp`} alt={current.alt} className="max-h-[78vh] max-w-full rounded-xl object-contain" />
            ) : (
              <div className="relative w-full max-w-3xl overflow-hidden rounded-xl" style={{ aspectRatio: current.aspect.replace("/", " / ") }}><Thumb it={current} index={open!} /></div>
            )}
            {shown.length > 1 && <>
              <button type="button" onClick={() => go(-1)} className="absolute left-2 grid size-12 place-items-center rounded-full bg-white/10 hover:bg-white hover:text-deep-900 sm:left-6" aria-label="Previous"><ChevronLeft /></button>
              <button type="button" onClick={() => go(1)} className="absolute right-2 grid size-12 place-items-center rounded-full bg-white/10 hover:bg-white hover:text-deep-900 sm:right-6" aria-label="Next"><ChevronRight /></button>
            </>}
          </div>
          <p className="px-6 pb-6 text-center text-sm text-white/70">{current.alt}</p>
        </div>
      )}
    </div>
  );
}
