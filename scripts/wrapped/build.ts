/**
 * Builds the frozen data behind /stats/wrapped. See README, "CookieAttack Wrapped".
 *   bun run wrapped:build --lands <lands.db> [--coreprotect <database.db|coreprotect.json>] [--cache <dir>]
 */
import { isBedrock } from "../../app/(wrapped)/stats/wrapped/lib/skins";
import { Database } from "bun:sqlite";
import { copyFileSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import sharp from "sharp";
import type { Axis, ClaimLapse, CloseUp, Feat, Frame, GlobalWrapped, Heat, Item, Land, PlayerCore, PlayerWrapped, Ref, Spot, Travel, WorldName } from "../../app/stats/lib/wrapped-types";
import { readCoreProtect, type CoreProtectData } from "./coreprotect";
import { SEASON_START } from "./season";

const { values: args } = parseArgs({ options: { lands: { type: "string" }, coreprotect: { type: "string" }, cache: { type: "string" } } });
if (!args.lands) throw new Error("--lands <lands.db> is required");
const API = process.env.STATS_API_URL ?? "https://capi.cookieattack.de";
const MAP = process.env.MAP_URL ?? "https://map.cookieattack.de";
const LANG = "https://raw.githubusercontent.com/InventivetalentDev/minecraft-assets/1.21.11/assets/minecraft/lang/de_de.json";
const root = join(import.meta.dir, "../..");
const publicDir = join(root, "public/wrapped"), dataDir = join(root, "app/stats/data");
if (args.cache) mkdirSync(args.cache, { recursive: true });

async function download(url: string): Promise<Uint8Array | null> {
  const file = args.cache && join(args.cache, Bun.hash(url).toString(36));
  if (file && existsSync(file)) { const bytes = await Bun.file(file).bytes(); return bytes.length ? bytes : null; }
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
      if (!response.ok && response.status !== 404) throw new Error(`${url}: ${response.status}`);
      const bytes = response.ok ? await response.bytes() : null;
      if (file) await Bun.write(file, bytes ?? "");
      return bytes;
    } catch (error) { if (attempt === 4) throw error; await Bun.sleep(1000 * attempt); }
  }
}
async function json<T>(url: string): Promise<T> {
  const bytes = await download(url);
  if (!bytes) throw new Error(`${url} was not found`);
  return JSON.parse(new TextDecoder().decode(bytes));
}
async function mapLimit<T, R>(items: T[], limit: number, run: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: limit }, async () => { while (next < items.length) { const index = next++; results[index] = await run(items[index]); } }));
  return results;
}
const sum = (values: Iterable<number>) => { let total = 0; for (const value of values) total += value; return total; };
const short = (key: string) => key.replaceAll("minecraft:", "");
const round = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits;

// ---------- Sources ----------
type Raw = { uuid: string; username: string; last_sync: string | null; stats: Record<string, number>; feats: { achievement: string; display_name: string; description: string; unlocked_at: string | null }[]; points: number; rank: number };
type DirectoryPage = { items: { uuid: string; username: string; points: number; rank: number; last_sync: string | null }[]; total_pages: number };
const directory: DirectoryPage["items"] = [];
for (let page = 1, pages = 1; page <= pages; page++) {
  const result = await json<DirectoryPage>(`${API}/ca6/players/directory?limit=100&page=${page}`);
  directory.push(...result.items); pages = result.total_pages;
}
const players: Raw[] = await mapLimit(directory, 6, async entry => {
  const [stats, feats] = await Promise.all([
    json<{ stats: Record<string, number> }>(`${API}/ca6/players/${entry.uuid}/stats`),
    json<{ advancements: Raw["feats"] }>(`${API}/ca6/players/${entry.uuid}/advancements`),
  ]);
  return { ...entry, stats: Object.fromEntries(Object.entries(stats.stats).map(([key, value]) => [short(key), value])), feats: feats.advancements };
});
const visible = new Set<string>();
for (let page = 1, pages = 1; page <= pages; page++) {
  const result = await json<{ items: { id: string }[]; total_pages: number }>(`${API}/ca6/advancements?limit=100&page=${page}`);
  result.items.forEach(item => visible.add(item.id)); pages = result.total_pages;
}
console.log(`${players.length} Spieler, ${visible.size} Achievements`);
const german = await json<Record<string, string>>(LANG);
const itemName = (id: string) => german[`block.minecraft.${id}`] ?? german[`item.minecraft.${id}`] ?? german[`entity.minecraft.${id}`] ?? id.replaceAll("_", " ").replace(/\b\w/g, letter => letter.toUpperCase());
const feat = (raw: Raw["feats"][number]): Feat => {
  // The API still uses the old id of this one advancement.
  const key = `advancements.${short(raw.achievement).replaceAll("/", ".")}`.replace("read_power_of", "read_power_from").replace("obtain_netherite_hoe", "netherite_hoe");
  return { key: raw.achievement, title: german[`${key}.title`] ?? raw.display_name, description: german[`${key}.description`] ?? raw.description, at: Date.parse(raw.unlocked_at!) };
};
const refs = new Map<string, Ref>(players.map(player => [player.uuid, { uuid: player.uuid, name: player.username }]));

