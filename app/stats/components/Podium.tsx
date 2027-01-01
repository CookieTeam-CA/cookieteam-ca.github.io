import type { CSSProperties } from "react";
import Link from "next/link";
import { Crown, Medal } from "lucide-react";
import { playerHref } from "../lib/routes";
import PlayerVisual from "./PlayerVisual";
import AnimatedNumber from "./AnimatedNumber";

export default function Podium({ players }: { players: { uuid: string; username: string; points: number; rank: number }[] }) {
  const most = Math.max(1, ...players.slice(0, 3).map(player => player.points));
  return <div className="stats-podium">{players.slice(0, 3).map(player => <Link href={playerHref(player.uuid)} key={player.uuid} className={`stats-podium-card podium-${player.rank}`}>
    <PlayerVisual uuid={player.uuid} username={player.username} skin priority />
    <span className="stats-podium-text" style={{ "--podium-share": player.points / most } as CSSProperties}><span className="stats-podium-medal">{player.rank === 1 ? <Crown aria-hidden="true" /> : <Medal aria-hidden="true" />}Platz {player.rank}</span>
      <strong>{player.username}</strong><span><AnimatedNumber value={player.points.toLocaleString("de-DE")} /> Punkte</span></span>
  </Link>)}</div>;
}
