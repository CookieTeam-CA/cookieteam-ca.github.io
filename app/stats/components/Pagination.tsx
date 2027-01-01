"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useOptimistic, useTransition, type MouseEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { pageNumbers } from "../lib/pages";
import { queryParams, type Query } from "../lib/query";

const formatter = new Intl.NumberFormat("de-DE");
const number = (value: number) => formatter.format(value);

/** `target` is the id of the element the paginated list starts with. */
export default function Pagination({ page, total, size, pages, query, prefix = "", label, target }: { page: number; total: number; size: number; pages: number; query: Query; prefix?: string; label: string; target: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [current, setCurrent] = useOptimistic(page);
  if (pages <= 1) return null;

  const href = (value: number) => {
    const params = queryParams(query);
    if (value > 1) params.set(`${prefix}page`, String(value)); else params.delete(`${prefix}page`);
    return `${pathname}${params.size ? `?${params}` : ""}`;
  };
  function open(event: MouseEvent, value: number) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    if (value === current) return;
    // Go back to the start of this list, and only if it has left the screen.
    const start = document.getElementById(target);
    if (start && start.getBoundingClientRect().top < parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop || "0")) {
      start.scrollIntoView({ block: "start", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    }
    startTransition(() => {
      setCurrent(value);
      router.push(href(value), { scroll: false });
    });
  }
  const step = (value: number, text: string, icon: ReactNode) => value < 1 || value > pages
    ? <span className="stats-page" aria-disabled="true">{icon}</span>
    : <Link prefetch={false} className="stats-page" href={href(value)} aria-label={text} title={text} onClick={event => open(event, value)}>{icon}</Link>;

  return <div className="stats-pagination" aria-busy={pending}>
    <span>{number((current - 1) * size + 1)}–{number(Math.min(current * size, total))} von {number(total)}</span>
    <nav aria-label={`${label}: Seiten`}>
      {step(current - 1, "Vorherige Seite", <ChevronLeft aria-hidden="true" />)}
      {pageNumbers(current, pages).map((item, index) => item === null
        ? <span key={`gap-${index}`} className="stats-page-gap" aria-hidden="true">…</span>
        : <Link prefetch={false} key={item} className="stats-page" href={href(item)} aria-label={`Seite ${number(item)}`} aria-current={item === current ? "page" : undefined} onClick={event => open(event, item)}>{number(item)}</Link>)}
      {step(current + 1, "Nächste Seite", <ChevronRight aria-hidden="true" />)}
    </nav>
    <span className="sr-only" role="status">{pending ? "Seite wird geladen" : `Seite ${number(page)} von ${number(pages)}`}</span>
  </div>;
}
