import { advancementHref, decodeKey } from "../../lib/routes";
import { getAdvancementBoard } from "../../lib/api";
import { type Query } from "../../lib/query";
import { BackLink, date, Hero, Metrics, number } from "../../components/UI";
import { ItemSlot } from "../../components/MinecraftIcon";
import { achievementText } from "../../lib/collections";
import Leaderboard from "../../components/Leaderboard";

export async function generateMetadata({ params, searchParams }: { params: Promise<{ key: string[] }>; searchParams: Promise<Query> }) {
  const key = decodeKey((await params).key);
  const data = await getAdvancementBoard(key, await searchParams);
  const label = data.metadata.display_name;
  return { title: label, alternates: { canonical: advancementHref(key) } };
}

export default async function AchievementPage({ params, searchParams }: { params: Promise<{ key: string[] }>; searchParams: Promise<Query> }) {
  const [route, query] = await Promise.all([params, searchParams]);
  const key = decodeKey(route.key);
  const data = await getAdvancementBoard(key, query);
  const info = data.metadata;
  const entries = data.items;
  return <><BackLink href="/stats/achievements">Alle Achievements</BackLink>
    <Hero icon={<ItemSlot statKey={key} achievement large />} title={info.display_name} description={achievementText(key, info.description)} />
    <Metrics items={[{ label: "Abgeschlossen von", value: `${number(data.summary.participants)} Spielern` }, { label: "Zuerst geschafft", value: data.summary.first_player?.username ?? "–" }, { label: "Erster Abschluss", value: date(data.summary.first_completed_at) }]} />
    <Leaderboard listOnly entries={entries} data={data} query={query} achievement /></>;
}
