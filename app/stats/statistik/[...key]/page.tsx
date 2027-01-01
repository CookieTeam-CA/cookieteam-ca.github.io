import { decodeKey, statHref } from "../../lib/routes";
import { getStatBoard } from "../../lib/api";
import { type Query } from "../../lib/query";
import { BackLink, Hero, Metrics, number } from "../../components/UI";
import { ItemSlot } from "../../components/MinecraftIcon";
import { categoryLabel, statName } from "../../lib/collections";
import Leaderboard from "../../components/Leaderboard";
import { formatStatValue } from "../../lib/stat-units";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ key: string[] }>; searchParams: Promise<Query> }) {
  const key = decodeKey((await params).key);
  const data = await getStatBoard(key, await searchParams);
  const label = statName(data.metadata.display_name);
  return { title: label, alternates: { canonical: statHref(key) } };
}

export default async function StatPage({ params, searchParams }: { params: Promise<{ key: string[] }>; searchParams: Promise<Query> }) {
  const [route, query] = await Promise.all([params, searchParams]);
  const key = decodeKey(route.key);
  const data = await getStatBoard(key, query);
  const info = data.metadata;
  const entries = data.items;
  return <><BackLink href="/stats/statistiken">Alle Statistiken</BackLink>
    <Hero icon={<ItemSlot statKey={key} large />} title={statName(info.display_name)} description={`${categoryLabel(info.category)} · Der höchste Wert gewinnt`} />
    <Metrics items={[{ label: "Spieler", value: number(data.summary.participants) }, { label: "Höchster Wert", value: formatStatValue(key, data.summary.maximum) }, { label: "Summe", value: formatStatValue(key, data.summary.sum) }, { label: "Durchschnitt", value: formatStatValue(key, data.summary.average) }]} />
    <Leaderboard listOnly entries={entries} data={data} query={query} statKey={key} maximum={data.summary.maximum} /></>;
}
