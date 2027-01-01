import { advancementHref, statHref } from "../lib/routes";
import { getStats, getAdvancements } from "../lib/api";
import type { Query } from "../lib/query";
import Collection from "./Collection";
import { achievementText, nameSort, statName, valueSort } from "../lib/collections";

export default async function Catalog({ query, achievement = false }: { query: Query; achievement?: boolean }) {
  const data = achievement ? await getAdvancements(query) : await getStats(query);
  const rows = data.items.map(item => ({
    id: item.id, name: achievement ? item.display_name : statName(item.display_name), href: achievement ? advancementHref(item.id) : statHref(item.id),
    category: "tab" in item ? item.tab : item.category, iconKey: item.id, achievement,
    description: "description" in item ? achievementText(item.id, item.description) : undefined,
    heads: item.top5, participants: item.participants, value: "highest_value" in item ? item.highest_value : undefined, statKey: achievement ? undefined : item.id,
  }));
  const sortOptions = [...nameSort, { value: "category_asc", label: achievement ? "Nach Tab" : "Nach Kategorie" }, { value: "participants_desc", label: "Meiste Spieler" }, { value: "participants_asc", label: "Wenigste Spieler" }, ...(!achievement ? valueSort.map(option => ({ ...option, label: option.label.replace("Wert", "Highscore") })) : [])];
  return <Collection rows={rows} data={data} query={query} categories
    label={achievement ? "Achievements" : "Statistiken"} placeholder={achievement ? "Achievement suchen" : "Statistik suchen"}
    sortOptions={sortOptions} columns={[{ key: "category", label: achievement ? "Tab" : "Kategorie", minor: true }, { key: "participants", label: "Spieler", minor: true }, ...(!achievement ? [{ key: "value" as const, label: "Highscore" }] : [])]} />;
}
