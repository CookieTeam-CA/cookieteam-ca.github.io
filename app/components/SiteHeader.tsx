"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { activeArea, activePage, navAreas, type NavLocale, type NavPage } from "../lib/navigation";

const focusRing = "focus-visible:outline-2 focus-visible:outline-orange-400";
const focus = `rounded-lg ${focusRing}`;
const copy = {
  de: { home: "CookieAttack Startseite", main: "Hauptnavigation", pages: "Seiten in diesem Bereich", open: "Navigation öffnen", close: "Navigation schließen" },
  en: { home: "CookieAttack home", main: "Main navigation", pages: "Pages in this area", open: "Open navigation", close: "Close navigation" },
};

const timing = { duration: 320, easing: "cubic-bezier(.22, 1, .36, 1)" };
const canAnimate = () => !matchMedia("(prefers-reduced-motion: reduce)").matches;

// Every area mounts its own header, so the last positions live outside of it.
// That way the markers and the bar also move on when somebody changes the area.
const markers = new Map<string, { left: number; width: number; time: number }>();
let lastBar: { height: number; viewport: number } | undefined;

/** Highlights the active link and slides over from the link that was active before. */
function Marker({ name, className }: { name: string; className: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const { left, width } = element.getBoundingClientRect();
    const from = markers.get(name);
    const animation = from && width && performance.now() - from.time < 500 && (from.left !== left || from.width !== width) && canAnimate()
      ? element.animate([{ left: `${from.left - left}px`, width: `${from.width}px` }, { left: "0px", width: `${width}px` }], timing)
      : undefined;
    return () => {
      const rect = element.getBoundingClientRect();
      if (rect.width) markers.set(name, { left: rect.left, width: rect.width, time: performance.now() });
      animation?.cancel();
    };
  }, [name]);
  return <span ref={ref} aria-hidden="true" className={`absolute left-0 w-full ${className}`} />;
}

let lastWordmark: string | undefined;

/** The name of the current area. Its second half rolls in when the area changes. */
function Wordmark({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    if (lastWordmark && lastWordmark !== name && canAnimate())
      ref.current?.animate([{ opacity: 0, transform: "translateY(60%)" }, { opacity: 1, transform: "none" }], timing);
    lastWordmark = name;
  }, [name]);
  // As wide as the longest name, so the links next to it stay in place.
  return <span className="font-nexa text-xl tracking-tight md:min-w-32">Cookie<span ref={ref} className="inline-block text-primary">{name}</span></span>;
}

type Props = {
  locale?: NavLocale;
  /** Shown at the right end of the bar, in place of the Discord link. */
  account?: ReactNode;
  /** The main action of the area, next to its pages. */
  action?: { href: string; label: string };
  /** Small additions to single pages, by address. */
  badges?: Record<string, ReactNode>;
};

