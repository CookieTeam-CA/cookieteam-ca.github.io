"use client";

import Link from "next/link";
import { useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { animate, motion, useReducedMotion, type Variants } from "motion/react";
import type { Axis, Item, Ref } from "@/app/stats/lib/wrapped-types";
import { MinecraftIcon } from "@/app/stats/components/MinecraftIcon";
import { clock, day, n, nd, wrappedHref } from "../lib/format";
import { axisNames } from "../lib/types";
import { headUrl, plainName } from "../lib/skins";
import { StoryContext } from "./Story";

const ease = [0.22, 1, 0.36, 1] as const;
export const rise: Variants = { hidden: { opacity: 0, y: 16 }, shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease } } };
const word: Variants = { hidden: { y: "105%" }, shown: { y: 0, transition: { duration: 0.75, ease } } };

/** The headline of a chapter. Words rise out of their own line. When one is wider than the line, like a long name, all of it gets smaller. */
export function Title({ children, level = 2 }: { children: string; level?: 1 | 2 }) {
  const Tag = level === 1 ? motion.h1 : motion.h2, ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = ref.current;
    if (!title) return;
    let width = 0;
    const fit = () => {
      width = title.clientWidth;
      title.style.fontSize = "";
      const widest = Math.max(...Array.from(title.querySelectorAll<HTMLElement>(".wr-word"), part => part.offsetWidth));
      if (width && widest > width) title.style.fontSize = `${Math.floor(parseFloat(getComputedStyle(title).fontSize) * (width - 1) / widest * 10) / 10}px`;
    };
    fit();
    const observer = new ResizeObserver(() => { if (title.clientWidth !== width) fit(); });
    observer.observe(title);
    let mounted = true;
    document.fonts.ready.then(() => { if (mounted) fit(); });
    return () => { mounted = false; observer.disconnect(); };
  }, [children]);
  return <Tag ref={ref} className="wr-title" aria-label={children} variants={{ shown: { transition: { staggerChildren: 0.045 } } }}>
    {children.split(" ").map((part, index) => <span key={index} className="wr-word" aria-hidden="true"><motion.span variants={word}>{part}</motion.span>{" "}</span>)}
  </Tag>;
}
export const Text = ({ children }: { children: ReactNode }) => <motion.p className="wr-text" variants={rise}>{children}</motion.p>;
export const Rise = ({ children, className }: { children: ReactNode; className?: string }) => <motion.div className={className} variants={rise}>{children}</motion.div>;

export function Figure({ value, unit, digits = false }: { value: number; unit: string; digits?: boolean }) {
  const ref = useRef<HTMLSpanElement>(null), reduced = useReducedMotion(), format = digits ? nd : n;
  useEffect(() => {
    if (reduced || !ref.current) return;
    const element = ref.current;
    element.textContent = format(0);
    const controls = animate(0, value, { duration: 1.8, delay: 0.5, ease: [0.16, 1, 0.3, 1], onUpdate: current => { element.textContent = format(value < 100 && !digits ? Math.round(current) : current); }, onComplete: () => { element.textContent = format(value); } });
    return () => controls.stop();
  }, [value, reduced, format, digits]);
  return <motion.p className="wr-figure" data-long={value >= 100000 || undefined} variants={rise}><span className="wr-figure-size" aria-hidden="true">{format(value)}</span><span ref={ref} className="wr-figure-value" aria-hidden="true">{format(value)}</span><span className="sr-only">{format(value)}</span> <small>{unit}</small></motion.p>;
}

export function Head({ player, size = 32 }: { player: Ref; size?: number }) {
  const [failed, setFailed] = useState(false);
  return <span className="wr-head" style={{ width: size, height: size }} aria-hidden="true">
    {failed ? plainName(player.name)[0]?.toUpperCase()
      // eslint-disable-next-line @next/next/no-img-element
      : <img src={headUrl(player.uuid)} alt="" width={size} height={size} onError={() => setFailed(true)} />}
  </span>;
}
export const Player = ({ player, known = true }: { player: Ref; known?: boolean }) => known ? <Link className="wr-player" href={wrappedHref(player.name)}>{player.name}</Link> : <strong className="wr-strong">{player.name}</strong>;

