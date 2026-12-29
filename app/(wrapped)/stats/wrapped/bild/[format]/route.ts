import { globalWrapped as data } from "../../lib/data";
import { n } from "../../lib/format";
import { wrappedImage } from "../../lib/image";

// Drawn once per deployment, then served from the cache.
export const dynamic = "force-static";
export const generateStaticParams = () => [{ format: "story.png" }, { format: "quer.png" }];
export async function GET(_request: Request, { params }: { params: Promise<{ format: string }> }) {
  return wrappedImage((await params).format, {
    title: "CookieAttack 6", subtitle: `${n(data.players)} Spieler, eine Welt`, path: "stats/wrapped", land: null,
    figures: [[n(data.hours), "Stunden gespielt"], [`${n(data.km)} km`, "unterwegs"], [n(data.mined), "Blöcke abgebaut"], [n(data.mobKills), "Mobs getötet"], [n(data.lands), "Lands geclaimt"], [n(data.deaths), "Tode"]],
  });
}
