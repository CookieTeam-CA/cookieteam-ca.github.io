export type SortOption = { value: string; label: string };
export type CollectionRow = {
  id: string; name: string; href: string; category?: string; description?: string; iconKey?: string;
  achievement?: boolean; player?: { uuid: string; username: string }; heads?: { uuid: string; username: string }[];
  participants?: number; value?: number; statKey?: string; rank?: number | null; points?: number; time?: string | null; completed?: boolean;
  /** Shown in place of the plain value. */
  valueText?: string;
};
export const nameSort: SortOption[] = [{ value: "name_asc", label: "Name: A–Z" }, { value: "name_desc", label: "Name: Z–A" }];
export const rankSort: SortOption[] = [{ value: "rank_asc", label: "Beste Platzierung" }, { value: "rank_desc", label: "Platznummer: höchste zuerst" }];
export const pointSort: SortOption[] = [{ value: "points_desc", label: "Punkte: höchste zuerst" }, { value: "points_asc", label: "Punkte: niedrigste zuerst" }];
export const valueSort: SortOption[] = [{ value: "value_desc", label: "Wert: höchste zuerst" }, { value: "value_asc", label: "Wert: niedrigste zuerst" }];
export const timeSort: SortOption[] = [{ value: "time_asc", label: "Abschluss: früheste zuerst" }, { value: "time_desc", label: "Abschluss: neueste zuerst" }];

const colors: Record<string, string> = {
  mining: "#60a5fa", mined: "#60a5fa", crafting: "#c084fc", crafted: "#c084fc", broken: "#fb7185",
  custom: "#fbbf24", using: "#34d399", used: "#34d399", dropped: "#fb923c", dropping: "#fb923c", pickedup: "#22d3ee", pickingup: "#22d3ee",
  killing: "#f87171", killed: "#f87171", killedby: "#e879f9", story: "#4ade80", adventure: "#fbbf24",
  nether: "#f87171", end: "#c084fc", husbandry: "#a3e635",
};
// The API passes on Minecraft's internal groups. "Custom" is its name for the
// vanilla "General" statistics, so show the names of the German game instead.
const categoryLabels: Record<string, string> = {
  Custom: "Allgemein", Mining: "Abgebaut", Crafting: "Hergestellt", Using: "Benutzt", Broken: "Verbraucht",
  "Picking Up": "Aufgesammelt", Dropping: "Fallen gelassen", Killing: "Getötet", "Killed By": "Getötet von",
};
export const categoryLabel = (category: string) => categoryLabels[category] ?? category;
/** Distances are called "Walk One Cm" internally; their values already carry a unit. */
export const statName = (name: string) => name.replace(/ One Cm$/, "");

// For newer achievements the API only repeats the name ("Unlock the Blowback advancement.").
// These are the texts of the game itself, from its English language file like the API's other texts.
const achievementTexts: Record<string, string> = {
  "minecraft:adventure/blowback": "Kill a Breeze with a deflected Breeze-shot Wind Charge",
  "minecraft:adventure/brush_armadillo": "Get Armadillo Scutes from an Armadillo using a Brush",
  "minecraft:adventure/crafters_crafting_crafters": "Be near a Crafter when it crafts a Crafter",
  "minecraft:adventure/heart_transplanter": "Place a Creaking Heart with the correct alignment between two Pale Oak Log blocks",
  "minecraft:adventure/lighten_up": "Scrape a Copper Bulb with an Axe to make it brighter",
  "minecraft:adventure/minecraft_trials_edition": "Step foot in a Trial Chamber",
  "minecraft:adventure/overoverkill": "Deal 50 hearts of damage in a single hit using the Mace",
  "minecraft:adventure/read_power_of_chiseled_bookshelf": "Read the power signal of a Chiseled Bookshelf using a Comparator",
  "minecraft:adventure/revaulting": "Unlock an Ominous Vault with an Ominous Trial Key",
  "minecraft:adventure/spear_many_mobs": "Hit five mobs in the same Charge attack using the Spear",
  "minecraft:adventure/under_lock_and_key": "Unlock a Vault with a Trial Key",
  "minecraft:adventure/use_lodestone": "Use a Compass on a Lodestone",
  "minecraft:adventure/who_needs_rockets": "Use a Wind Charge to launch yourself upward 8 blocks",
  "minecraft:husbandry/obtain_netherite_hoe": "Use a Netherite Ingot to upgrade a Hoe, and then reevaluate your life choices",
  "minecraft:husbandry/place_dried_ghast_in_water": "Place a Dried Ghast block into water",
  "minecraft:husbandry/remove_wolf_armor": "Remove Wolf Armor from a Wolf using Shears",
  "minecraft:husbandry/repair_wolf_armor": "Fully repair damaged Wolf Armor using Armadillo Scutes",
};
export const achievementText = (id: string, description: string) => /^Unlock the .+ advancement\.$/.test(description) ? achievementTexts[id] : description;

export function categoryColor(category: string): string {
  const key = category.toLowerCase().replace(/[\s_-]/g, "");
  if (colors[key]) return colors[key];
  const palette = ["#60a5fa", "#c084fc", "#34d399", "#fb7185", "#fbbf24", "#22d3ee"];
  let hash = 0;
  for (const char of key) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return palette[hash % palette.length];
}
