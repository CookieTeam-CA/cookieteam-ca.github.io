import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { preload } from "react-dom";
import PlayerStory from "../components/PlayerStory";
import { findPlayer, globalWrapped, playerRefs, players } from "../lib/data";
import { nd, playtime, wrappedHref } from "../lib/format";

const core = globalWrapped.core, averages = core && { buildShare: core.buildShare, builders: core.builders, chat: core.chat, chatters: players.flatMap(({ uuid, name, core: own }) => own?.chat.count ? [{ uuid, name, count: own.chat.count }] : []) };

type Props = { params: Promise<{ player: string }> };
export const generateStaticParams = () => playerRefs.map(({ name }) => ({ player: name }));
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const player = findPlayer((await params).player);
  if (!player) return {};
  const url = wrappedHref(player.name), title = `Wrapped von ${player.name}`, description = player.bedrock ? `Der Rückblick von ${player.name} auf CookieAttack 6.` : `${nd(playtime(player.hours)[0])} ${playtime(player.hours)[1]}, ${nd(player.km)} km und mehr: Der Rückblick von ${player.name} auf CookieAttack 6.`, image = `${url}/bild/quer.png`;
  return { title, description, alternates: { canonical: url }, openGraph: { title, description, url, images: [{ url: image, width: 1200, height: 630 }] }, twitter: { card: "summary_large_image", title, description, images: [image] } };
}
export default async function PlayerWrappedPage({ params }: Props) {
  const player = findPlayer((await params).player);
  if (!player) notFound();
  // The map is drawn by a script, so the browser cannot find this picture on its own.
  preload(`/wrapped/${player.home?.world ?? player.core?.hotspot?.world ?? "world"}.avif`, { as: "fetch", crossOrigin: "anonymous" });
  return <PlayerStory player={player} closeUps={[globalWrapped.spawn, ...globalWrapped.nether]} start={globalWrapped.start} everyone={playerRefs} server={averages} />;
}
