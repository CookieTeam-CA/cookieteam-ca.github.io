import { Database } from "bun:sqlite";

/**
 * Reads a CoreProtect SQLite database once, row by row, and keeps only sums and simplified paths.
 * Signs and the contents of chests are never read. Of commands only the name is kept, of chat
 * only the message counts and the five most sent messages.
 */
type Spot = { world: string; x: number; z: number; at: number };
export type CoreProtectPlayer = {
  name: string;
  /** Without trees, WorldEdit and liquids, see MAX_PER_SECOND. */
  placed: number; broken: number;
  topPlaced: { item: string; count: number }[]; topBroken: { item: string; count: number }[];
  /** Login time per hour of the day in Europe/Berlin, in minutes. */
  hours: number[];
  sessions: number; days: number; streak: number;
  longest: { minutes: number; start: number } | null;
  /** Most time online together, in minutes. */
  together: { uuid: string; minutes: number }[];
  /** The 64×64 area with the most placed blocks. */
  hotspot: { world: string; x: number; z: number; count: number } | null;
  /** Who built most in the same areas, and how many blocks both placed there. */
  partner: { uuid: string; blocks: number } | null;
  biggestDay: { day: string; blocks: number } | null;
  firsts: { login: number | null; block: (Spot & { item: string }) | null; diamond: Spot | null; nether: number | null; death: (Spot & { cause: string }) | null };
  deaths: Spot[]; causes: { cause: string; count: number }[];
  killedBy: { uuid: string; count: number }[]; killed: { uuid: string; count: number }[];
  mobKills: number; topKills: { item: string; count: number }[];
  chat: number;
  farthest: (Spot & { blocks: number }) | null;
  /** Overworld path through everything the player did, split at teleports: [x, z, hours since the start]. */
  trail: [number, number, number][][];
  /** Overworld building activity: [cellX, cellZ, weekIndex, count], cells are 64 blocks. */
  built: Heat;
  measures: Record<"mining" | "building" | "fighting" | "exploring" | "trading" | "farming" | "crafting", number>;
};
type Heat = [number, number, number, number][];
export type CoreProtectData = {
  since: number; until: number;
  placed: number; broken: number;
  topPlaced: { item: string; count: number }[];
  /** Blocks destroyed by explosions, e.g. { creeper: 1200 }. */
  explosions: { source: string; count: number }[];
  /** [weekday 0=Monday][hour] minutes online across all players. */
  week: number[][];
  /** Minutes online per week since the start. */
  playedWeeks: number[];
  heat: Heat;
  firstBlock: (Spot & { uuid: string; item: string; y: number }) | null;
  bestDay: { day: string; blocks: number; average: number; uuid: string; own: number } | null;
  /** How many different players did something in an overworld area: [cellX, cellZ, players], cells are 64 blocks. */
  visitors: [number, number, number][];
  deaths: Spot[];
  chat: { total: number; players: number; top: { text: string; count: number }[] };
  commands: { name: string; count: number }[];
  players: Record<string, CoreProtectPlayer>;
};

const HOUR = 3600, WEEK = 7 * 24 * HOUR;
const MAX_SESSION = 24 * HOUR;
const formatter = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", weekday: "short", hourCycle: "h23" });
const weekdays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const localCache = new Map<number, { day: string; hour: number; weekday: number }>();
export function berlin(seconds: number) {
  const bucket = Math.floor(seconds / HOUR);
  let value = localCache.get(bucket);
  if (!value) {
    const parts = Object.fromEntries(formatter.formatToParts(bucket * HOUR * 1000).map(part => [part.type, part.value]));
    value = { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), weekday: weekdays.indexOf(parts.weekday) };
    localCache.set(bucket, value);
  }
  return value;
}

type Session = { user: number; start: number; end: number };
/** A missing logout (crash, restart) ends the session at the next login or is dropped. */
export function pairSessions(rows: Iterable<{ time: number; user: number; action: number }>): Session[] {
  const open = new Map<number, number>();
  const sessions: Session[] = [];
  for (const row of rows) {
    if (row.action === 1) { open.set(row.user, row.time); continue; }
    const start = open.get(row.user);
    open.delete(row.user);
    if (start !== undefined && row.time > start && row.time - start <= MAX_SESSION) sessions.push({ user: row.user, start, end: row.time });
  }
  return sessions.sort((a, b) => a.start - b.start);
}

