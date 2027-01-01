import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { statHref } from "./lib/routes";
import { getOverview } from "./lib/api";
import { queryText, type Query } from "./lib/query";
import { Hero, Metrics, number } from "./components/UI";
import Podium from "./components/Podium";
import { ItemSlot } from "./components/MinecraftIcon";
import HeadStack from "./components/HeadStack";
import CategoryBadge from "./components/CategoryBadge";
import { statName } from "./lib/collections";
import { queryParams } from "./lib/query";
import { formatStatValue } from "./lib/stat-units";

export const metadata: Metadata = { title: "Übersicht" };

export default async function OverviewPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  if (queryText(query, "search") || queryText(query, "category")) {
    const params = queryParams(query);
    redirect(`/stats/statistiken?${params}`);
  }
  const data = await getOverview();
  const playTimeKey = "minecraft:custom/minecraft:play_time";
  const totalPlayTime = data.totalPlayTime;
  const highlights = ["minecraft:custom/minecraft:play_time", "minecraft:custom/minecraft:jump", "minecraft:mined/minecraft:diamond_ore", "minecraft:custom/minecraft:mob_kills"];
  return <>
    <Hero title="CookieAttack Stats" description="Wer hat auf CookieAttack 6 am meisten gespielt, gebaut und gekämpft?" />
    <Link className="stats-wrapped-link" href="/stats/wrapped"><span><strong>CookieAttack Wrapped</strong>Der Rückblick auf CookieAttack 6</span><span>Ansehen<ArrowRight aria-hidden="true" /></span></Link>
    <Metrics items={[{ label: "Spieler", value: number(data.player_count) }, { label: "Statistiken", value: number(data.stat_count) }, { label: "Gesamte Spielzeit", value: formatStatValue(playTimeKey, totalPlayTime) }, { label: "Vergebene Punkte", value: number(data.total_points) }]} />
    <div className="stats-section-heading"><h2>Die besten Spieler</h2><Link href="/stats/punkte">Ganze Rangliste<ArrowRight aria-hidden="true" /></Link></div>
    <Podium players={data.top3} />
    <div className="stats-section-heading"><h2>Statistiken</h2><Link href="/stats/statistiken">Alle Statistiken<ArrowRight aria-hidden="true" /></Link></div>
    <div className="stats-grid">{highlights.map(key => {
      const info = data.highlights.find(item => item.id === key);
      if (!info) return null;
      return <article className="stats-card" key={key}>
        <div className="stats-card-head"><ItemSlot statKey={key} /><div><h3><Link href={statHref(key)}>{statName(info.display_name)}</Link></h3><CategoryBadge category={info.category} /></div></div>
        <dl><div><dt>Highscore</dt><dd>{formatStatValue(key, info.highest_value)}</dd></div></dl>
        <div className="stats-card-players"><HeadStack players={info.top5} total={info.participants} /></div>
      </article>;
    })}</div>
  </>;
}