export type Row = { key: string; icon?: ReactNode; label: ReactNode; note?: ReactNode; value: ReactNode; share?: number };
/** A ranked list; `share` (0 to 1) adds a thin bar. The first row leads. */
export function Rows({ rows, label }: { rows: Row[]; label: string }) {
  return <motion.ol className="wr-rows" aria-label={label} variants={{ shown: { transition: { staggerChildren: 0.07 } } }}>
    {rows.map((row, index) => <motion.li key={row.key} variants={rise} data-lead={index === 0 && row.share !== undefined || undefined}>
      {row.icon}<span className="wr-row-label">{row.label}{row.note && <small>{row.note}</small>}</span><span className="wr-row-value">{row.value}</span>
      {row.share !== undefined && <span className="wr-meter" aria-hidden="true"><motion.i variants={{ hidden: { scaleX: 0 }, shown: { scaleX: Math.max(0.006, row.share), transition: { duration: 1, ease, delay: 0.15 } } }} /></span>}
    </motion.li>)}
  </motion.ol>;
}
export const itemRows = (items: Item[], group: string, unit = ""): Row[] => items.map(item => ({ key: item.key, icon: <MinecraftIcon statKey={`minecraft:${group}/minecraft:${item.key}`} size={28} />, label: item.name, value: `${n(item.count)}${unit}`, share: item.count / items[0].count }));

export function LapseCaption({ start, unit }: { start: number; unit: string }) {
  const { onTick } = useContext(StoryContext), dateRef = useRef<HTMLSpanElement>(null), countRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const format = new Intl.DateTimeFormat("de-DE", { day: "2-digit", month: "long", timeZone: "Europe/Berlin" });
    return onTick((hours, cells) => {
      if (dateRef.current) dateRef.current.textContent = format.format(start + hours * 3600000);
      if (countRef.current) countRef.current.textContent = n(cells);
    });
  }, [onTick, start]);
  return <motion.p className="wr-lapse" variants={rise} aria-hidden="true"><span ref={dateRef}>24. Juli</span><span><b ref={countRef}>0</b> {unit}</span></motion.p>;
}

/** Bars per week. The accent marks the weeks the text talks about. */
export function Weeks({ values, start, marked, label }: { values: number[]; start: number; marked: (week: number) => boolean; label: string }) {
  const max = Math.max(...values), month = new Intl.DateTimeFormat("de-DE", { month: "short", timeZone: "Europe/Berlin" });
  const names = values.map((_, week) => month.format(start + week * 604800000));
  return <motion.div className="wr-weeks" role="img" aria-label={`${label}: ${values.map(n).join(", ")}`} variants={{ hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.5, staggerChildren: 0.035 } } }}>
    {values.map((value, week) => <span key={week} title={`Woche ${week + 1}: ${n(value)}`}>
      <span className="wr-week-track"><motion.i data-marked={marked(week) || undefined} style={{ height: value ? `max(3px, ${value / max * 100}%)` : 1 }} variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1, transition: { duration: 0.7, ease } } }} /></span>
      <small>{names[week] !== names[week - 1] ? names[week] : ""}</small>
    </span>)}
  </motion.div>;
}

export function Radar({ axes, other, name, otherName }: { axes: Record<Axis, number>; other?: Record<Axis, number>; name: string; otherName?: string }) {
  const keys = Object.keys(axisNames) as Axis[], at = (index: number, value: number) => { const angle = index / keys.length * Math.PI * 2 - Math.PI / 2; return [Math.cos(angle) * value, Math.sin(angle) * value]; };
  const shape = (values: Record<Axis, number>) => keys.map((key, index) => at(index, Math.max(4, values[key])).map(value => value.toFixed(1)).join(",")).join(" ");
  const ring = (value: number) => keys.map((_, index) => at(index, value).join(",")).join(" ");
  return <motion.div className="wr-radar" variants={rise}>
    <svg viewBox="-165 -125 330 250" role="img" aria-label={`${name}: ${keys.map(key => `${axisNames[key]} ${axes[key]}`).join(", ")}`}>
      {[25, 50, 75, 100].map(value => <polygon key={value} points={ring(value)} className="wr-radar-ring" />)}
      {other && <motion.polygon points={shape(other)} className="wr-radar-other" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1, transition: { delay: 0.9, duration: 0.6 } } }} />}
      <motion.polygon points={shape(axes)} className="wr-radar-shape" variants={{ hidden: { scale: 0, opacity: 0 }, shown: { scale: 1, opacity: 1, transition: { duration: 1, ease } } }} style={{ transformOrigin: "0px 0px", transformBox: "view-box" }} />
      {keys.map((key, index) => { const [x, y] = at(index, 114); return <text key={key} x={x} y={y + 4} textAnchor={Math.abs(x) < 12 ? "middle" : x > 0 ? "start" : "end"}>{axisNames[key]}</text>; })}
    </svg>
    {otherName && <p className="wr-legend"><span><i />{name}</span><span><i data-other />{otherName}</span></p>}
  </motion.div>;
}

