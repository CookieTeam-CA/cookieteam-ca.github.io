import { findPlayer } from "../../../lib/data";
import { day, many, n, nd, playtime } from "../../../lib/format";
import { wrappedImage } from "../../../lib/image";
import { styles } from "../../../lib/types";

// Drawn on request and kept for an hour, so a new skin or cape shows up.
export const dynamic = "force-static";
export const revalidate = 3600;
export const generateStaticParams = () => [];
export async function GET(_request: Request, { params }: { params: Promise<{ player: string; format: string }> }) {
  const { player: identifier, format } = await params, player = findPlayer(identifier);
  if (!player) return new Response("Not found", { status: 404 });
  const { bedrock, core } = player, since = bedrock?.lands.every(land => land.since) && bedrock.lands[0]?.since;
  const figures: [string, string][] = bedrock && !core ? [
    [n(bedrock.lands.length), bedrock.lands.length === 1 ? "Land" : "Lands"], [n(bedrock.lands.reduce((sum, land) => sum + land.chunks, 0)), "Chunks"], [n(bedrock.people), "Mitbewohner"],
    ...since ? [[day(since), "erstes Land"]] satisfies [string, string][] : [],
  ] : [
    [nd(playtime(player.hours)[0]), `${playtime(player.hours)[1]} gespielt`], bedrock ? [n(core!.placed), "Blöcke platziert"] : [`${nd(player.km)} km`, "unterwegs"], [n(player.mined), "Blöcke abgebaut"], [n(player.mobKills), "Mobs getötet"],
    [n(player.deaths), player.deaths === 1 ? "Tod" : "Tode"], player.companions.length ? [player.companions[0].name, "Mitbewohner"] : [n(player.featCount), "Achievements"],
  ];
  return wrappedImage(format, {
    title: player.name, subtitle: player.type ? `${styles[player.type].article === "eine" ? "Eine" : "Ein"} ${styles[player.type].name} auf CookieAttack 6` : "CookieAttack 6",
    path: `stats/wrapped/${player.name}`, land: player.home, figure: { uuid: player.uuid, type: player.type, item: player.topUsed?.key }, figures,
    note: player.home ? [player.home.name, many(player.home.chunks, "Chunk", "Chunks")].filter(Boolean).join(", ") : undefined,
  });
}
