"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";

const mapUrl = "https://map.cookieattack.de";

export default function MapSection() {
  const frame = useRef<HTMLDivElement>(null);
  const map = useRef<HTMLIFrameElement>(null);
  // The map captures scrolling and swiping, so it only reacts once somebody has asked for it.
  const [active, setActive] = useState(false);

  useEffect(() => {
    if (!active) return;
    map.current?.focus({ preventScroll: true });
    const onPointer = (event: PointerEvent) => { if (!frame.current?.contains(event.target as Node)) setActive(false); };
    window.addEventListener("pointerdown", onPointer);
    return () => window.removeEventListener("pointerdown", onPointer);
  }, [active]);

  return (
    <section aria-labelledby="map-heading" className="mx-auto w-full max-w-7xl px-6 py-24">
      <div className="mb-12 flex flex-col items-center text-center">
        <h2 id="map-heading" className="mb-4 font-nexa text-4xl text-white md:text-5xl">Live-Karte</h2>
        <div className="mb-6 h-1 w-20 rounded-full bg-orange-500" />
        <p className="max-w-2xl text-lg text-zinc-400">Erkunde die Live Map von CookieAttack direkt im Browser.</p>
      </div>
      <div ref={frame} onPointerLeave={event => { if (event.pointerType === "mouse") setActive(false); }} className="relative h-[60svh] max-h-160 min-h-90 overflow-hidden rounded-2xl border border-border bg-card">
        <iframe ref={map} src={mapUrl} title="Live-Karte von CookieAttack" loading="lazy" allow="fullscreen; clipboard-write" inert={!active} className="size-full" />
        {!active && <div onClick={() => setActive(true)} className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/40">
          <Button size="lg">Karte erkunden</Button>
        </div>}
      </div>
      <div className="mt-4 flex justify-center">
        <Button asChild variant="ghost"><a href={mapUrl} target="_blank" rel="noopener noreferrer">In neuem Tab öffnen<ArrowUpRight data-icon="inline-end" /></a></Button>
      </div>
    </section>
  );
}