// ---------- Lands ----------
/** Lands that stay in Wrapped, but without their name. */
const HIDDEN_LAND_NAMES = new Set(["Gazastreifen"]);
const db = new Database(args.lands, { readonly: true });
const worldNames = new Map((db.query("SELECT ulid, name FROM lands_worlds").all() as { ulid: string; name: WorldName }[]).map(row => [row.ulid, row.name]));
const bedrockSkins = new Map<string, string>();
for (const row of db.query("SELECT uuid, name, skin FROM lands_players").all() as { uuid: string; name: string; skin: string | null }[]) {
  if (!refs.has(row.uuid)) refs.set(row.uuid, { uuid: row.uuid, name: row.name });
  if (isBedrock(row.uuid) && row.skin) bedrockSkins.set(row.uuid, row.skin);
}
/** When somebody last joined a land, by land id and player name. */
const joinedAt = new Map<string, number>();
type Claim = { x: number; z: number; at: number };
const lands: Land[] = [], lapse: ClaimLapse = [], claimTimes: number[] = [];
let joins = 0;
for (const row of db.query("SELECT ulid, name, area, inbox, created_at FROM lands_lands WHERE type = 'LAND'").all() as { ulid: string; name: string; area: string; inbox: string | null; created_at: number }[]) {
  const holder = JSON.parse(row.area).holder as { roles: { type: number; ulid: string }[]; trusted: string[] };
  const ownerRole = holder.roles.find(role => role.type === 4)?.ulid;
  const people = holder.trusted.map(entry => entry.split(":"));
  const owner = people.find(([, role]) => role === ownerRole)?.[0];
  // Founders "join" their own land on creation, so only later joins count.
  const joinMessages = (JSON.parse(row.inbox ?? "[]") as { key: string; time: number; vs?: string[] }[]).filter(message => message.key === "member.join");
  joins += joinMessages.filter(message => message.time - row.created_at > 1000).length;
  for (const { time, vs } of joinMessages) if (vs?.[0]) joinedAt.set(`${row.ulid}|${vs[0]}`, Math.max(time, joinedAt.get(`${row.ulid}|${vs[0]}`) ?? 0));
  const claims = (db.query("SELECT world, chunks FROM lands_lands_claims WHERE land = ?").all(row.ulid) as { world: string; chunks: string | null }[])
    .map(claim => ({ world: worldNames.get(claim.world)!, chunks: JSON.parse(claim.chunks ?? "[]") as Claim[] })).sort((a, b) => b.chunks.length - a.chunks.length);
  for (const { world, chunks } of claims) for (const chunk of chunks) {
    claimTimes.push(chunk.at);
    if (world === "world") lapse.push([chunk.x, chunk.z, Math.max(0, Math.round((chunk.at - SEASON_START) / 3600000))]);
  }
  const main = claims[0], name = row.name.replace(/[&§][0-9a-fk-or]/gi, "");
  if (!main?.chunks.length) continue;
  // Lands can have far away outposts; the picture centres on the chunk with the most neighbours.
  const heart = main.chunks.map(chunk => ({ chunk, near: main.chunks.filter(other => Math.max(Math.abs(other.x - chunk.x), Math.abs(other.z - chunk.z)) <= 12) })).sort((a, b) => b.near.length - a.near.length)[0].near;
  const xs = heart.map(chunk => chunk.x), zs = heart.map(chunk => chunk.z);
  const [minX, maxX, minZ, maxZ] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...zs), Math.max(...zs) + 1].map(value => value * 16);
  const center: [number, number] = [(minX + maxX) / 2, (minZ + maxZ) / 2];
  const size = Math.min(1536, Math.max(640, Math.ceil(Math.max(maxX - minX, maxZ - minZ) * 2.2 / 64) * 64));
  lands.push({
    id: row.ulid, name: HIDDEN_LAND_NAMES.has(name) ? null : name, owner: owner ? refs.get(owner) ?? null : null,
    members: people.map(([uuid]) => uuid).filter(uuid => uuid !== owner && refs.has(uuid)).map(uuid => refs.get(uuid)!),
    world: main.world, created: row.created_at, chunks: sum(claims.map(claim => claim.chunks.length)),
    claims: main.chunks.map(chunk => [chunk.x, chunk.z]), center,
    image: { src: `/wrapped/lands/${row.ulid.toLowerCase()}.avif`, x: center[0] - size / 2, z: center[1] - size / 2, size },
  });
}
db.close();
lapse.sort((a, b) => a[2] - b[2]);
lands.sort((a, b) => b.chunks - a.chunks);
console.log(`${lands.length} Lands, ${claimTimes.length} Chunks, ${lands.filter(land => !land.owner).length} ohne Besitzer`);

