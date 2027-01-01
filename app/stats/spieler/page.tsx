import type { Metadata } from "next";
import { playerHref } from "../lib/routes";
import { getDirectory } from "../lib/api";
import { type Query } from "../lib/query";
import { Hero } from "../components/UI";
import Collection from "../components/Collection";
import { nameSort, pointSort, rankSort } from "../lib/collections";
import { CA6_ACHIEVEMENT_TOTAL } from "../lib/achievement-progress";

export const metadata: Metadata = { title: "Spieler", alternates: { canonical: "/stats/spieler" } };
export default async function PlayersPage({ searchParams }: { searchParams: Promise<Query> }) {
  const query = await searchParams;
  const data = await getDirectory(query);
  const rows = data.items.map(player => ({ id: player.uuid, name: player.username, href: playerHref(player.uuid), player,
    rank: player.rank, points: player.points, value: player.legacy_advancement_count,
    valueText: `${player.legacy_advancement_count} / ${CA6_ACHIEVEMENT_TOTAL}`,
  }));
  return <><Hero title="Spieler" description="Alle, die auf CookieAttack 6 gespielt haben, mit ihren Statistiken und Achievements." />
    <Collection rows={rows} data={data} query={query} label="Spieler" placeholder="Minecraft-Name suchen" defaultSort="points_desc"
      sortOptions={[...pointSort, ...nameSort, ...rankSort, { value: "value_desc", label: "Meiste Achievements" }, { value: "value_asc", label: "Wenigste Achievements" }]}
      columns={[{ key: "rank", label: "Platz" }, { key: "points", label: "Punkte" }, { key: "value", label: "Achievements", minor: true }]} />
  </>;
}
