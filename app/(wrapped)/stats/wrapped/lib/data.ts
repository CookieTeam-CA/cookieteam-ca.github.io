import "server-only";
import overall from "@/app/stats/data/wrapped.json";
import wrapped from "@/app/stats/data/wrapped-players.json";
import type { GlobalWrapped, PlayerWrapped, Ref } from "@/app/stats/lib/wrapped-types";
import { plainName } from "./skins";

export const globalWrapped = overall as unknown as GlobalWrapped;
export const players = wrapped as unknown as PlayerWrapped[];
export const playerRefs: Ref[] = players.map(({ uuid, name }) => ({ uuid, name })).sort((a, b) => plainName(a.name).localeCompare(plainName(b.name)));
export function findPlayer(identifier: string): PlayerWrapped | undefined {
  let text = identifier;
  try { text = decodeURIComponent(identifier); } catch { /* Not encoded. */ }
  text = text.toLowerCase();
  return players.find(player => player.name.toLowerCase() === text || player.uuid === text)
    // Bedrock players rarely type their dot.
    ?? players.find(player => player.bedrock && plainName(player.name).toLowerCase() === text);
}