// ---------- Map images ----------
/** Edge length of the overview images in blocks; the world border is at ±10000. */
const WORLD_SIZE = 20480;
const renderer: Record<WorldName, string> = { world: "vintage_story", world_nether: "basic", world_the_end: "basic" };
/** Cuts a square out of the live map. A tile is 512px and covers 512 * 2^zoom blocks. */
async function cutout(world: WorldName, x: number, z: number, size: number, zoom: number) {
  const span = 512 * 2 ** zoom, scale = 2 ** zoom;
  const tiles: { x: number; z: number }[] = [];
  for (let tx = Math.floor(x / span); tx * span < x + size; tx++) for (let tz = Math.floor(z / span); tz * span < z + size; tz++) tiles.push({ x: tx, z: tz });
  const x0 = Math.min(...tiles.map(tile => tile.x)), z0 = Math.min(...tiles.map(tile => tile.z));
  const cols = Math.max(...tiles.map(tile => tile.x)) - x0 + 1, rows = Math.max(...tiles.map(tile => tile.z)) - z0 + 1;
  const layers = (await mapLimit(tiles, 4, async tile => ({ tile, bytes: await download(`${MAP}/tiles/${world}/${zoom}/${renderer[world]}/${tile.x}_${tile.z}.png`) })))
    .flatMap(({ tile, bytes }) => bytes?.length ? [{ input: Buffer.from(bytes), left: (tile.x - x0) * 512, top: (tile.z - z0) * 512 }] : []);
  const board = await sharp({ create: { width: cols * 512, height: rows * 512, channels: 4, background: "#00000000" } }).composite(layers).png().toBuffer();
  return sharp(board).extract({ left: Math.round((x - x0 * span) / scale), top: Math.round((z - z0 * span) / scale), width: Math.round(size / scale), height: Math.round(size / scale) });
}
rmSync(publicDir, { recursive: true, force: true });
mkdirSync(join(publicDir, "lands"), { recursive: true });
mkdirSync(dataDir, { recursive: true });
for (const world of Object.keys(renderer) as WorldName[]) {
  if (world === "world_the_end" && !lands.some(land => land.world === world)) continue;
  const overview = await cutout(world, -WORLD_SIZE / 2, -WORLD_SIZE / 2, WORLD_SIZE, 3);
  // The page loads the AVIF, the share pictures are cut from the WebP.
  await overview.clone().avif({ quality: 45, effort: 4 }).toFile(join(publicDir, `${world}.avif`));
  await overview.webp({ quality: 72 }).toFile(join(publicDir, `${world}.webp`));
}
const spawn: CloseUp = { world: "world", image: { src: "/wrapped/spawn.avif", x: -768, z: -768, size: 1536 } };
const nether: CloseUp[] = [[0, 0], [900, -600]].map(([x, z], index) => ({ world: "world_nether", image: { src: `/wrapped/nether-${index + 1}.avif`, x: x - 768, z: z - 768, size: 1536 } }));
// Sharper tiles for everything between the close-ups and the overview, listed so the page never asks for a missing one.
const tileIndex: Partial<Record<WorldName, Record<number, string[]>>> = {};
for (const world of ["world", "world_nether"] as const) for (const zoom of [2, 1]) {
  const span = 512 * 2 ** zoom, reach = Math.ceil(WORLD_SIZE / 2 / span), found: string[] = [], directory = join(publicDir, "tiles", world, String(zoom));
  mkdirSync(directory, { recursive: true });
  await mapLimit(Array.from({ length: (2 * reach) ** 2 }, (_, index) => [index % (2 * reach) - reach, Math.floor(index / (2 * reach)) - reach]), 4, async ([x, z]) => {
    const bytes = await download(`${MAP}/tiles/${world}/${zoom}/${renderer[world]}/${x}_${z}.png`);
    // Unexplored tiles exist on the map server but are empty.
    if (!bytes || bytes.length < 3000) return;
    // Encoding is the slow part, so unchanged tiles are taken from the cache.
    const file = join(directory, `${x}_${z}.avif`), kept = args.cache && join(args.cache, `${Bun.hash(bytes).toString(36)}.avif`);
    if (!kept || !existsSync(kept)) await sharp(bytes).avif({ quality: 50, effort: 3 }).toFile(kept || file);
    if (kept) copyFileSync(kept, file);
    found.push(`${x}_${z}`);
  });
  (tileIndex[world] ??= {})[zoom] = found.sort();
  console.log(`${world}: ${found.length} Kacheln in Stufe ${zoom}`);
}
await Bun.write(join(dataDir, "wrapped-tiles.json"), JSON.stringify(tileIndex));
await mapLimit<CloseUp, void>([spawn, ...nether, ...lands], 3, async land => {
  const { image } = land;
  await (await cutout(land.world, image.x, image.z, image.size, 0)).avif({ quality: 55, effort: 4 }).toFile(join(root, "public", image.src));
});

// ---------- Player figures ----------
const core: CoreProtectData | null = !args.coreprotect ? null : args.coreprotect.endsWith(".json")
  ? await Bun.file(args.coreprotect).json() : readCoreProtect(args.coreprotect, SEASON_START / 1000, "co_", message => console.log(message));
