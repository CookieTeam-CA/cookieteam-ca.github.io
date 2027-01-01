import type { CSSProperties } from "react";
import atlas from "../lib/sprites.json";

const categoryItems: Record<string, string> = {
  broken: "anvil", crafted: "crafting_table", mined: "diamond_pickaxe", used: "iron_pickaxe",
  picked_up: "chest", dropped: "hopper", killed: "diamond_sword", killed_by: "skeleton_skull",
  custom: "recovery_compass", story: "crafting_table", adventure: "diamond_sword", nether: "netherrack",
  end: "end_stone", husbandry: "hay_block", mining: "diamond_pickaxe", crafting: "crafting_table",
};
const customItems: Record<string, string> = {
  jump: "rabbit_foot", play_time: "clock", total_world_time: "clock", sneak_time: "clock", time_since_death: "clock", time_since_rest: "red_bed",
  walk_one_cm: "iron_boots", sprint_one_cm: "diamond_boots", crouch_one_cm: "iron_boots", climb_one_cm: "ladder", fall_one_cm: "feather",
  fly_one_cm: "feather", aviate_one_cm: "elytra", swim_one_cm: "turtle_helmet", walk_on_water_one_cm: "water_bucket", walk_under_water_one_cm: "water_bucket",
  boat_one_cm: "oak_boat", minecart_one_cm: "minecart", horse_one_cm: "saddle", pig_one_cm: "carrot_on_a_stick", strider_one_cm: "warped_fungus_on_a_stick",
  happy_ghast_one_cm: "white_harness", nautilus_one_cm: "nautilus_shell",
  deaths: "skeleton_skull", damage_dealt: "diamond_sword", damage_dealt_absorbed: "diamond_sword", damage_dealt_resisted: "diamond_sword",
  damage_taken: "shield", damage_blocked_by_shield: "shield", damage_absorbed: "golden_apple", damage_resisted: "iron_chestplate",
  mob_kills: "diamond_sword", player_kills: "iron_sword", fish_caught: "fishing_rod", animals_bred: "hay_block", leave_game: "oak_door", drop: "hopper",
  bell_ring: "bell", clean_armor: "cauldron", clean_banner: "white_banner", clean_shulker_box: "shulker_box", eat_cake_slice: "cake", enchant_item: "enchanting_table",
  fill_cauldron: "cauldron", use_cauldron: "cauldron", interact_with_brewingstand: "brewing_stand", open_enderchest: "ender_chest",
  play_noteblock: "note_block", tune_noteblock: "note_block", play_record: "jukebox", pot_flower: "flower_pot", raid_trigger: "ominous_bottle", raid_win: "ominous_bottle",
  sleep_in_bed: "red_bed", talked_to_villager: "villager_spawn_egg", traded_with_villager: "emerald", target_hit: "target",
};
// The icons the game shows for its achievements, where the atlas has them.
const achievementItems: Record<string, string> = {
  mine_stone: "wooden_pickaxe", upgrade_tools: "stone_pickaxe", smelt_iron: "iron_ingot", iron_tools: "iron_pickaxe", obtain_armor: "iron_chestplate",
  lava_bucket: "lava_bucket", deflect_arrow: "shield", form_obsidian: "obsidian", mine_diamond: "diamond", shiny_gear: "diamond_chestplate",
  enchant_item: "enchanted_book", enter_the_nether: "flint_and_steel", follow_ender_eye: "ender_eye", enter_the_end: "end_stone",
  find_fortress: "nether_bricks", return_to_sender: "fire_charge", fast_travel: "map", obtain_ancient_debris: "ancient_debris", netherite_armor: "netherite_chestplate",
  obtain_blaze_rod: "blaze_rod", brew_potion: "brewing_stand", create_beacon: "nether_star", create_full_beacon: "nether_star", get_wither_skull: "wither_skeleton_skull",
  summon_wither: "nether_star", explore_nether: "netherite_boots", find_bastion: "polished_blackstone_bricks", loot_bastion: "chest",
  obtain_crying_obsidian: "crying_obsidian", distract_piglin: "gold_ingot", kill_dragon: "dragon_head", respawn_dragon: "end_crystal", dragon_egg: "dragon_egg",
  dragon_breath: "dragon_breath", levitate: "shulker_shell", enter_end_gateway: "ender_pearl", find_end_city: "purpur_block", elytra: "elytra",
  plant_seed: "wheat_seeds", breed_an_animal: "golden_carrot", tame_an_animal: "lead", fishy_business: "fishing_rod", tactical_fishing: "pufferfish_bucket",
  tadpole_in_a_bucket: "tadpole_bucket", axolotl_in_a_bucket: "axolotl_bucket", safely_harvest_honey: "honey_bottle", silk_touch_nest: "bee_nest",
  wax_on: "honeycomb", wax_off: "stone_axe", make_a_sign_glow: "glow_ink_sac", ride_a_boat_with_a_goat: "oak_boat", leash_all_frog_variants: "lead",
  froglights: "verdant_froglight", allay_deliver_item_to_player: "cookie", obtain_sniffer_egg: "sniffer_egg", plant_any_sniffer_seed: "torchflower_seeds",
  obtain_netherite_hoe: "netherite_hoe", remove_wolf_armor: "shears", repair_wolf_armor: "wolf_armor", place_dried_ghast_in_water: "dried_ghast",
  throw_trident: "trident", adventuring_time: "diamond_boots", blowback: "wind_charge", brush_armadillo: "armadillo_scute", craft_decorated_pot_using_only_sherds: "decorated_pot",
  fall_from_world_height: "water_bucket", crafters_crafting_crafters: "crafter", trim_with_any_armor_pattern: "dune_armor_trim_smithing_template",
  heart_transplanter: "creaking_heart", hero_of_the_village: "emerald", summon_iron_golem: "carved_pumpkin", kill_mob_near_sculk_catalyst: "sculk_catalyst",
  walk_on_powder_snow_with_leather_boots: "powder_snow_bucket", lighten_up: "copper_bulb", minecraft_trials_edition: "trial_key", ol_betsy: "crossbow",
  overoverkill: "mace", totem_of_undying: "totem_of_undying", read_power_of_chiseled_bookshelf: "chiseled_bookshelf", salvage_sherd: "brush", revaulting: "ominous_trial_key",
  avoid_vibration: "sculk_sensor", sniper_duel: "arrow", play_jukebox_in_meadows: "jukebox", honey_block_slide: "honey_block", lightning_rod_with_villager_no_fire: "lightning_rod",
  sleep_in_bed: "red_bed", shoot_arrow: "bow", under_lock_and_key: "trial_key", use_lodestone: "lodestone", trade: "emerald", who_needs_rockets: "wind_charge",
};
export function MinecraftIcon({ statKey, category, achievement = false, size = 40 }: { statKey?: string; category?: string; achievement?: boolean; size?: number }) {
  const segments = statKey?.replaceAll("minecraft:", "").split("/") ?? [];
  const group = segments[0] ?? category?.toLowerCase() ?? "custom";
  const item = segments.at(-1) ?? "";
  const sprites = atlas.sprites as Record<string, number[]>;
  const name = achievement ? achievementItems[item] ?? categoryItems[group] : group === "custom" ? customItems[item] ?? item.replace(/^(interact_with|open|inspect)_/, "") : item;
  const position = sprites[name ?? ""] ?? sprites[categoryItems[group] ?? "recovery_compass"] ?? sprites.stone;
  const style: CSSProperties = {
    width: size, height: size,
    backgroundImage: "url('/minecraft/sprites.webp')",
    backgroundSize: `${atlas.columns * size}px ${atlas.rows * size}px`,
    backgroundPosition: `-${position[0] * size}px -${position[1] * size}px`,
  };
  return <span className="stats-minecraft-icon" aria-hidden="true" style={style} />;
}
/** An item in an inventory slot, the frame every item has on the stats pages. */
export function ItemSlot({ large = false, ...icon }: { statKey?: string; achievement?: boolean; large?: boolean }) {
  return <span className={`stats-slot${large ? " stats-slot-large" : ""}`} aria-hidden="true"><MinecraftIcon {...icon} size={large ? 48 : 28} /></span>;
}
