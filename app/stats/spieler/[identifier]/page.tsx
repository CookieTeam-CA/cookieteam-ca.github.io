import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { advancementHref, playerHref, statHref } from "../../lib/routes";
import { getProfile } from "../../lib/api";
import { type Query } from "../../lib/query";
import { BackLink, date, number } from "../../components/UI";
import PlayerVisual from "../../components/PlayerVisual";
import Collection from "../../components/Collection";
import { achievementText, nameSort, rankSort, statName, timeSort, valueSort } from "../../lib/collections";
import { findPlayer } from "@/app/(wrapped)/stats/wrapped/lib/data";
import { wrappedHref } from "@/app/(wrapped)/stats/wrapped/lib/format";
import { achievementPercentage, CA6_ACHIEVEMENT_TOTAL } from "../../lib/achievement-progress";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ identifier: string }>; searchParams: Promise<Query> }) {
  const { identifier } = await params;
  const player = await getProfile(identifier, await searchParams);
  return { title: player.username, alternates: { canonical: playerHref(identifier) } };
}

export default async function PlayerPage({ params, searchParams }: { params: Promise<{ identifier: string }>; searchParams: Promise<Query> }) {
  const [route, query] = await Promise.all([params, searchParams]);
  const player = await getProfile(route.identifier, query);
  const stats = player.stats.items.map(item => ({
    id: item.id, name: statName(item.display_name), href: statHref(item.id), iconKey: item.id, statKey: item.id,
    category: item.category, value: item.value, rank: item.rank,
  }));
  const pointBreakdown = (["stats", "advancements"] as const).map(kind => ({
    kind, label: kind === "stats" ? "Statistiken" : "Achievements",
    total: kind === "stats" ? player.stat_points : player.advancement_points,
    placements: player.placements[kind].map(placement => ({ ...placement,
      perPlace: placement.count ? placement.points / placement.count : (kind === "advancements" ? [5, 3, 3] : [5, 3, 1])[placement.rank - 1],
    })),
  }));
  const achievements = player.advancements.items.map(item => ({
    id: item.id, name: item.display_name, href: advancementHref(item.id), iconKey: item.id,
    achievement: true, category: item.tab, description: achievementText(item.id, item.description), completed: item.completed,
    time: item.display_unlocked_at, rank: item.rank,
  }));
  const completion = achievementPercentage(player.legacy_advancement_count);
  return <>
    <BackLink href="/stats/spieler">Alle Spieler</BackLink>
    <div className={`stats-profile-hero podium-${player.rank}`}>
      <div><h1>{player.username}</h1>
        <p className="stats-profile-score"><span>Platz {number(player.rank)}</span><span>{number(player.points)} Punkte</span></p>
        <p className="stats-muted">Zuletzt synchronisiert: {date(player.last_sync)}</p></div>
      <PlayerVisual uuid={player.uuid} username={player.username} skin interactive priority />
    </div>
    {findPlayer(player.uuid) && <Link className="stats-wrapped-link" href={wrappedHref(findPlayer(player.uuid)!.name)}><span><strong>Wrapped von {player.username}</strong>Der persönliche Rückblick auf CookieAttack 6</span><span>Ansehen<ArrowRight aria-hidden="true" /></span></Link>}
    <section className="stats-point-breakdown" aria-label="Zusammensetzung der Punkte">
      {pointBreakdown.map(group => <div key={group.kind}>
        <h2>{group.label}<span>{number(group.total)} Punkte</span></h2>
        <ul>{group.placements.map(placement => <li key={placement.rank}>
          <span className={`stats-rank podium-${placement.rank}`}>{placement.rank}. Platz</span>
          <span>{number(placement.count)} × {placement.perPlace}</span>
          <strong>{number(placement.points)}</strong>
        </li>)}</ul>
      </div>)}
    </section>
    <section aria-label="Spielerstatistiken"><div className="stats-section-heading"><h2>Statistiken</h2></div>
      <Collection rows={stats} data={player.stats} query={query} label="Statistiken" categories placeholder="Statistik suchen" defaultSort="value_desc" defaultView="list"
        sortOptions={[...valueSort, ...rankSort, ...nameSort, { value: "category_asc", label: "Nach Kategorie" }]}
        columns={[{ key: "category", label: "Kategorie", minor: true }, { key: "value", label: "Wert" }, { key: "rank", label: "Platz" }]} />
    </section>
    <section aria-label="Spieler-Achievements"><div className="stats-section-heading"><h2>Achievements</h2><span className="stats-muted">{number(player.legacy_advancement_count)} von {number(CA6_ACHIEVEMENT_TOTAL)} abgeschlossen ({number(completion)} %)</span></div>
      <div className="stats-progress" role="progressbar" aria-label="Achievement-Fortschritt" aria-valuenow={completion} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${Math.min(completion, 100)}%` }} /></div>
      <Collection rows={achievements} data={player.advancements} query={query} prefix="achievements_" label="Achievements" categories placeholder="Achievement suchen" defaultSort="time_desc"
        sortOptions={[...timeSort, ...nameSort, ...rankSort, { value: "completed_desc", label: "Abgeschlossene zuerst" }, { value: "completed_asc", label: "Offene zuerst" }, { value: "category_asc", label: "Tab: A–Z" }]}
        columns={[{ key: "category", label: "Tab", minor: true }, { key: "completed", label: "Status", minor: true }, { key: "time", label: "Abgeschlossen", minor: true }, { key: "rank", label: "Platz" }]} />
    </section>
  </>;
}
