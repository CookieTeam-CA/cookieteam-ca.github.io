import Link from "next/link";
import { ChevronDown, ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";
import AnimatedNumber from "./AnimatedNumber";

const numberFormatter = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 });
const dateFormatter = new Intl.DateTimeFormat("de-DE", { dateStyle: "medium", timeStyle: "medium", timeZone: "Europe/Berlin" });
export const number = (value: number) => numberFormatter.format(value);
export const date = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? dateFormatter.format(new Date(value)) : "–";

export function Hero({ title, description, icon }: { title: string; description?: string; icon?: ReactNode }) {
  return <div className="stats-hero">{icon}<div><h1>{title.startsWith("Cookie") ? <><span>Cookie</span>{title.slice(6)}</> : title}</h1>{description && <p className="stats-description">{description}</p>}</div></div>;
}
export function Rules() {
  return <details className="stats-rules"><summary>So werden Punkte vergeben<ChevronDown aria-hidden="true" /></summary>
    <dl>
      <div><dt>Statistiken</dt><dd>Platz 1 erhält 5 Punkte, Platz 2 erhält 3 und Platz 3 erhält 1 Punkt. Nur Werte größer als 0 zählen.</dd></div>
      <div><dt>Achievements</dt><dd>Der früheste Abschluss gewinnt. Platz 1 erhält 5 Punkte, Platz 2 und 3 erhalten je 3.</dd></div>
      <div><dt>Gleichstand</dt><dd>Bei gleichen Werten oder Zeiten entscheidet der Spielername nach Alphabet.</dd></div>
    </dl>
  </details>;
}
export function Metrics({ items }: { items: { label: string; value: ReactNode }[] }) {
  return <div className="stats-metrics">{items.map(item => <div key={item.label}><span>{item.label}</span><strong>{typeof item.value === "number" || typeof item.value === "string" && /^[-+\d.,\s%]+$/.test(item.value) ? <AnimatedNumber value={item.value} /> : item.value}</strong></div>)}</div>;
}
export function BackLink({ href, children }: { href: string; children: ReactNode }) {
  return <Link className="stats-back" href={href}><ChevronLeft aria-hidden="true" />{children}</Link>;
}
export function Empty({ children = "Keine Einträge gefunden." }: { children?: ReactNode }) { return <div className="stats-empty">{children}</div>; }