// Bedrock players without a land are only known to CoreProtect.
for (const [uuid, { name }] of Object.entries(core?.players ?? {})) if (isBedrock(uuid) && !refs.has(uuid)) refs.set(uuid, { uuid, name });
const stat = (player: Raw, key: string) => player.stats[key] ?? 0;
const group = (player: Raw, name: string) => Object.entries(player.stats).filter(([key, value]) => key.startsWith(`${name}/`) && value > 0).map(([key, value]) => [key.slice(name.length + 1), value] as [string, number]);
const items = (entries: [string, number][], limit: number): Item[] => entries.sort((a, b) => b[1] - a[1]).slice(0, limit).map(([key, count]) => ({ key, name: itemName(key), count }));
const merged = (name: string) => { const totals = new Map<string, number>(); for (const player of players) for (const [key, value] of group(player, name)) totals.set(key, (totals.get(key) ?? 0) + value); return [...totals]; };
const travelModes: Record<string, string[]> = {
  "Zu Fuß": ["walk", "sprint", "crouch", "fly", "climb"], Elytra: ["aviate"], Schwimmend: ["swim", "walk_on_water", "walk_under_water"],
  Boot: ["boat"], Reittier: ["horse", "pig", "strider", "nautilus"], "Happy Ghast": ["happy_ghast"], Lore: ["minecart"],
};
const travelOf = (sources: Raw[]): Travel => Object.entries(travelModes).map(([mode, keys]) => ({ mode, km: round(sum(sources.flatMap(player => keys.map(key => stat(player, `custom/${key}_one_cm`)))) / 100000) })).filter(entry => entry.km > 0).sort((a, b) => b.km - a.km);
const kmOf = (player: Raw) => sum(travelOf([player]).map(entry => entry.km));
const hoursOf = (player: Raw) => stat(player, "custom/play_time") / 72000;
const minedOf = (player: Raw) => sum(group(player, "mined").map(entry => entry[1]));
const craftedOf = (player: Raw) => sum(group(player, "crafted").map(entry => entry[1]));
const diamondsOf = (player: Raw) => stat(player, "mined/diamond_ore") + stat(player, "mined/deepslate_diamond_ore");
const isBlock = (key: string) => `block.minecraft.${key}` in german;
const crops = ["wheat", "carrots", "potatoes", "beetroots", "nether_wart", "sugar_cane", "melon", "pumpkin", "cocoa", "sweet_berry_bush", "bamboo", "cactus", "kelp"];
const measures: Record<Axis, (player: Raw) => number> = {
  mining: player => minedOf(player) - sum(crops.map(crop => stat(player, `mined/${crop}`))),
  building: player => sum(group(player, "used").filter(([key]) => isBlock(key)).map(entry => entry[1])),
  fighting: player => stat(player, "custom/mob_kills") + stat(player, "custom/player_kills") * 20,
  exploring: kmOf,
  trading: player => stat(player, "custom/traded_with_villager"),
  farming: player => sum(crops.map(crop => stat(player, `mined/${crop}`))) + stat(player, "custom/animals_bred") * 10,
  crafting: player => craftedOf(player) + stat(player, "custom/enchant_item") * 20,
};
const axisKeys = Object.keys(measures) as Axis[];
const onlineHours = (uuid: string) => sum(core?.players[uuid]?.hours ?? []) / 60;
// Styles are compared per hour played, otherwise everybody would just be "plays a lot".
// CoreProtect knows Java and Bedrock players alike, so with it everybody is measured the same way.
const regulars: { uuid: string; per: Record<Axis, number> }[] = core
  ? Object.entries(core.players).filter(([uuid]) => refs.has(uuid) && onlineHours(uuid) >= 5).map(([uuid, { measures: own }]) => ({ uuid, per: Object.fromEntries(axisKeys.map(axis => [axis, own[axis] / onlineHours(uuid)])) as Record<Axis, number> }))
  : players.filter(player => hoursOf(player) >= 5).map(player => ({ uuid: player.uuid, per: Object.fromEntries(axisKeys.map(axis => [axis, measures[axis](player) / hoursOf(player)])) as Record<Axis, number> }));
const axes = new Map(regulars.map(({ uuid, per }) => [uuid, Object.fromEntries(axisKeys.map(axis =>
  [axis, per[axis] > 0 ? Math.round(regulars.filter(other => other.per[axis] <= per[axis]).length / regulars.length * 100) : 0])) as Record<Axis, number>]));
const styleOf = (uuid: string): Pick<PlayerWrapped, "axes" | "type" | "twin"> => {
  const own = axes.get(uuid);
  if (!own) return { axes: null, type: null, twin: null };
  const twin = regulars.filter(other => other.uuid !== uuid).map(other => {
    const theirs = axes.get(other.uuid)!;
    return { ...refs.get(other.uuid)!, axes: theirs, match: Math.round(100 - Math.sqrt(sum(axisKeys.map(axis => (own[axis] - theirs[axis]) ** 2)) / axisKeys.length)) };
  }).sort((a, b) => b.match - a.match)[0] ?? null;
  return { axes: own, type: axisKeys.reduce((best, axis) => own[axis] > own[best] ? axis : best), twin };
};
const rankOf = (value: number, all: number[]) => all.filter(other => other > value).length + 1;
const allHours = players.map(hoursOf), allKm = players.map(kmOf);

const holders = new Map<string, { player: Raw; raw: Raw["feats"][number] }[]>();
for (const player of players) for (const raw of player.feats) if (raw.unlocked_at && visible.has(raw.achievement)) (holders.get(raw.achievement) ?? holders.set(raw.achievement, []).get(raw.achievement)!).push({ player, raw });
for (const list of holders.values()) list.sort((a, b) => Date.parse(a.raw.unlocked_at!) - Date.parse(b.raw.unlocked_at!));
const featsOf = (player: Raw) => player.feats.filter(raw => raw.unlocked_at && visible.has(raw.achievement)).map(feat).sort((a, b) => a.at - b.at);
const arrivals = players.map(player => ({ uuid: player.uuid, at: featsOf(player)[0]?.at ?? Infinity })).sort((a, b) => a.at - b.at);

