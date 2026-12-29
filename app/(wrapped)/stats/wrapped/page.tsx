import type { Metadata } from "next";
import GlobalStory from "./components/GlobalStory";
import { globalWrapped, playerRefs } from "./lib/data";

const title = "CookieAttack Wrapped", description = `${globalWrapped.players} Spieler, eine Welt: Der Rückblick auf CookieAttack 6.`;
export const metadata: Metadata = {
  title, description, alternates: { canonical: "/stats/wrapped" },
  openGraph: { title, description, url: "/stats/wrapped", images: [{ url: "/stats/wrapped/bild/quer.png", width: 1200, height: 630 }] },
  twitter: { card: "summary_large_image", title, description, images: ["/stats/wrapped/bild/quer.png"] },
};
export default function WrappedPage() { return <GlobalStory data={globalWrapped} players={playerRefs} />; }
