import type { Axis } from "@/app/stats/lib/wrapped-types";

export const axisNames: Record<Axis, string> = { mining: "Abbauen", building: "Bauen", fighting: "Kämpfen", exploring: "Reisen", trading: "Handeln", farming: "Ernten", crafting: "Craften" };
/** Play styles as animals: gender neutral, and each does what the player does. */
export const styles: Record<Axis, { name: string; article: string; text: string }> = {
  mining: { name: "Maulwurf", article: "ein", text: "Du hast pro Stunde mehr abgebaut als die meisten anderen." },
  building: { name: "Biber", article: "ein", text: "Du hast pro Stunde mehr Blöcke gesetzt als die meisten anderen." },
  fighting: { name: "Wolf", article: "ein", text: "Du hast pro Stunde mehr gekämpft als die meisten anderen." },
  exploring: { name: "Zugvogel", article: "ein", text: "Du warst mehr unterwegs als die meisten anderen." },
  trading: { name: "Fuchs", article: "ein", text: "Du hast mehr mit Villagern gehandelt als die meisten anderen." },
  farming: { name: "Biene", article: "eine", text: "Du hast pro Stunde mehr geerntet als die meisten anderen." },
  crafting: { name: "Ameise", article: "eine", text: "Du hast pro Stunde mehr gecraftet als die meisten anderen." },
};

/** What a player did, as the rest of a sentence that starts with their name. */
export const deeds: Record<string, string> = {
  "minecraft:nether/netherite_armor": "hatte die erste volle Netherite-Rüstung",
  "minecraft:nether/summon_wither": "hat den ersten Wither gespawnt",
  "minecraft:nether/create_full_beacon": "hatte das erste volle Beacon",
  "minecraft:story/enter_the_end": "war als Erstes im End",
  "minecraft:end/kill_dragon": "hat den Enderdrachen besiegt",
  "minecraft:end/elytra": "hatte die erste Elytra",
  "minecraft:adventure/adventuring_time": "hat als Erstes alle Biome besucht",
  "minecraft:husbandry/remove_wolf_armor": "hat einem Wolf mit der Schere die Rüstung abgenommen",
  "minecraft:husbandry/ride_a_boat_with_a_goat": "ist mit einer Ziege Boot gefahren",
  "minecraft:end/dragon_breath": "hat Drachenatem abgefüllt",
  "minecraft:adventure/fall_from_world_height": "hat einen Sturz vom Himmel bis zum Bedrock überlebt",
  "minecraft:adventure/crafters_crafting_crafters": "hat einen Crafter von einem Crafter craften lassen",
  "minecraft:adventure/read_power_of_chiseled_bookshelf": "hat ein Bücherregal mit einem Comparator ausgelesen",
  "minecraft:husbandry/leash_all_frog_variants": "hatte jede Froschart an der Leine",
  "minecraft:husbandry/froglights": "hatte alle Froschlichter im Inventar",
};