export default function SiteHeader({ locale = "de", account, action, badges }: Props) {
  const currentPath = usePathname() ?? "";
  // The bar reacts to the click, not only once the new page has loaded.
  const [target, setTarget] = useState<{ href: string; from: string } | null>(null);
  if (target && target.from !== currentPath) setTarget(null);
  const pathname = target?.from === currentPath ? target.href : currentPath;
  const [menuOpen, setMenuOpen] = useState(false);
  const header = useRef<HTMLElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const area = activeArea(pathname);
  const page = activePage(pathname);
  const pages = area?.pages ?? [];
  const text = copy[locale];
  const close = () => setMenuOpen(false);
  const navigateTo = (href: string) => () => setTarget({ href, from: currentPath });

  // Open or close the second row when the area changes.
  useLayoutEffect(() => {
    const element = bar.current;
    if (!element) return;
    const height = element.offsetHeight;
    if (lastBar && lastBar.viewport === innerWidth && lastBar.height !== height && canAnimate())
      element.animate([{ height: `${lastBar.height}px`, overflow: "clip" }, { height: `${height}px`, overflow: "clip" }], timing);
    lastBar = { height, viewport: innerWidth };
  }, [area?.href]);

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); menuButton.current?.focus(); }
    };
    const onPointer = (event: PointerEvent) => { if (!header.current?.contains(event.target as Node)) setMenuOpen(false); };
    const desktop = matchMedia("(min-width: 768px)");
    const onResize = () => { if (desktop.matches) setMenuOpen(false); };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", onPointer);
    desktop.addEventListener("change", onResize);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
      desktop.removeEventListener("change", onResize);
    };
  }, [menuOpen]);

  const pageLink = (item: NavPage, className: string, marker?: ReactNode) => <Link key={item.href} href={item.href} onClick={close} onNavigate={navigateTo(item.href)}
    aria-current={item === page ? "page" : undefined} className={`${focusRing} ${className}`}>{item === page && marker}{item.label[locale]}{badges?.[item.href]}</Link>;
  const discord = (className: string) => <a href="https://dc.cookieattack.de" target="_blank" rel="noopener noreferrer" onClick={close} className={`${focus} ${className}`}>Discord<ArrowUpRight aria-hidden="true" className="size-4" /></a>;

  return <header ref={header} className="fixed top-3 left-1/2 z-40 w-[calc(100%-32px)] max-w-7xl -translate-x-1/2 select-none">
    <div ref={bar} className="rounded-2xl border border-border bg-[#141414]/90 shadow-[0_2px_15px_rgba(0,0,0,0.3)] backdrop-blur-xl">
      <div className="relative flex h-14 items-center justify-between gap-3 pr-1.5 pl-4">
        <div className="flex shrink-0 items-center">
          <Link href="/" aria-label={text.home} onClick={close} onNavigate={navigateTo("/")} className={`flex min-h-11 items-center ${focus}`}>
            <Image src="/minilogo.png" alt="" width={32} height={32} className="h-8 w-auto object-contain" />
          </Link>
          <Link href={area?.href ?? "/"} onClick={close} onNavigate={navigateTo(area?.href ?? "/")} className={`flex min-h-11 items-center pl-2.5 ${focus}`}><Wordmark name={area?.wordmark ?? "Attack"} /></Link>
        </div>

        {/* Centred on the screen, whatever stands to the left and right of it. */}
        <nav aria-label={text.main} className="absolute left-1/2 -translate-x-1/2 hidden items-center gap-1 md:flex">
          {navAreas.map(item => <Link key={item.href} href={item.href} onNavigate={navigateTo(item.href)} aria-current={item === area ? pathname === item.href ? "page" : "true" : undefined}
            className={`relative isolate flex min-h-10 items-center px-3.5 text-sm font-medium text-zinc-400 transition-colors hover:text-white aria-[current]:text-white ${focus}`}>{item === area && <Marker name="area" className="inset-y-0 -z-10 rounded-lg bg-white/10" />}{item.label[locale]}</Link>)}
        </nav>

        <div className="flex min-w-0 items-center gap-1">
          {account ?? discord("hidden min-h-11 items-center gap-1.5 px-3 text-sm font-medium text-zinc-400 transition-colors hover:text-white md:flex")}
          <Button ref={menuButton} type="button" variant="ghost" size="icon" className="size-11 md:hidden" aria-label={menuOpen ? text.close : text.open}
            aria-expanded={menuOpen} aria-controls="site-menu" onClick={() => setMenuOpen(!menuOpen)}>
            <span aria-hidden="true" className="relative size-5 *:absolute *:inset-0 *:size-5! *:transition-[opacity,rotate] *:duration-200 motion-reduce:*:transition-none">
              <Menu className={menuOpen ? "rotate-90 opacity-0" : ""} /><X className={menuOpen ? "" : "-rotate-90 opacity-0"} />
            </span>
          </Button>
        </div>
      </div>

      {pages.length > 0 && <nav aria-label={text.pages} className="hidden h-11 items-stretch gap-6 border-t border-border px-4 md:flex">
        {pages.map(item => pageLink(item, "relative flex items-center gap-2 text-sm text-zinc-400 transition-colors hover:text-white aria-[current=page]:text-white", <Marker name="page" className="bottom-0 h-0.5 bg-primary" />))}
        {action && <Link href={action.href} className={`ml-auto flex items-center text-sm font-medium text-primary hover:text-orange-300 ${focus}`}>{action.label}</Link>}
      </nav>}
    </div>

    {/* Stays mounted so it can also animate out; while invisible it is out of reach for focus and screen readers. */}
    <nav id="site-menu" aria-label={text.main} className={`${menuOpen ? "" : "invisible -translate-y-2 opacity-0"} absolute inset-x-0 top-full mt-2 transition-[opacity,translate,visibility] duration-200 ease-out motion-reduce:transition-none max-h-[calc(100dvh-92px)] overflow-y-auto overscroll-contain rounded-2xl border border-border bg-[#141414] p-2 shadow-xl md:hidden`}>
      {navAreas.map(item => <div key={item.href}>
        <Link href={item.href} onClick={close} onNavigate={navigateTo(item.href)} aria-current={item === area ? pathname === item.href ? "page" : "true" : undefined}
          className={`flex min-h-14 flex-col justify-center px-3 py-2 text-zinc-300 hover:bg-white/5 aria-[current]:text-white ${focus}`}>
          <span className="font-medium">{item.label[locale]}</span><span className="text-xs text-zinc-400">{item.description[locale]}</span>
        </Link>
        {item === area && pages.length > 0 && <div className="mb-2 ml-3 flex flex-col border-l border-border pl-2">
          {/* The area's own link above already leads to its overview. */}
          {pages.filter(entry => entry.href !== item.href).map(entry => pageLink(entry, "flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-zinc-400 hover:bg-white/5 hover:text-white aria-[current=page]:bg-white/10 aria-[current=page]:text-white"))}
          {action && <Link href={action.href} onClick={close} className={`flex min-h-11 items-center px-3 text-sm font-medium text-primary hover:bg-white/5 ${focus}`}>{action.label}</Link>}
        </div>}
      </div>)}
      {discord("flex min-h-12 items-center gap-1.5 px-3 font-medium text-zinc-300 hover:bg-white/5")}
    </nav>
  </header>;
}
