export type WorldName = "world" | "world_nether" | "world_the_end";
export type Ref = { uuid: string; name: string };
export type Item = { key: string; name: string; count: number };
/** A detailed map cutout: top left corner and edge length in blocks. */
export type CloseUp = { world: WorldName; image: { src: string; x: number; z: number; size: number } };
export type Land = CloseUp & {
  id: string; /** null when the name is hidden, see HIDDEN_LAND_NAMES. */ name: string | null; owner: Ref | null; members: Ref[];
  created: number; chunks: number;
  /** Chunk coordinates of the largest claimed world. */
  claims: [number, number][];
  center: [number, number];
};
export type Feat = { key: string; title: string; description: string; at: number };
export type Travel = { mode: string; km: number }[];
export type Axis = "mining" | "building" | "fighting" | "exploring" | "trading" | "farming" | "crafting";
export type PlayerWrapped = {
  uuid: string; name: string; rank: number; points: number; players: number;
  hours: number; hoursRank: number; seasonShare: number; visits: number;
  first: (Feat & { order: number }) | null;
  feats: Feat[]; featCount: number; rarest: (Feat & { holders: number }) | null;
  km: number; kmRank: number; travel: Travel;
  mined: number; crafted: number; topMined: Item[]; topUsed: Item | null; diamonds: number;
  deaths: number; mobKills: number; playerKills: number; killers: Item[]; victims: Item[]; sinceDeathHours: number;
  home: Land | null; landCount: number; chunks: number; memberOf: number;
  companions: (Ref & { lands: number })[];
  jumps: number;
  axes: Record<Axis, number> | null; type: Axis | null;
  twin: (Ref & { axes: Record<Axis, number>; match: number }) | null;
  records: { key: string; name: string; group: string; value: number; ratio: number | null; participants: number }[];
  gold: number;
  core: PlayerCore | null;
  /** Set for Bedrock players. The server keeps no statistics for them, so everything comes from Lands and CoreProtect. */
  bedrock: { lands: { id: string; name: string | null; owner: Ref | null; chunks: number; since: number | null }[]; people: number } | null;
};
/** A place on the map with the moment something happened there. */
export type Spot = { world: WorldName; x: number; z: number; at: number };
/** Where the camera has to be to see something completely. */
export type Frame = { x: number; z: number; span: number };
export type PlayerCore = {
  placed: number; topPlaced: Item[]; /** Placed blocks as a share of placed and mined ones, in percent. */ buildShare: number | null; hours: number[]; peakHour: number; nightShare: number;
  sessions: number; days: number; streak: number; longest: { minutes: number; start: number } | null;
  together: (Ref & { minutes: number })[];
  hotspot: { world: WorldName; x: number; z: number; count: number } | null;
  partner: (Ref & { blocks: number }) | null;
  biggestDay: { at: number; blocks: number } | null;
  firsts: { login: number | null; block: (Spot & { item: string; key: string }) | null; diamond: Spot | null; nether: number | null; death: (Spot & { cause: string }) | null };
  /** Deaths in the world where most of them happened. */
  deaths: { world: WorldName; points: [number, number][]; frame: Frame } | null;
  killedBy: (Ref & { count: number }) | null; killed: (Ref & { count: number }) | null;
  chat: { count: number; rank: number };
  farthest: (Spot & { blocks: number }) | null;
  /** Set when /wrapped/players/{uuid}-trail.json and -built.json exist. */
  trail: Frame | null; built: Frame | null;
};
export type GlobalWrapped = {
  generated: number; start: number; end: number; players: number;
  hours: number; visits: number;
  firsts: (Feat & { player: Ref })[];
  lonely: (Feat & { player: Ref })[]; unreached: number; featTotal: number; featCount: number;
  km: number; travel: Travel;
  mined: number; crafted: number; diamonds: number; debris: number; topMined: Item[];
  deaths: number; killers: Item[]; mobKills: number; victims: Item[]; jumps: number; trades: number;
  lands: number; shared: number; chunks: number; joins: number; biggest: Land; spawn: CloseUp; nether: CloseUp[]; connected: (Ref & { lands: number; people: number }) | null;
  pulse: { week: number; claims: number; feats: number }[];
  awards: { title: string; reason: string; player: Ref; value: string }[];
  top: (Ref & { points: number; rank: number })[];
  core: {
    placed: number; topPlaced: Item[]; explosions: { source: string; name: string; count: number }[]; week: number[][];
    /** Hours played per week. */
    playedWeeks: number[];
    firstBlock: Spot & { y: number; item: string; player: Ref };
    bestDay: { at: number; blocks: number; average: number; player: Ref; own: number };
    busiest: { x: number; z: number; players: number; land: string | null }[];
    deadliest: { x: number; z: number; deaths: number; land: string | null } | null; deathCount: number;
    /** Average over all players, in percent, and every regular player for the line. */
    buildShare: number; builders: (Ref & { share: number })[];
    chat: { total: number; players: number; top: { text: string; count: number }[]; best: Ref & { count: number } };
    commands: { name: string; count: number }[];
  } | null;
};
/** Overworld claims for the time lapse, sorted by time: [chunkX, chunkZ, hours since the start]. */
export type ClaimLapse = [number, number, number][];
/** [cellX, cellZ, week, placed blocks], cells are 64 blocks. */
export type Heat = [number, number, number, number][];
