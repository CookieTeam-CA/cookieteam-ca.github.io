type Text = { de: string; en: string };
export type NavLocale = keyof Text;
export type NavPage = { href: string; label: Text; /** Further path prefixes that belong to this page. */ also?: string[] };
export type NavArea = { href: string; label: Text; wordmark: string; description: Text; pages: NavPage[] };

const overview: Text = { de: "Übersicht", en: "Overview" };
const players: Text = { de: "Spieler", en: "Players" };

export const navAreas: NavArea[] = [
  { href: "/", label: { de: "Startseite", en: "Home" }, wordmark: "Attack", description: { de: "Server, Events und Community", en: "Server, events and community" }, pages: [] },
  {
    href: "/stats", label: { de: "Stats", en: "Stats" }, wordmark: "Stats", description: { de: "Ranglisten und Spielerprofile", en: "Leaderboards and player profiles" },
    pages: [
      { href: "/stats", label: overview },
      { href: "/stats/punkte", label: { de: "Rangliste", en: "Leaderboard" } },
      { href: "/stats/spieler", label: players },
      { href: "/stats/statistiken", label: { de: "Statistiken", en: "Statistics" }, also: ["/stats/statistik"] },
      { href: "/stats/achievements", label: { de: "Achievements", en: "Achievements" } },
      { href: "/stats/wrapped", label: { de: "Wrapped", en: "Wrapped" } },
    ],
  },
  {
    href: "/cookiecapes", label: { de: "Capes", en: "Capes" }, wordmark: "Capes", description: { de: "Capes entdecken und gestalten", en: "Discover and design capes" },
    pages: [
      { href: "/cookiecapes", label: overview },
      { href: "/cookiecapes/capes", label: { de: "Alle Capes", en: "All capes" } },
      { href: "/cookiecapes/players", label: players },
      { href: "/cookiecapes/tutorial", label: { de: "Tutorial", en: "Tutorial" } },
      { href: "/cookiecapes/rules", label: { de: "Regeln", en: "Rules" } },
    ],
  },
];

const within = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

export function activeArea(pathname: string): NavArea | undefined {
  return navAreas.find(area => area.href === "/" ? pathname === "/" : within(pathname, area.href));
}

/** An area's overview is only active on its own address, every other page also on the pages below it. */
export function activePage(pathname: string): NavPage | undefined {
  const area = activeArea(pathname);
  return area?.pages.find(page => page.href === area.href
    ? pathname === page.href
    : [page.href, ...page.also ?? []].some(prefix => within(pathname, prefix)));
}