const boards = new Map<string, { player: Raw; value: number }[]>();
for (const player of players) for (const [key, value] of Object.entries(player.stats)) if (value > 0) (boards.get(key) ?? boards.set(key, []).get(key)!).push({ player, value });
for (const list of boards.values()) list.sort((a, b) => b.value - a.value);
const groupNames: Record<string, string> = { mined: "abgebaut", crafted: "hergestellt", used: "benutzt", broken: "verschlissen", picked_up: "aufgesammelt", dropped: "weggeworfen", killed: "besiegt", killed_by: "davon getötet" };
// "used" and "picked_up" mostly repeat "mined" and "crafted", and thrown away items say little.
const records = (player: Raw): PlayerWrapped["records"] => {
  const found = [...boards].flatMap(([key, board]) => {
    const [kind, id] = key.split("/");
    if (!(kind in groupNames) || id === "air" || board[0].player !== player || board[0].value < 10 || board[1]?.value === board[0].value) return [];
    const ratio = board[1] ? board[0].value / board[1].value : null;
    const weight = Math.min(ratio ?? 3, 20) * Math.log2(board.length + 1) * Math.log10(board[0].value) * (kind === "dropped" ? 0.3 : kind === "used" || kind === "picked_up" ? 0.6 : 1);
    return [{ weight, key, name: itemName(id), group: groupNames[kind], value: board[0].value, ratio: ratio && round(ratio), participants: board.length, id }];
  }).sort((a, b) => b.weight - a.weight);
  const used = new Set<string>();
  return found.filter(entry => !used.has(entry.id) && used.add(entry.id)).slice(0, 4).map(({ key, name, group, value, ratio, participants }) => ({ key, name, group, value, ratio, participants }));
};

const named = (entries: { item: string; count: number }[]): Item[] => entries.map(entry => ({ key: entry.item, name: itemName(entry.item), count: entry.count }));
const now = Math.max(...players.map(player => Date.parse(player.last_sync ?? "") || 0));

/** Everything about a player that comes from Lands. */
const homeOf = (uuid: string) => {
  const mine = lands.filter(land => land.owner?.uuid === uuid), joined = lands.filter(land => land.members.some(member => member.uuid === uuid));
  const shared = new Map<string, number>();
  for (const land of [...mine, ...joined]) for (const other of [...land.members, ...land.owner ? [land.owner] : []]) if (other.uuid !== uuid) shared.set(other.uuid, (shared.get(other.uuid) ?? 0) + 1);
  return {
    mine, joined, people: shared.size,
    home: [...mine].sort((a, b) => Number(b.world === "world") - Number(a.world === "world") || b.chunks - a.chunks)[0] ?? joined[0] ?? null,
    companions: [...shared].map(([other, count]) => ({ ...refs.get(other)!, lands: count })).sort((a, b) => b.lands - a.lands || a.name.localeCompare(b.name)).slice(0, 12),
  };
};
const causeNames: Record<string, string> = {
  player: "Spieler", self: "Sich selbst", fall: "Fallschaden", lava: "Lava", drowning: "Ertrinken", fire: "Feuer", void: "Void", contact: "Dornen und Kakteen", suffocation: "Ersticken",
  magic: "Magie", ender_pearl: "Enderperle", explosion: "Explosion", freeze: "Erfrieren", cramming: "Gedränge", kill: "/kill", starvation: "Verhungern", falling_block: "Fallender Block", tnt: "TNT", bed: "Explodierendes Bett",
};
const causeName = (cause: string) => causeNames[cause] ?? itemName(cause);
/** Dates from CoreProtect are Berlin days; noon keeps them on the right one. */
const dayAt = (day: string) => Date.parse(`${day}T12:00:00+02:00`);
/** A square around most of the points; far outliers would only zoom everything out. */
const frame = (points: [number, number][], least: number, share = 1): Frame => {
  const cut = (values: number[]) => { const list = values.sort((a, b) => a - b), skip = Math.floor(list.length * (1 - share) / 2); return [list[skip], list[list.length - 1 - skip]]; };
  const [x0, x1] = cut(points.map(point => point[0])), [z0, z1] = cut(points.map(point => point[1]));
  return { x: Math.round((x0 + x1) / 2), z: Math.round((z0 + z1) / 2), span: Math.round(Math.min(21500, Math.max(least, Math.max(x1 - x0, z1 - z0) * 1.25))) };
};
const placedOf = (player: Raw) => group(player, "used").filter(([key]) => isBlock(key));
const chatCounts = Object.values(core?.players ?? {}).map(entry => entry.chat);
const shareOf = (placed: number, mined: number) => placed + mined >= 200 ? round(placed / (placed + mined) * 100) : null;
const coreOf = (uuid: string, player?: Raw): PlayerWrapped["core"] => {
  const activity = core?.players[uuid];
  if (!activity) return null;
  const online = sum(activity.hours), { firsts } = activity, person = (entry?: { uuid: string; count: number }) => entry && refs.has(entry.uuid) ? { ...refs.get(entry.uuid)!, count: entry.count } : null;
  // The game's own statistics are exact where they exist; CoreProtect also logs growing trees.
  const placed = player ? sum(placedOf(player).map(entry => entry[1])) : activity.placed;
  const deathWorld = (["world", "world_nether"] as const).map(world => ({ world, points: activity.deaths.filter(death => death.world === world).map(death => [death.x, death.z] as [number, number]) })).sort((a, b) => b.points.length - a.points.length)[0];
  const trail = activity.trail.flat().map(([x, z]) => [x, z] as [number, number]);
  const hot = activity.hotspot?.world === "world" ? activity.hotspot : null, near = hot ? activity.built.filter(([x, z]) => Math.hypot(x * 64 - hot.x, z * 64 - hot.z) < 2500) : [];
  return {
    placed, topPlaced: player ? items(placedOf(player), 5) : named(activity.topPlaced), buildShare: shareOf(placed, player ? minedOf(player) : activity.broken), hours: activity.hours,
    peakHour: activity.hours.indexOf(Math.max(...activity.hours)), nightShare: online ? Math.round(sum(activity.hours.slice(0, 6)) / online * 100) : 0,
    sessions: activity.sessions, days: activity.days, streak: activity.streak, longest: activity.longest,
    together: activity.together.filter(entry => refs.has(entry.uuid) && entry.minutes >= 30).map(entry => ({ ...refs.get(entry.uuid)!, minutes: entry.minutes })),
    hotspot: activity.hotspot as PlayerCore["hotspot"],
    partner: activity.partner && activity.partner.blocks >= 500 && refs.has(activity.partner.uuid) ? { ...refs.get(activity.partner.uuid)!, blocks: activity.partner.blocks } : null,
    biggestDay: activity.biggestDay && { at: dayAt(activity.biggestDay.day), blocks: activity.biggestDay.blocks },
    firsts: {
      login: firsts.login, nether: firsts.nether, diamond: firsts.diamond as Spot | null,
      block: firsts.block && { ...firsts.block as Spot, key: firsts.block.item, item: itemName(firsts.block.item) }, death: firsts.death && { ...firsts.death as Spot, cause: causeName(firsts.death.cause) },
    },
    deaths: deathWorld.points.length ? { ...deathWorld, frame: frame([...deathWorld.points], 1800) } : null,
    killedBy: person(activity.killedBy[0]), killed: person(activity.killed[0]),
    chat: { count: activity.chat, rank: rankOf(activity.chat, chatCounts) },
    farthest: activity.farthest as PlayerCore["farthest"],
    trail: trail.length >= 12 ? frame(trail, 2600) : null, built: near.length >= 4 ? frame(near.map(([x, z]) => [x * 64 + 32, z * 64 + 32]), 900, 0.96) : null,
  };
};

