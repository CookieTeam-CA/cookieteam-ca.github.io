"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import type { CloseUp } from "@/app/stats/lib/wrapped-types";
import MapStage, { type LapseTick, type Scene } from "./MapStage";

export type Chapter = { id: string; label: string; scene: Scene; content: ReactNode };
export const StoryContext = createContext<{ go: (id: string) => void; onTick: (listener: LapseTick) => () => void }>({ go: () => {}, onTick: () => () => {} });


export default function Story({ chapters, closeUps, closeHref, title }: { chapters: Chapter[]; closeUps: CloseUp[]; closeHref: string; title: string }) {
  const [index, setIndex] = useState(0);
  /** The chapter whose text is on screen. It follows `index` once the old text has left, however fast somebody skips. */
  const [shown, setShown] = useState(0);
  const reduced = useReducedMotion() ?? false;
  const wheelLock = useRef(0);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const listeners = useRef(new Set<LapseTick>()), lastTick = useRef<Parameters<LapseTick> | null>(null);
  const last = chapters.length - 1, router = useRouter();

  const show = useCallback((next: number) => {
    const target = Math.min(last, Math.max(0, next));
    lastTick.current = null;
    setIndex(target);
    history.replaceState(history.state, "", target ? `#${chapters[target].id}` : location.pathname);
  }, [chapters, last]);

  // Shared links may point at one chapter.
  useEffect(() => {
    const found = chapters.findIndex(chapter => `#${chapter.id}` === location.hash);
    if (found <= 0) return;
    const frame = requestAnimationFrame(() => setIndex(found));
    return () => cancelAnimationFrame(frame);
  }, [chapters]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      if (event.key === "Escape" && !event.defaultPrevented) { router.push(closeHref); return; }
      if (event.metaKey || event.ctrlKey || event.altKey || target.closest("input, textarea")) return;
      if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key) || event.key === " " && !target.closest("a, button")) { event.preventDefault(); show(index + 1); }
      else if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) { event.preventDefault(); show(index - 1); }
      else if (event.key === "Home") show(0);
      else if (event.key === "End") show(last);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, last, show, router, closeHref]);

  /** Small screens may need to scroll a chapter before it can be left. */
  const canLeave = (direction: number, target: EventTarget) => {
    const scroller = (target as HTMLElement).closest<HTMLElement>("[data-scroll]") ?? slideRef.current;
    if (!scroller) return true;
    return direction > 0 ? scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 4 : scroller.scrollTop <= 4;
  };
  const step = (direction: number, target: EventTarget) => {
    const now = performance.now();
    if (now < wheelLock.current || !canLeave(direction, target)) return;
    wheelLock.current = now + 900;
    show(index + direction);
  };

  const context = useMemo(() => ({
    go: (id: string) => { const target = chapters.findIndex(chapter => chapter.id === id); if (target >= 0) show(target); },
    onTick: (listener: LapseTick) => { listeners.current.add(listener); /* The map may be done before the text is there. */ if (lastTick.current) listener(...lastTick.current); return () => { listeners.current.delete(listener); }; },
  }), [chapters, show]);
  const tick = useCallback<LapseTick>((hours, cells) => { lastTick.current = [hours, cells]; listeners.current.forEach(listener => listener(hours, cells)); }, []);
  const chapter = chapters[index], text = chapters[shown];

  return <StoryContext.Provider value={context}>
    <main className="wr" aria-label={title}
      onWheel={event => { if (Math.abs(event.deltaY) > 12) step(Math.sign(event.deltaY), event.target); }}
      onTouchStart={event => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
      onTouchEnd={event => {
        if (!touch.current) return;
        const dx = touch.current.x - event.changedTouches[0].clientX, dy = touch.current.y - event.changedTouches[0].clientY;
        touch.current = null;
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 48) return;
        if (Math.abs(dx) > Math.abs(dy)) show(index + Math.sign(dx)); else step(Math.sign(dy), event.target);
      }}>
      <MapStage scene={chapter.scene} next={chapters[index + 1]?.scene} closeUps={closeUps} reduced={reduced} onTick={tick} />
      <div className="wr-scrim" aria-hidden="true" />
      <header className="wr-top">
        <nav className="wr-progress" aria-label="Kapitel">
          {chapters.map((item, position) => <button key={item.id} type="button" title={item.label} aria-label={`Kapitel ${position + 1}: ${item.label}`} aria-current={position === index ? "step" : undefined} onClick={() => show(position)}>
            <span><motion.i initial={false} animate={{ scaleX: position <= index ? 1 : 0 }} transition={{ duration: reduced ? 0 : 0.5, ease: [0.22, 1, 0.36, 1] }} /></span>
          </button>)}
        </nav>
        <div className="wr-bar">
          <Link href="/stats/wrapped" className="wr-logo">Cookie<span>Wrapped</span></Link>
        </div>
        <Link href={closeHref} className="wr-icon-button wr-close" aria-label="Wrapped schließen (Esc)" title="Schließen (Esc)"><X size={18} strokeWidth={1.5} /></Link>
      </header>
      <motion.section key={text.id} ref={slideRef} className="wr-slide" aria-label={text.label} aria-live="polite"
        initial="hidden" animate={shown === index ? "shown" : "gone"} onAnimationComplete={state => { if (state === "gone") setShown(index); }}
        variants={{ shown: { opacity: 1, y: 0, transition: { delayChildren: reduced ? 0 : 0.35, staggerChildren: reduced ? 0 : 0.09 } }, gone: { opacity: 0, y: reduced ? 0 : -12, transition: { duration: 0.2, ease: "easeIn" } } }}>
        <div className="wr-content">{text.content}</div>
      </motion.section>
      <footer className="wr-controls">
        <button type="button" className="wr-icon-button" aria-label="Vorheriges Kapitel" disabled={index === 0} onClick={() => show(index - 1)}><ArrowUp size={18} strokeWidth={1.5} /></button>
        <button type="button" className="wr-icon-button" aria-label="Nächstes Kapitel" disabled={index === last} onClick={() => show(index + 1)}><ArrowDown size={18} strokeWidth={1.5} /></button>
        <span className="wr-count">{index + 1} / {chapters.length}</span>
      </footer>
    </main>
  </StoryContext.Provider>;
}