export function longestStreak(days: string[]): number {
  const numbers = [...new Set(days)].map(day => Date.parse(`${day}T00:00:00Z`) / 86400000).sort((a, b) => a - b);
  let best = 0, run = 0;
  numbers.forEach((day, index) => { run = index && day === numbers[index - 1] + 1 ? run + 1 : 1; best = Math.max(best, run); });
  return best;
}

const add = <K>(map: Map<K, number>, key: K, value = 1) => map.set(key, (map.get(key) ?? 0) + value);
const ranked = <K>(map: Map<K, number>, limit: number) => [...map].sort((a, b) => b[1] - a[1]).slice(0, limit);
/** People place and break only a few blocks per second. More at once is a growing tree, WorldEdit or an explosion. */
const MAX_PER_SECOND = { placed: 10, broken: 20 };
const LIQUIDS = /^(water|lava|bubble_column|fire|soul_fire)$/;
const CROPS = /^(wheat|carrots|potatoes|beetroots|nether_wart|sugar_cane|melon|pumpkin|cocoa|sweet_berry_bush|bamboo|cactus|kelp|kelp_plant)$/;
const EXPLOSIVE = new Set(["creeper", "tnt", "tnt_minecart", "end_crystal", "ghast", "fireball", "wither", "wither_skull", "bed", "respawn_anchor", "explosion", "breeze_wind_charge"]);

/** Drops points that barely change the shape of a line (Ramer, Douglas and Peucker). */
export function simplify<P extends readonly [number, number, ...number[]]>(points: P[], tolerance: number): P[] {
  if (points.length < 3) return points;
  const keep = new Uint8Array(points.length), stack = [[0, points.length - 1]];
  keep[0] = keep[points.length - 1] = 1;
  while (stack.length) {
    const [from, to] = stack.pop()!, [ax, az] = points[from], dx = points[to][0] - ax, dz = points[to][1] - az, length = dx * dx + dz * dz;
    let worst = tolerance * tolerance, at = -1;
    for (let i = from + 1; i < to; i++) {
      const t = length ? Math.max(0, Math.min(1, ((points[i][0] - ax) * dx + (points[i][1] - az) * dz) / length)) : 0;
      const off = (points[i][0] - ax - t * dx) ** 2 + (points[i][1] - az - t * dz) ** 2;
      if (off > worst) { worst = off; at = i; }
    }
    if (at > 0) { keep[at] = 1; stack.push([from, at], [at, to]); }
  }
  return points.filter((_, index) => keep[index]);
}

/**
 * Reads a table in the order it was written. Copies of a running server can contain half written
 * pages; those rows are skipped and reported.
 */
function* rowsOf<R>(db: Database, table: string, columns: string, where: string, since: number, log: (message: string) => void): Generator<R> {
  const query = db.query(`SELECT rowid AS id, ${columns} FROM ${table} NOT INDEXED WHERE rowid > ? AND ${where} ORDER BY rowid`);
  let last = 0, skip = 0;
  while (skip < 2 ** 27) {
    try {
      for (const row of query.iterate(last + skip, since) as Iterable<R & { id: number }>) {
        if (skip) log(`${table}: beschädigte Zeilen ${last + 1} bis ${row.id - 1} übersprungen`);
        last = row.id; skip = 0;
        yield row;
      }
      if (!skip) return;
      break;
    } catch (error) {
      if (!/malformed/.test(String(error))) throw error;
      skip = skip * 2 || 64;
    }
  }
  log(`${table}: ab Zeile ${last + 1} beschädigt, der Rest fehlt`);
}