const wrapped: PlayerWrapped[] = players.map(player => {
  const hours = hoursOf(player), feats = featsOf(player), km = kmOf(player);
  const { mine, joined, home, companions } = homeOf(player.uuid);
  const first = feats.find(item => !item.key.endsWith("/root")) ?? feats[0], causes = core?.players[player.uuid]?.causes;
  const rarest = feats.map(item => ({ ...item, holders: holders.get(item.key)!.length })).sort((a, b) => a.holders - b.holders || a.at - b.at)[0] ?? null;
  return {
    uuid: player.uuid, name: player.username, rank: player.rank, points: player.points, players: players.length,
    hours: round(hours, hours < 1 ? 3 : 1), hoursRank: rankOf(hours, allHours), seasonShare: round(hours / ((now - SEASON_START) / 3600000) * 100), visits: stat(player, "custom/leave_game"),
    first: first ? { ...first, order: arrivals.findIndex(entry => entry.uuid === player.uuid) + 1 } : null,
    feats, featCount: feats.length, rarest,
    km: round(km), kmRank: rankOf(km, allKm), travel: travelOf([player]),
    mined: minedOf(player), crafted: craftedOf(player), topMined: items(group(player, "mined"), 5),
    topUsed: items(group(player, "used").filter(([key]) => !isBlock(key)), 1)[0] ?? null, diamonds: diamondsOf(player),
    deaths: stat(player, "custom/deaths"), mobKills: stat(player, "custom/mob_kills"), playerKills: stat(player, "custom/player_kills"),
    killers: causes ? causes.slice(0, 5).map(entry => ({ key: entry.cause, name: causeName(entry.cause), count: entry.count })) : items(group(player, "killed_by"), 4), victims: items(group(player, "killed"), 4), sinceDeathHours: round(stat(player, "custom/time_since_death") / 72000),
    home,
    landCount: mine.length, chunks: sum(mine.map(land => land.chunks)), memberOf: joined.length,
    companions,
    jumps: stat(player, "custom/jump"), ...styleOf(player.uuid), records: records(player), gold: [...boards.values()].filter(board => board[0].player === player).length,
    core: coreOf(player.uuid, player), bedrock: null,
  };
});