type Dot = { uuid: string; title: string; /** 0 to 100 */ at: number };
/** A line with a small mark for every player, the average, and one player on top. */
function Strip({ dots, average, own, ends, label, middle = false }: { dots: Dot[]; average: number; own: number; ends: [string, string]; label: string; middle?: boolean }) {
  return <motion.div className="wr-strip" variants={rise} role="img" aria-label={label}>
    <div className="wr-strip-track" data-middle={middle || undefined}>
      {dots.map((dot, index) => <motion.i key={dot.uuid} title={dot.title} style={{ left: `${dot.at}%` }} variants={{ hidden: { opacity: 0, scaleY: 0 }, shown: { opacity: 1, scaleY: 1, transition: { delay: 0.3 + index * 0.008, duration: 0.4, ease } } }} />)}
      <span className="wr-strip-mark" style={{ left: `${average}%` }}><small>Durchschnitt</small></span>
      <motion.span className="wr-strip-mark" data-own variants={{ hidden: { left: middle ? "50%" : "0%" }, shown: { left: `${own}%`, transition: { duration: 1.2, delay: 0.5, ease } } }}><small>Du</small></motion.span>
    </div>
    <div className="wr-strip-ends"><span>{ends[0]}</span><span>{ends[1]}</span></div>
  </motion.div>;
}
/** Where somebody stands between mining and building. */
export const Balance = ({ dots, average, own }: { dots: (Ref & { share: number })[]; average: number; own: { name: string; share: number } }) =>
  <Strip middle dots={dots.map(({ uuid, name, share }) => ({ uuid, at: share, title: `${name}: ${n(share)} % gebaut` }))} average={average} own={own.share} ends={["Nur abgebaut", "Nur gebaut"]} label={`${own.name}: ${n(own.share)} % gebaut, Durchschnitt ${n(average)} %`} />;
/** Where somebody stands between quiet and chatty. Most write little, so a square root scale keeps them apart. */
export function ChatLine({ dots, average, own }: { dots: (Ref & { count: number })[]; average: number; own: { name: string; count: number } }) {
  const max = Math.max(...dots.map(dot => dot.count)), at = (count: number) => Math.sqrt(count / max) * 100;
  return <Strip dots={dots.map(({ uuid, name, count }) => ({ uuid, at: at(count), title: `${name}: ${n(count)}` }))} average={at(average)} own={at(own.count)} ends={["Wenig geschrieben", "Viel geschrieben"]} label={`${own.name}: ${n(own.count)} Nachrichten, Durchschnitt ${n(average)}`} />;
}

const BEAT = 0.55;
/** Moments in order. The line runs down and every item pops up when the line reaches it. */
export function Timeline({ entries, label }: { entries: { key: string; at: number; icon: string; label: string; note?: string }[]; label: string }) {
  const beat = useReducedMotion() ? 0 : BEAT;
  return <motion.ol className="wr-timeline" aria-label={label} variants={{ shown: {} }}>
    {entries.map((entry, index) => <li key={entry.key}>
      {index < entries.length - 1 && <motion.i className="wr-timeline-line" variants={{ hidden: { scaleY: 0 }, shown: { scaleY: 1, transition: { delay: index * beat + 0.2, duration: beat, ease: "linear" } } }} />}
      <motion.span className="wr-timeline-item" variants={{ hidden: { opacity: 0, scale: 0.3, rotate: -14 }, shown: { opacity: 1, scale: 1, rotate: 0, transition: { delay: index * beat + 0.1, type: "spring", stiffness: 340, damping: 15, opacity: { delay: index * beat + 0.1, duration: 0.15 } } } }}>
        <MinecraftIcon statKey={`minecraft:used/minecraft:${entry.icon}`} size={32} />
        <motion.i className="wr-timeline-ring" variants={{ hidden: { opacity: 0, scale: 1 }, shown: { opacity: [0, 0.9, 0], scale: [1, 1.1, 1.7], transition: { delay: index * beat + 0.15, duration: beat && 0.7, ease: "easeOut" } } }} />
      </motion.span>
      <motion.div variants={{ hidden: { opacity: 0, x: -14 }, shown: { opacity: 1, x: 0, transition: { delay: index * beat + 0.2, duration: 0.5, ease } } }}>
        <strong>{entry.label}{entry.note && <small>{entry.note}</small>}</strong><time dateTime={new Date(entry.at).toISOString()}>{day(entry.at)}, {clock(entry.at)}</time>
      </motion.div>
    </li>)}
  </motion.ol>;
}