export function readCoreProtect(path: string, since: number, prefix = "co_", log: (message: string) => void = () => {}): CoreProtectData {
  const db = new Database(path, { readonly: true });
  db.run("PRAGMA busy_timeout = 20000");
  const users = new Map<number, { name: string; uuid: string | null }>();
  for (const row of db.query(`SELECT rowid AS id, user, uuid FROM ${prefix}user`).iterate() as Iterable<{ id: number; user: string; uuid: string | null }>) users.set(row.id, { name: row.user, uuid: row.uuid?.toLowerCase() ?? null });
  const real = new Set([...users].filter(([, user]) => user.uuid && !user.name.startsWith("#")).map(([id]) => id));
  const names = (table: string, column: string) => new Map((db.query(`SELECT id, ${column} AS name FROM ${prefix}${table}`).all() as { id: number; name: string }[]).map(row => [row.id, row.name.replace(/^minecraft:/, "").toLowerCase()]));
  const materials = names("material_map", "material"), entities = names("entity_map", "entity"), worlds = names("world", "world");
  const top = (counts: Map<number, number>, from: Map<number, string>, limit: number) => ranked(counts, limit).map(([id, count]) => ({ item: from.get(id) ?? "unknown", count }));
  const worldOf = (wid: number) => worlds.get(wid) ?? "world", isOverworld = new Set([...worlds].filter(([, name]) => name === "world").map(([id]) => id));
  const weekOf = (time: number) => Math.floor((time - since) / WEEK);

  type Row = { time: number; user: number; wid: number; x: number; y: number; z: number; type: number; action: number; data: number };
  type Move = [x: number, z: number, time: number, wid: number];
  const account = () => ({
    placed: 0, broken: 0, items: new Map<number, number>(), mined: new Map<number, number>(), cells: new Map<string, number>(), built: new Map<string, number>(), perDay: new Map<string, number>(),
    kills: new Map<number, number>(), victims: new Map<number, number>(), killers: new Map<number, number>(), causes: new Map<string, number>(), deaths: [] as Spot[],
    block: null as (Spot & { item: string }) | null, diamond: null as Spot | null, death: null as (Spot & { cause: string }) | null,
    moves: [] as Move[], crops: 0, trades: 0, crafted: 0, chat: 0,
  });
  const accounts = new Map<number, ReturnType<typeof account>>();
  const of = (user: number) => accounts.get(user) ?? accounts.set(user, account()).get(user)!;
  const spot = (row: { time: number; wid: number; x: number; z: number }): Spot => ({ world: worldOf(row.wid), x: row.x, z: row.z, at: row.time * 1000 });
  const visitors = new Map<string, Set<number>>();
  const moved = (row: { time: number; user: number; wid: number; x: number; z: number }) => {
    const { moves } = of(row.user), last = moves[moves.length - 1];
    if (last && last[3] === row.wid && Math.abs(last[0] - row.x) < 24 && Math.abs(last[1] - row.z) < 24) return;
    moves.push([row.x, row.z, row.time, row.wid]);
    if (!isOverworld.has(row.wid)) return;
    const cell = `${row.x >> 6}|${row.z >> 6}`;
    (visitors.get(cell) ?? visitors.set(cell, new Set()).get(cell)!).add(row.user);
  };

  const allPlaced = new Map<number, number>(), explosions = new Map<string, number>(), heat = new Map<string, number>(), days = new Map<string, Map<number, number>>(), deaths: Spot[] = [];
  let placed = 0, broken = 0, seen = 0, until = since, firstBlock: CoreProtectData["firstBlock"] = null;
  const count = (row: Row) => {
    const acc = of(row.user), item = materials.get(row.type) ?? "unknown", { day } = berlin(row.time);
    if (LIQUIDS.test(item)) return;
    add(acc.perDay, day); add(days.get(day) ?? days.set(day, new Map()).get(day)!, row.user);
    if (row.action === 0) {
      acc.broken++; broken++; add(acc.mined, row.type);
      if (CROPS.test(item)) acc.crops++;
      if (/diamond_ore$/.test(item)) acc.diamond ??= spot(row);
      return;
    }
    acc.placed++; placed++; add(acc.items, row.type); add(allPlaced, row.type);
    acc.block ??= { ...spot(row), item };
    // Rows arrive grouped by player, so a later row can be earlier.
    if (!firstBlock || row.time * 1000 < firstBlock.at) firstBlock = { ...spot(row), item, y: row.y, uuid: users.get(row.user)!.uuid! };
    const cell = `${row.x >> 6}|${row.z >> 6}`;
    add(acc.cells, `${row.wid}|${cell}`);
    if (isOverworld.has(row.wid)) { add(heat, `${cell}|${weekOf(row.time)}`); add(acc.built, `${cell}|${weekOf(row.time)}`); }
  };
  const second = new Map<number, Row[]>();
  const flush = (rows: Row[]) => { if (rows.length <= (rows[0].action ? MAX_PER_SECOND.placed : MAX_PER_SECOND.broken)) rows.forEach(count); };
  // action: 0 broken, 1 placed, 2 clicked, 3 killed. Rolled back changes never lasted.
  for (const row of rowsOf<Row>(db, `${prefix}block`, "time, user, wid, x, y, z, type, action, data", "rolled_back = 0 AND time >= ?", since, log)) {
    if (++seen % 5_000_000 === 0) log(`${seen / 1_000_000} Mio. Änderungen gelesen`);
    if (row.time > until) until = row.time;
    const user = users.get(row.user);
    if (!user) continue;
    if (row.action === 3) {
      const player = real.has(row.user);
      if (player) moved(row);
      if (row.type) { if (player) add(of(row.user).kills, row.type); continue; }
      // A dead player: `data` is the victim, the user is the killer or the cause.
      if (!real.has(row.data)) continue;
      const victim = of(row.data), self = row.data === row.user, cause = self ? "self" : player ? "player" : user.name.slice(1);
      const place = spot(row);
      deaths.push(place); victim.deaths.push(place); victim.death ??= { ...place, cause }; add(victim.causes, cause);
      if (player && !self) { add(victim.killers, row.user); add(of(row.user).victims, row.data); }
      continue;
    }
    if (!real.has(row.user)) { const source = user.name.slice(1); if (row.action === 0 && EXPLOSIVE.has(source)) add(explosions, source); continue; }
    moved(row);
    if (row.action > 1) continue;
    const key = row.user * 2 + row.action, group = second.get(key);
    if (group && group[0].time === row.time) { group.push(row); continue; }
    if (group) flush(group);
    second.set(key, [row]);
  }
  second.forEach(flush);
  log(`${seen.toLocaleString("de-DE")} Änderungen gelesen`);

  const each = <R>(table: string, columns: string, run: (row: R & { user: number }) => void) => {
    if (!db.query("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(prefix + table)) return;
    for (const row of rowsOf<R & { user: number }>(db, prefix + table, `user, ${columns}`, "time >= ?", since, log)) if (real.has(row.user)) run(row);
  };
  // Only where somebody opened a container, not what they took.
  for (const table of ["container", "entity_interaction"]) each<Move & { time: number; wid: number; x: number; z: number }>(table, "time, wid, x, z", moved);
  each<{ time: number; wid: number; x: number; z: number; amount: number; action: number }>("item", "time, wid, x, z, amount, action", row => {
    moved(row);
    if (row.action === 10) of(row.user).crafted += row.amount;
    if (row.action === 11) of(row.user).trades += row.amount;
  });
  const spoken = new Map<string, Map<string, number>>();
  each<{ message: string }>("chat", "message", ({ user, message }) => {
    of(user).chat++;
    const text = message.trim(), key = text.toLowerCase();
    if (text) add(spoken.get(key) ?? spoken.set(key, new Map()).get(key)!, text);
  });
  const commands = new Map<string, { count: number; users: Set<number> }>();
  each<{ name: string }>("command", "lower(CASE WHEN instr(message, ' ') THEN substr(message, 1, instr(message, ' ') - 1) ELSE message END) AS name", ({ user, name }) => {
    const short = name.replace(/^\/([a-z0-9_-]+:)?/, "").replace(/^land$/, "lands").replace(/^(stat|statistic)$/, "stats");
    if (!/^[a-z][a-z0-9_-]{0,20}$/.test(short)) return;
    const entry = commands.get(short) ?? commands.set(short, { count: 0, users: new Set() }).get(short)!;
    entry.count++; entry.users.add(user);
  });

  each<{ time: number; wid: number; x: number; z: number }>("session", "time, wid, x, z", moved);
  const sessions = pairSessions(db.query(`SELECT time, user, action FROM ${prefix}session WHERE time >= ? ORDER BY time, rowid`).iterate(since - 6 * HOUR) as Iterable<{ time: number; user: number; action: number }>)
    // Many were waiting at the spawn when the season started.
    .filter(session => real.has(session.user) && session.end > since).map(session => ({ ...session, start: Math.max(session.start, since) }));
  db.close();
  const week = Array.from({ length: 7 }, () => Array<number>(24).fill(0)), playedWeeks: number[] = [];
  const activity = new Map<number, { hours: number[]; days: Set<string>; sessions: number; longest: Session | null; together: Map<number, number>; login: number }>();
  let online: Session[] = [];
  for (const session of sessions) {
    until = Math.max(until, session.end);
    let entry = activity.get(session.user);
    if (!entry) activity.set(session.user, entry = { hours: Array(24).fill(0), days: new Set(), sessions: 0, longest: null, together: new Map(), login: session.start });
    entry.sessions++;
    if (!entry.longest || session.end - session.start > entry.longest.end - entry.longest.start) entry.longest = session;
    for (let time = session.start; time < session.end;) {
      const next = Math.min(session.end, (Math.floor(time / HOUR) + 1) * HOUR), local = berlin(time), minutes = (next - time) / 60;
      entry.hours[local.hour] += minutes; week[local.weekday][local.hour] += minutes; entry.days.add(local.day);
      playedWeeks[weekOf(time)] = (playedWeeks[weekOf(time)] ?? 0) + minutes;
      time = next;
    }
    online = online.filter(other => other.end > session.start);
    for (const other of online) {
      if (other.user === session.user) continue;
      const minutes = (Math.min(other.end, session.end) - session.start) / 60;
      add(entry.together, other.user, minutes); add(activity.get(other.user)!.together, session.user, minutes);
    }
    online.push(session);
  }
  /** Two people who build in the same areas; the smaller share counts, so one big builder is not everybody's partner. */
  const cellOwners = new Map<string, [number, number][]>();
  for (const [id, acc] of accounts) for (const [cell, blocks] of acc.cells) if (blocks >= 10) (cellOwners.get(cell) ?? cellOwners.set(cell, []).get(cell)!).push([id, blocks]);
  const partners = new Map<number, Map<number, { shared: number; blocks: number }>>();
  for (const owners of cellOwners.values()) for (const [a, own] of owners) for (const [b, theirs] of owners) if (a !== b) {
    const list = partners.get(a) ?? partners.set(a, new Map()).get(a)!, entry = list.get(b) ?? list.set(b, { shared: 0, blocks: 0 }).get(b)!;
    entry.shared += Math.min(own, theirs); entry.blocks += own + theirs;
  }
  const cellsOf = (map: Map<string, number>, least: number) => [...map].filter(([, blocks]) => blocks >= least).map(([key, blocks]) => [...key.split("|").map(Number), blocks] as Heat[number]);
  const uuidOf = (id: number) => users.get(id)!.uuid!;
  const people = (map: Map<number, number>, limit: number) => ranked(map, limit).map(([id, value]) => ({ uuid: uuidOf(id), count: value }));

  const players: Record<string, CoreProtectPlayer> = {};
  for (const id of real) {
    const user = users.get(id)!, entry = activity.get(id);
    if (!accounts.has(id) && !entry) continue;
    const acc = of(id), cell = ranked(acc.cells, 1)[0], [wid, cx, cz] = cell?.[0].split("|").map(Number) ?? [];
    const partner = [...partners.get(id) ?? []].sort((a, b) => b[1].shared - a[1].shared)[0], best = ranked(acc.perDay, 1)[0];
    const moves = acc.moves.sort((a, b) => a[2] - b[2]), segments: Move[][] = [];
    let walked = 0, farthest: Move | null = null;
    for (const move of moves) {
      const segment = segments[segments.length - 1], last = segment?.[segment.length - 1];
      const distance = last ? Math.hypot(move[0] - last[0], move[1] - last[1]) : 0, time = last ? move[2] - last[2] : 0;
      // Faster than any elytra, or far away after a long gap: that was a teleport, a portal or a death.
      if (!last || last[3] !== move[3] || distance > 200 && distance > time * 60 || distance > 1500 && time > 1200) segments.push([move]);
      else { segment.push(move); walked += distance; }
      if (isOverworld.has(move[3]) && (!farthest || Math.hypot(move[0], move[1]) > Math.hypot(farthest[0], farthest[1]))) farthest = move;
    }
    let tolerance = 16, trail: Move[][] = [];
    do { trail = segments.filter(segment => segment.length > 1 && isOverworld.has(segment[0][3])).map(segment => simplify(segment, tolerance)); tolerance *= 1.5; } while (trail.reduce((sum, segment) => sum + segment.length, 0) > 2500);
    players[user.uuid!] = {
      name: user.name, placed: acc.placed, broken: acc.broken, topPlaced: top(acc.items, materials, 5), topBroken: top(acc.mined, materials, 5),
      hours: (entry?.hours ?? Array<number>(24).fill(0)).map(Math.round),
      sessions: entry?.sessions ?? 0, days: entry?.days.size ?? 0, streak: longestStreak([...entry?.days ?? []]),
      longest: entry?.longest ? { minutes: Math.round((entry.longest.end - entry.longest.start) / 60), start: entry.longest.start * 1000 } : null,
      together: ranked(entry?.together ?? new Map<number, number>(), 5).map(([other, minutes]) => ({ uuid: uuidOf(other), minutes: Math.round(minutes) })),
      hotspot: cell ? { world: worldOf(wid), x: cx * 64 + 32, z: cz * 64 + 32, count: cell[1] } : null,
      partner: partner ? { uuid: uuidOf(partner[0]), blocks: partner[1].blocks } : null,
      biggestDay: best ? { day: best[0], blocks: best[1] } : null,
      firsts: { login: entry ? entry.login * 1000 : null, block: acc.block, diamond: acc.diamond, nether: ((time?: number) => time ? time * 1000 : null)(moves.find(move => worldOf(move[3]) === "world_nether")?.[2]), death: acc.death },
      deaths: acc.deaths, causes: ranked(acc.causes, 6).map(([cause, value]) => ({ cause, count: value })),
      killedBy: people(acc.killers, 3), killed: people(acc.victims, 3),
      mobKills: [...acc.kills.values()].reduce((a, b) => a + b, 0), topKills: top(acc.kills, entities, 4),
      chat: acc.chat,
      farthest: farthest && { world: "world", x: farthest[0], z: farthest[1], at: farthest[2] * 1000, blocks: Math.round(Math.hypot(farthest[0], farthest[1])) },
      trail: trail.map(segment => segment.map(([x, z, time]) => [x, z, Math.round((time - since) / HOUR)])),
      built: cellsOf(acc.built, 3),
      measures: {
        mining: acc.broken - acc.crops, building: acc.placed, fighting: [...acc.kills.values()].reduce((a, b) => a + b, 0) + [...acc.victims.values()].reduce((a, b) => a + b, 0) * 20,
        exploring: Math.round(walked), trading: acc.trades, farming: acc.crops, crafting: acc.crafted,
      },
    };
  }
  const best = [...days].map(([day, map]) => ({ day, map, blocks: [...map.values()].reduce((a, b) => a + b, 0) })).sort((a, b) => b.blocks - a.blocks)[0];
  return {
    since: since * 1000, until: until * 1000, placed, broken, topPlaced: top(allPlaced, materials, 8),
    explosions: ranked(explosions, 6).map(([source, value]) => ({ source, count: value })),
    week: week.map(day => day.map(Math.round)), playedWeeks: Array.from(playedWeeks, minutes => Math.round(minutes ?? 0)),
    heat: cellsOf(heat, 20), firstBlock,
    bestDay: best ? { day: best.day, blocks: best.blocks, average: Math.round((placed + broken) / days.size), uuid: uuidOf(ranked(best.map, 1)[0][0]), own: ranked(best.map, 1)[0][1] } : null,
    visitors: [...visitors].filter(([, set]) => set.size > 1).map(([key, set]) => [...key.split("|").map(Number), set.size] as [number, number, number]),
    deaths,
    chat: { total: [...accounts.values()].reduce((sum, acc) => sum + acc.chat, 0), players: [...accounts.values()].filter(acc => acc.chat).length,
      // The same message in different capitalisation counts once and shows its most used form.
      top: [...spoken.values()].map(forms => ({ text: ranked(forms, 1)[0][0], count: [...forms.values()].reduce((a, b) => a + b, 0) })).sort((a, b) => b.count - a.count).slice(0, 5) },
    // Commands that only few people use are mostly admin tools.
    commands: [...commands].filter(([, entry]) => entry.users.size >= 10).sort((a, b) => b[1].count - a[1].count).slice(0, 8).map(([name, entry]) => ({ name, count: entry.count })),
    players,
  };
}