const bedrock: PlayerWrapped[] = [...refs.values()].filter(ref => isBedrock(ref.uuid)).map(({ uuid, name }) => {
  const { mine, joined, home, companions, people } = homeOf(uuid), activity = coreOf(uuid), logged = core?.players[uuid];
  const own = [...mine, ...joined].map(land => ({ id: land.id, name: land.name, owner: land.owner, chunks: land.chunks, since: land.owner?.uuid === uuid ? land.created : joinedAt.get(`${land.id}|${name}`) ?? null }));
  return {
    uuid, name, rank: 0, points: 0, players: players.length,
    hours: activity ? round(sum(activity.hours) / 60) : 0, hoursRank: 0, seasonShare: 0, visits: activity?.sessions ?? 0,
    first: null, feats: [], featCount: 0, rarest: null, km: 0, kmRank: 0, travel: [],
    mined: logged?.broken ?? 0, crafted: 0, topMined: named(logged?.topBroken ?? []), topUsed: null, diamonds: 0,
    deaths: logged?.deaths.length ?? 0, mobKills: logged?.mobKills ?? 0, playerKills: sum((logged?.killed ?? []).map(entry => entry.count)),
    killers: (logged?.causes ?? []).slice(0, 5).map(entry => ({ key: entry.cause, name: causeName(entry.cause), count: entry.count })), victims: named(logged?.topKills ?? []), sinceDeathHours: 0,
    home, landCount: mine.length, chunks: sum(mine.map(land => land.chunks)), memberOf: joined.length, companions,
    jumps: 0, ...styleOf(uuid), records: [], gold: 0, core: activity,
    bedrock: { lands: own.sort((a, b) => (a.since ?? Infinity) - (b.since ?? Infinity) || b.chunks - a.chunks), people },
  };
}).filter(player => player.home || player.hours >= 0.5);
mkdirSync(join(publicDir, "players"), { recursive: true });
for (const { uuid, core: own } of [...wrapped, ...bedrock]) {
  if (own?.trail) await Bun.write(join(publicDir, "players", `${uuid}-trail.json`), JSON.stringify(core!.players[uuid].trail));
  if (own?.built) await Bun.write(join(publicDir, "players", `${uuid}-built.json`), JSON.stringify(core!.players[uuid].built));
}
mkdirSync(join(publicDir, "skins"), { recursive: true });
for (const [uuid, hash] of bedrockSkins) {
  const bytes = await download(`https://textures.minecraft.net/texture/${hash}`);
  if (!bytes) continue;
  await Bun.write(join(publicDir, "skins", `${uuid}.png`), bytes);
  // The face with the hat layer on top; skins can be larger than 64 pixels.
  const pixel = (await sharp(bytes).metadata()).width! / 64, part = (left: number) => sharp(bytes).ensureAlpha().extract({ left: left * pixel, top: 8 * pixel, width: 8 * pixel, height: 8 * pixel }).png().toBuffer();
  const face = await sharp(await part(8)).composite([{ input: await part(40) }]).png().toBuffer();
  await sharp(face).resize(64, 64, { kernel: "nearest" }).png().toFile(join(publicDir, "skins", `${uuid}-head.png`));
}
console.log(`${bedrock.length} Bedrock-Spieler`);