/** A smooth closed line around the dial. It never swings past the values, so quiet hours stay on the ring. */
function dialLine(radii: number[]) {
  const count = radii.length, turn = Math.PI * 2 / count, at = (index: number) => radii[(index + count) % count];
  const point = (index: number, radius: number) => { const angle = (index + 0.5) * turn - Math.PI / 2; return `${(Math.cos(angle) * radius).toFixed(2)} ${(Math.sin(angle) * radius).toFixed(2)}`; };
  const slope = (index: number) => { const before = at(index) - at(index - 1), after = at(index + 1) - at(index); return before * after > 0 ? 2 * before * after / (before + after) : 0; };
  return `M${point(0, at(0))}${radii.map((radius, index) => `C${point(index + 1 / 3, radius + slope(index) / 3)} ${point(index + 2 / 3, at(index + 1) - slope(index + 1) / 3)} ${point(index + 1, at(index + 1))}`).join("")}Z`;
}
/** Playtime by hour of the day around a 24 hour dial, midnight on top. */
export function Dial({ hours, peak }: { hours: number[]; peak: number }) {
  const max = Math.max(...hours, 1), radii = hours.map(value => 46 + value / max * 54), line = dialLine(radii), top = (peak + 0.5) * Math.PI / 12 - Math.PI / 2;
  return <motion.svg className="wr-dial" viewBox="-120 -120 240 240" role="img" aria-label={`Am aktivsten um ${peak} Uhr`} variants={rise}>
    <motion.path d={`${line}M46 0A46 46 0 1 0 -46 0A46 46 0 1 0 46 0Z`} className="wr-dial-area" variants={{ hidden: { opacity: 0 }, shown: { opacity: 1, transition: { duration: 0.6, delay: 0.9 } } }} />
    <circle r="46" className="wr-radar-ring" />
    <motion.path d={line} className="wr-dial-line" variants={{ hidden: { pathLength: 0 }, shown: { pathLength: 1, transition: { duration: 1.4, ease } } }} />
    <motion.circle className="wr-dial-peak" cx={Math.cos(top) * radii[peak]} cy={Math.sin(top) * radii[peak]} r="5" variants={{ hidden: { opacity: 0, scale: 0 }, shown: { opacity: 1, scale: 1, transition: { duration: 0.4, delay: 1.2, ease } } }} />
    {hours.map((value, hour) => <rect key={hour} transform={`rotate(${hour * 15 + 7.5})`} x="-9" y="-104" width="18" height="60" fill="transparent"><title>{`${hour} Uhr: ${n(value / 60)} Std.`}</title></rect>)}
    {[0, 6, 12, 18].map(hour => { const angle = hour * Math.PI / 12 - Math.PI / 2; return <text key={hour} x={Math.cos(angle) * 30} y={Math.sin(angle) * 30 + 4} textAnchor="middle">{hour}</text>; })}
  </motion.svg>;
}

/** Weekday by hour. */
export function WeekGrid({ week }: { week: number[][] }) {
  const max = Math.max(...week.flat(), 1);
  return <motion.div className="wr-grid" variants={rise} role="img" aria-label="Spielzeit nach Wochentag und Uhrzeit">
    {["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((name, weekday) => <div key={name}><small>{name}</small>{week[weekday].map((value, hour) => <i key={hour} title={`${name} ${hour} Uhr: ${n(value / 60)} Std.`} style={{ opacity: 0.07 + value / max * 0.93 }} />)}</div>)}
    <div><small />{Array.from({ length: 24 }, (_, hour) => <small key={hour}>{hour % 6 ? "" : hour}</small>)}</div>
  </motion.div>;
}