// ---------- The whole server ----------
const WEEK = 7 * 24 * 3600000;
const weeks = Math.floor((now - SEASON_START) / WEEK) + 1;
const pulse = Array.from({ length: weeks }, (_, week) => ({ week, claims: 0, feats: 0 }));
const weekOf = (time: number) => Math.min(weeks - 1, Math.max(0, Math.floor((time - SEASON_START) / WEEK)));
for (const time of claimTimes) pulse[weekOf(time)].claims++;
for (const player of wrapped) for (const item of player.feats) pulse[weekOf(item.at)].feats++;
// Tracking began hours after the start, when players already wore diamond armor. The first
// diamond, portal, ancient debris or won raid is therefore unknown; only later milestones are safe to name.
const raceKeys = ["nether/netherite_armor", "nether/summon_wither", "story/enter_the_end", "end/kill_dragon", "end/elytra", "nether/create_full_beacon", "adventure/adventuring_time"];
const firsts = raceKeys.flatMap(key => { const winner = holders.get(`minecraft:${key}`)?.[0]; return winner ? [{ ...feat(winner.raw), player: refs.get(winner.player.uuid)! }] : []; }).sort((a, b) => a.at - b.at);
const lonely = [...holders.values()].filter(list => list.length === 1).map(([winner]) => ({ ...feat(winner.raw), player: refs.get(winner.player.uuid)! })).sort((a, b) => a.at - b.at);
const people = new Map<string, Set<string>>(), landsOf = new Map<string, number>();
for (const land of lands) { const all = [...land.members, ...land.owner ? [land.owner] : []].map(ref => ref.uuid); for (const uuid of all) { landsOf.set(uuid, (landsOf.get(uuid) ?? 0) + 1); const set = people.get(uuid) ?? new Set(); people.set(uuid, set); all.forEach(other => other !== uuid && set.add(other)); } }
const connected = [...people].sort((a, b) => b[1].size - a[1].size)[0];
const format = new Intl.NumberFormat("de-DE", { maximumFractionDigits: 0 });
const award = (title: string, reason: string, measure: (player: Raw) => number, unit: string) => {
  const winner = players.reduce((best, player) => measure(player) > measure(best) ? player : best);
  return { title, reason, player: refs.get(winner.uuid)!, value: `${format.format(measure(winner))} ${unit}` };
};
const allTravel = travelOf(players), allMined = merged("mined");
const total = (key: string) => sum(players.map(player => stat(player, key)));
const serverCauses = (data: CoreProtectData): Item[] => {
  const totals = new Map<string, number>();
  for (const player of Object.values(data.players)) for (const { cause, count } of player.causes) totals.set(cause, (totals.get(cause) ?? 0) + count);
  return [...totals].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([key, count]) => ({ key, name: causeName(key), count }));
};
const landAt = (x: number, z: number) => lands.find(land => land.world === "world" && land.claims.some(([cx, cz]) => Math.abs(cx * 16 + 8 - x) <= 72 && Math.abs(cz * 16 + 8 - z) <= 72))?.name ?? null;
/** Everybody was at the spawn, so it says nothing about favourite places. Cells are 64 blocks. */
const awayFromSpawn = ([x, z]: [number, number, number]) => Math.hypot(x * 64 + 32, z * 64 + 32) > 700;
const serverCore = (data: CoreProtectData): GlobalWrapped["core"] => {
  const everyone = [...wrapped, ...bedrock], { firstBlock, bestDay } = data;
  if (!firstBlock || !bestDay) return null;
  const builders = everyone.filter(player => player.hours >= 5 && player.core?.buildShare != null).map(({ uuid, name, core: own }) => ({ uuid, name, share: own!.buildShare! })).sort((a, b) => a.share - b.share);
  const graves = new Map<string, number>();
  for (const { world, x, z } of data.deaths) if (world === "world") { const key = `${Math.floor(x / 128)}|${Math.floor(z / 128)}`; graves.set(key, (graves.get(key) ?? 0) + 1); }
  const [grave] = [...graves].sort((a, b) => b[1] - a[1]), at = grave?.[0].split("|").map(value => Number(value) * 128 + 64);
  const talker = Object.entries(data.players).sort((a, b) => b[1].chat - a[1].chat)[0], placed = new Map<string, number>();
  for (const player of everyone) for (const item of player.core?.topPlaced ?? []) placed.set(item.key, 0);
  for (const key of placed.keys()) placed.set(key, sum(players.map(player => stat(player, `used/${key}`))));
  return {
    placed: sum(everyone.map(player => player.core?.placed ?? 0)), topPlaced: items([...placed], 6), explosions: data.explosions.map(entry => ({ ...entry, name: causeName(entry.source) })), week: data.week,
    playedWeeks: data.playedWeeks.map(minutes => Math.round(minutes / 60)),
    firstBlock: { ...firstBlock as Spot & { y: number }, item: itemName(firstBlock.item), player: refs.get(firstBlock.uuid)! },
    bestDay: { at: dayAt(bestDay.day), blocks: bestDay.blocks, average: bestDay.average, player: refs.get(bestDay.uuid)!, own: bestDay.own },
    // Neighbouring areas belong to the same place, so only the best one of each is listed.
    busiest: data.visitors.filter(awayFromSpawn).sort((a, b) => b[2] - a[2]).map(([x, z, count]) => ({ x: x * 64 + 32, z: z * 64 + 32, players: count })).filter((place, index, all) => !all.slice(0, index).some(other => Math.hypot(other.x - place.x, other.z - place.z) < 700)).slice(0, 5).map(place => ({ ...place, land: landAt(place.x, place.z) })),
    deadliest: grave ? { x: at[0], z: at[1], deaths: grave[1], land: landAt(at[0], at[1]) } : null, deathCount: data.deaths.length,
    buildShare: round(sum(builders.map(player => player.share)) / builders.length), builders,
    chat: { ...data.chat, best: { ...refs.get(talker[0])!, count: talker[1].chat } }, commands: data.commands,
  };
};
const overall: GlobalWrapped = {
  generated: Date.now(), start: SEASON_START, end: now, players: players.length + bedrock.length, hours: round(sum(allHours), 0), visits: total("custom/leave_game"),
  firsts, lonely, unreached: [...visible].filter(key => !holders.has(key)).length, featTotal: visible.size, featCount: sum(wrapped.map(player => player.featCount)),
  km: round(sum(allTravel.map(entry => entry.km)), 0), travel: allTravel,
  mined: sum(allMined.map(entry => entry[1])), crafted: sum(merged("crafted").map(entry => entry[1])), diamonds: sum(players.map(diamondsOf)), debris: total("mined/ancient_debris"), topMined: items(allMined, 6),
  deaths: core?.deaths.length ?? total("custom/deaths"), killers: core ? serverCauses(core) : items(merged("killed_by"), 6), mobKills: total("custom/mob_kills"), victims: items(merged("killed"), 4), jumps: total("custom/jump"), trades: total("custom/traded_with_villager"),
  lands: lands.length, shared: lands.filter(land => land.members.length > 0).length, chunks: claimTimes.length, joins, biggest: lands.find(land => land.world === "world")!, spawn, nether,
  connected: connected ? { ...refs.get(connected[0])!, lands: landsOf.get(connected[0])!, people: connected[1].size } : null,
  pulse,
  awards: [
    award("Der Flummi", "Die meisten Sprünge", player => stat(player, "custom/jump"), "Sprünge"),
    award("Die Turmuhr", "Am häufigsten die Glocke geläutet", player => stat(player, "custom/bell_ring"), "Mal"),
    award("Der Schatten", "Am längsten geschlichen", player => stat(player, "custom/sneak_time") / 72000, "Stunden"),
    award("Das Stehaufmännchen", "Am häufigsten gestorben", player => stat(player, "custom/deaths"), "Tode"),
    award("Der Marktplatz", "Die meisten Trades mit Villagern", player => stat(player, "custom/traded_with_villager"), "Trades"),
    award("Die Rakete", "Am weitesten mit der Elytra", player => stat(player, "custom/aviate_one_cm") / 100000, "km"),
  ],
  top: [...wrapped].sort((a, b) => a.rank - b.rank).slice(0, 5).map(({ uuid, name, points, rank }) => ({ uuid, name, points, rank })),
  core: core && serverCore(core),
};
await Bun.write(join(dataDir, "wrapped.json"), JSON.stringify(overall));
await Bun.write(join(dataDir, "wrapped-players.json"), JSON.stringify([...wrapped, ...bedrock]));
await Bun.write(join(publicDir, "claims.json"), JSON.stringify(lapse));
if (core) {
  await Bun.write(join(publicDir, "heat.json"), JSON.stringify(core.heat satisfies Heat));
  await Bun.write(join(publicDir, "visitors.json"), JSON.stringify(core.visitors.filter(awayFromSpawn)));
  await Bun.write(join(publicDir, "deaths.json"), JSON.stringify(core.deaths.filter(death => death.world === "world").map(death => [death.x, death.z])));
}
console.log("Fertig");
