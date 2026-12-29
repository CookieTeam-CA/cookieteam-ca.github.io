"use client";

import Link from "next/link";
import { useMemo } from "react";
import type { CloseUp, GlobalWrapped, PlayerWrapped, Ref } from "@/app/stats/lib/wrapped-types";
import { playerHref } from "@/app/stats/lib/routes";
import { MinecraftIcon } from "@/app/stats/components/MinecraftIcon";
import { clock, day, many, n, nd, playtime, since, wrappedHref } from "../lib/format";
import { styles } from "../lib/types";
import FindPlayer from "./FindPlayer";
import { Balance, ChatLine, Dial, Figure, Head, itemRows, Player, Radar, Rise, Rows, Text, Timeline, Title } from "./parts";
import PlayerFigure from "./PlayerFigure";
import ShareCard from "./ShareCard";
import Story, { type Chapter } from "./Story";

const WHOLE = { x: 0, z: 0, span: 21500 };

/** What a player is compared with. */
export type ServerAverages = Pick<NonNullable<GlobalWrapped["core"]>, "buildShare" | "builders" | "chat"> & { chatters: (Ref & { count: number })[] };

export default function PlayerStory({ player, closeUps: shared, start, everyone, server }: { player: PlayerWrapped; closeUps: CloseUp[]; start: number; everyone: Ref[]; server: ServerAverages | null }) {
  const closeUps = useMemo(() => player.home ? [...shared, player.home] : shared, [shared, player.home]);
  const chapters = useMemo<Chapter[]>(() => {
    const names = new Set(everyone.map(other => other.uuid)), isKnown = (uuid: string) => names.has(uuid);
    const { home, core, bedrock } = player, side = Math.cbrt(player.mined), crossings = player.km / 20, [time, timeUnit] = playtime(player.hours);
    const owns = home?.owner?.uuid === player.uuid, style = player.type && styles[player.type];
    const place = home ? { world: home.world, x: home.center[0], z: home.center[1] } : core?.hotspot ?? { world: "world" as const, x: 0, z: 0 };
    const overworld = place.world === "world" ? { x: place.x, z: place.z } : { x: 0, z: 0 };
    const housemates = home ? [...home.owner && !owns ? [home.owner] : [], ...home.members.filter(member => member.uuid !== player.uuid)] : [];
    const [closest, second] = player.companions;
    // People to watch next: whoever this player had most to do with.
    const next = [...player.companions, ...player.twin ? [player.twin] : []].filter((other, index, all) => isKnown(other.uuid) && all.findIndex(item => item.uuid === other.uuid) === index).map(({ uuid, name }) => ({ uuid, name }));
    const others = everyone.filter(other => other.uuid !== player.uuid);
    const firstBlock = core?.firsts.block, file = (kind: string) => `/wrapped/players/${player.uuid}-${kind}.json`;
    // The best armor somebody ever completed.
    const [armor] = [["nether/netherite_armor", "netherite_chestplate", "Volle Netherite-Rüstung"], ["story/shiny_gear", "diamond_chestplate", "Volle Diamantrüstung"]]
      .flatMap(([key, icon, label]) => player.feats.filter(item => item.key === `minecraft:${key}`).map(item => ({ at: item.at, icon, label })));
    const chapters: (Chapter | false | null | undefined)[] = [
      { id: "start", label: "Start", scene: { ...place, span: home ? home.image.size : 1300, dim: 0.35 }, content: <>
        <Rise><PlayerFigure uuid={player.uuid} name={player.name} /></Rise>
        <Title level={1}>{player.name}</Title>
        <Text>Das ist dein Wrapped für CookieAttack 6.</Text>
        <Rise><p className="wr-note">Scrollen, wischen oder Pfeiltasten</p></Rise>
      </> },
      (!bedrock || player.hours > 0) && { id: "zeit", label: "Spielzeit", scene: { x: overworld.x * 0.5, z: overworld.z * 0.5, span: 3600, dim: 0.5 }, content: <>
        <Figure value={time} unit={timeUnit} digits />
        <Title>{player.hours >= 48 ? `Das sind ${nd(player.hours / 24)} ganze Tage` : "So lange hast du gespielt"}</Title>
        <Text>{!bedrock && <>Damit bist du auf Platz {n(player.hoursRank)} von {n(player.players)}. </>}{player.visits > 1 && <>Du bist dem Server {n(player.visits)} Mal beigetreten.</>}</Text>
      </> },
      core?.firsts.login != null && { id: "anfang", label: "Dein erster Tag", scene: firstBlock ? { world: firstBlock.world, x: firstBlock.x, z: firstBlock.z, span: 420, dim: 0.25, overlay: { kind: "pin", x: firstBlock.x, z: firstBlock.z } } : { x: 0, z: 0, span: 900, dim: 0.35 }, content: <>
        <Title>{core.firsts.login - start < 7200000 ? "Du warst von Anfang an dabei" : `Du bist seit dem ${day(core.firsts.login)} dabei`}</Title>
        {firstBlock && <Text>Hier hast du deinen ersten Block platziert.</Text>}
        <Timeline label="Deine ersten Male" entries={[
          { key: "login", at: core.firsts.login, icon: "clock", label: "Zum ersten Mal online" },
          firstBlock && { key: "block", at: firstBlock.at, icon: firstBlock.key, label: "Erster Block", note: firstBlock.item },
          core.firsts.diamond && { key: "diamond", at: core.firsts.diamond.at, icon: "diamond", label: "Erste Diamanten" },
          core.firsts.nether && { key: "nether", at: core.firsts.nether, icon: "netherrack", label: "Zum ersten Mal im Nether" },
          core.firsts.death && { key: "death", at: core.firsts.death.at, icon: "bone", label: "Erster Tod", note: core.firsts.death.cause },
          armor && { key: "armor", at: armor.at, icon: armor.icon, label: armor.label },
        ].filter(entry => !!entry).sort((a, b) => a.at - b.at)} />
      </> },
      !core?.firsts.login && player.first && { id: "anfang", label: "Dein Anfang", scene: { x: 0, z: 0, span: 900, dim: 0.35 }, content: <>
        <Title>{player.first.at - start < 86400000 ? "Du warst am ersten Tag dabei" : `Du bist seit dem ${day(player.first.at)} dabei`}</Title>
        {player.feats.length > 2 && <>
          <Text>Das waren deine ersten Achievements:</Text>
          <Rows label="Deine ersten Achievements" rows={player.feats.filter(item => !item.key.endsWith("/root")).slice(0, 5).map(item => ({ key: item.key, icon: <MinecraftIcon statKey={item.key} achievement size={28} />, label: item.title, note: item.description, value: `${day(item.at)}, ${clock(item.at)}` }))} />
        </>}
      </> },
      home && { id: "zuhause", label: "Dein Zuhause", scene: { ...place, span: home.image.size * 0.78, dim: 0.12, overlay: { kind: "land", land: home } }, content: <>
        <Title>{!home.name ? "Dein Zuhause" : owns ? `Dein Zuhause: ${home.name}` : `Du wohnst in ${home.name}`}</Title>
        <Text>{owns ? <>Am {day(home.created)} hast du hier deinen ersten Chunk geclaimt. Heute sind es {n(home.chunks)}.</> : <>Das Land {home.owner && <>gehört <Player player={home.owner} known={isKnown(home.owner.uuid)} /> und </>}hat {many(home.chunks, "Chunk", "Chunks")}.</>}{player.landCount > 1 && <> Insgesamt hast du {n(player.landCount)} Lands mit {n(player.chunks)} Chunks.</>}</Text>
        {housemates.length ? <Rise className="wr-people">{housemates.slice(0, 8).map(other => <span key={other.uuid}><Head player={other} size={28} /><Player player={other} known={isKnown(other.uuid)} /></span>)}{housemates.length > 8 && <span>und {n(housemates.length - 8)} weitere</span>}</Rise> : <Rise><p className="wr-note">Du wohnst hier alleine</p></Rise>}
      </> },
      bedrock && bedrock.lands.length > 1 && { id: "lands", label: "Deine Lands", scene: { ...overworld, span: 5200, dim: 0.5 }, content: <>
        <Title>{`Du bist in ${n(bedrock.lands.length)} Lands dabei`}</Title>
        <Text>Zusammen haben sie {n(bedrock.lands.reduce((sum, land) => sum + land.chunks, 0))} Chunks.{player.landCount > 0 && <> {player.landCount === 1 ? "Eins davon gehört" : `${n(player.landCount)} davon gehören`} dir.</>}</Text>
        <Rows label="Deine Lands" rows={bedrock.lands.slice(0, 8).map(land => ({ key: land.id, label: land.name ?? "Land ohne Namen", note: <>{many(land.chunks, "Chunk", "Chunks")}{land.owner && (land.owner.uuid === player.uuid ? ", gehört dir" : <>, gehört <Player player={land.owner} known={isKnown(land.owner.uuid)} /></>)}</>, value: land.since ? `seit ${day(land.since)}` : "" }))} />
      </> },
      closest && { id: "mitbewohner", label: "Deine Mitbewohner", scene: { ...place, span: 2600, dim: 0.52 }, content: <>
        <Title>{closest.lands > (second?.lands ?? 0) ? `Am meisten hast du mit ${closest.name} zusammen gewohnt` : "Mit ihnen hast du zusammen gewohnt"}</Title>
        <Text>So viele Lands teilt ihr euch:</Text>
        <Rows label="Mitbewohner" rows={player.companions.slice(0, 6).map(other => ({ key: other.uuid, icon: <Head player={other} />, label: <Player player={other} known={isKnown(other.uuid)} />, value: many(other.lands, "Land", "Lands"), share: other.lands / closest.lands }))} />
      </> },
      core && core.together.length > 0 && { id: "gemeinsam", label: "Gemeinsam online", scene: { ...place, span: 1900, dim: 0.55 }, content: <>
        <Title>{`Am häufigsten warst du mit ${core.together[0].name} online`}</Title>
        <Text>So lange wart ihr gleichzeitig auf dem Server:</Text>
        <Rows label="Gemeinsame Zeit" rows={core.together.map(other => ({ key: other.uuid, icon: <Head player={other} />, label: <Player player={other} known={isKnown(other.uuid)} />, value: `${n(other.minutes / 60)} Std.`, share: other.minutes / core.together[0].minutes }))} />
      </> },
      core && core.sessions > 0 && { id: "uhrzeit", label: "Deine Uhrzeit", scene: { ...overworld, span: 3600, dim: 0.55 }, content: <>
        <Title>{`Um ${core.peakHour} Uhr warst du am meisten online`}</Title>
        <Dial hours={core.hours} peak={core.peakHour} />
        <Text>{core.nightShare} % deiner Zeit hast du zwischen 0 und 6 Uhr gespielt. Du warst an {many(core.days, "Tag", "Tagen")} online{core.streak > 1 && <>, davon {n(core.streak)} am Stück</>}.{core.longest && <> Deine längste Session: {since(core.longest.minutes * 60000)}</>}</Text>
      </> },
      (player.km >= 1 || core?.trail) && { id: "strecke", label: "Deine Reisen", scene: core?.trail ? { ...core.trail, dim: 0.5, overlay: { kind: "trail", src: file("trail") } } : { ...WHOLE, dim: 0.52, overlay: { kind: "path", blocks: player.km * 1000 } }, content: <>
        {player.km >= 1 && <Figure value={player.km} unit="Kilometer" digits />}
        <Title>{core?.trail ? "Hier warst du überall" : crossings >= 2 ? `Das ist ${n(crossings)} Mal quer durch die Map` : "So weit bist du gelaufen und geflogen"}</Title>
        <Text>{core?.farthest && <>Am weitesten weg warst du am {day(core.farthest.at)}: {n(core.farthest.blocks)} Blöcke vom Spawn. </>}{!bedrock && <>Mit deiner Strecke bist du auf Platz {n(player.kmRank)} von {n(player.players)}.</>}</Text>
        {player.travel.length > 0 && <Rows label="Fortbewegung" rows={player.travel.slice(0, 5).map(item => ({ key: item.mode, label: item.mode, value: `${nd(item.km)} km`, share: item.km / player.travel[0].km }))} />}
      </> },
      player.mined >= 50 && { id: "abgebaut", label: "Abgebaut", scene: { ...overworld, span: Math.max(150, side * 5), dim: 0.25, overlay: { kind: "square", ...overworld, size: side } }, content: <>
        <Figure value={player.mined} unit="Blöcke abgebaut" />
        <Title>{`Das wäre ein Loch von ${n(side)} × ${n(side)} × ${n(side)} Blöcken`}</Title>
        <Text>{player.diamonds > 0 && <>Darunter {many(player.diamonds, "Diamanterz", "Diamanterze")}. </>}{player.topUsed && <>Dein meistbenutztes Item: {player.topUsed.name}.</>}</Text>
        {player.topMined.length > 0 && <Rows label="Meist abgebaute Blöcke" rows={itemRows(player.topMined, "mined")} />}
      </> },
      core && core.placed > 50 && { id: "gebaut", label: "Gebaut", scene: core.built ? { ...core.built, dim: 0.42, overlay: { kind: "lapse", src: file("built"), cell: 64, until: 23, seconds: 7 } } : { ...overworld, span: 700, dim: 0.3 }, content: <>
        <Figure value={core.placed} unit="Blöcke platziert" />
        <Title>{core.built ? "Hier hast du gebaut" : "So viel hast du gebaut"}</Title>
        <Rows label="Meist platzierte Blöcke" rows={itemRows(core.topPlaced, "used")} />
      </> },
      core?.partner && { id: "baupartner", label: "Dein Baupartner", scene: { ...(core.hotspot ?? overworld), span: 900, dim: 0.42 }, content: <>
        <Rise className="wr-duo"><Head player={player} size={72} /><Head player={core.partner} size={72} /></Rise>
        <Title>{`Am meisten hast du mit ${core.partner.name} gebaut`}</Title>
        <Text>An denselben Orten habt ihr zusammen {n(core.partner.blocks)} Blöcke platziert.</Text>
      </> },
      core && server && core.buildShare !== null && { id: "bilanz", label: "Gebaut oder abgebaut", scene: { ...overworld, span: 2200, dim: 0.55 }, content: <>
        <Title>{core.buildShare >= 50 ? "Du hast mehr gebaut als abgebaut" : core.buildShare >= server.buildShare ? "Du baust im Verhältnis mehr als der Durchschnitt" : "Du baust lieber ab"}</Title>
        <Text>{n(core.buildShare)} % deiner Blöcke hast du platziert, den Rest abgebaut. Im Durchschnitt sind es {n(server.buildShare)} %.</Text>
        <Balance dots={server.builders} average={server.buildShare} own={{ name: player.name, share: core.buildShare }} />
        {core.biggestDay && core.biggestDay.blocks >= 100 && <Text>Dein größter Tag war der {day(core.biggestDay.at)}: {n(core.biggestDay.blocks)} Blöcke platziert und abgebaut.</Text>}
      </> },
      (!bedrock || core) && player.hours >= 1 && { id: "tode", label: "Deine Tode", scene: core?.deaths ? { world: core.deaths.world, ...core.deaths.frame, dim: 0.5, overlay: { kind: "crosses", points: core.deaths.points } } : { world: "world_nether", x: 900, z: -600, span: 800, dim: 0.45 }, content: player.deaths === 0 ? <>
        <Title>Du bist kein einziges Mal gestorben</Title>
        <Text>Und das in {nd(player.hours)} Stunden mit {n(player.mobKills)} getöteten Mobs.</Text>
      </> : <>
        <Figure value={player.deaths} unit={player.deaths === 1 ? "Tod" : "Tode"} />
        <Title>{player.killers[0] ? `Dein größter Gegner: ${player.killers[0].key === "player" ? "andere Spieler" : player.killers[0].name}` : "Aber kein Mob hat dich erwischt"}</Title>
        <Text>Du hast {n(player.mobKills)} Mobs getötet{player.victims[0] && <>, am häufigsten {player.victims[0].name}</>}.{player.sinceDeathHours >= 5 && <> Dein letzter Tod ist {n(player.sinceDeathHours)} Spielstunden her.</>}</Text>
        {player.killers.length > 1 && <Rows label="Todesursachen" rows={player.killers.map(item => ({ key: item.key, label: item.key === "player" ? "Andere Spieler" : item.name, value: n(item.count), share: item.count / player.killers[0].count }))} />}
        {(core?.killedBy || core?.killed) && <Text>{core.killedBy && <><Player player={core.killedBy} known={isKnown(core.killedBy.uuid)} /> hat dich am häufigsten getötet: {n(core.killedBy.count)} Mal. </>}{core.killed && <>Du hast am häufigsten <Player player={core.killed} known={isKnown(core.killed.uuid)} /> getötet: {n(core.killed.count)} Mal.</>}</Text>}
      </> },
      core && server && core.chat.count > 0 && { id: "chat", label: "Dein Chat", scene: { ...overworld, span: 2800, dim: 0.6 }, content: <>
        <Figure value={core.chat.count} unit={core.chat.count === 1 ? "Chatnachricht" : "Chatnachrichten"} />
        <Title>{core.chat.count >= server.chat.total / server.chat.players ? "Du hast mehr geschrieben als der Durchschnitt" : "Du hast weniger geschrieben als der Durchschnitt"}</Title>
        <Text>Damit bist du auf Platz {n(core.chat.rank)} von {n(server.chat.players)}. Im Durchschnitt waren es {n(server.chat.total / server.chat.players)} Nachrichten. Jeder Strich ist ein Spieler.</Text>
        <ChatLine dots={server.chatters} average={server.chat.total / server.chat.players} own={{ name: player.name, count: core.chat.count }} />
      </> },
      style && player.axes && { id: "typ", label: "Dein Spielstil", scene: { x: 3600, z: -5200, span: 3200, dim: 0.58 }, content: <>
        <Title>{`Du bist ${style.article} ${style.name}`}</Title>
        <Text>{style.text}</Text>
        <Radar axes={player.axes} other={player.twin?.axes} name={player.name} otherName={player.twin?.name} />
        {player.twin && <Text><Player player={player.twin} /> spielt am ähnlichsten wie du.</Text>}
      </> },
      player.records.length > 0 && { id: "rekorde", label: "Deine Rekorde", scene: { ...overworld, span: 1700, dim: 0.52 }, content: <>
        <Title>{`In ${many(player.gold, "Statistik", "Statistiken")} bist du auf Platz 1`}</Title>
        <Text>{player.records.length < player.gold ? "Das sind deine besten:" : "Hier hat dich keiner geschlagen:"}</Text>
        <Rows label="Deine Rekorde" rows={player.records.map(item => ({ key: item.key, icon: <MinecraftIcon statKey={item.key.split("/").map(part => `minecraft:${part}`).join("/")} size={32} />, label: `${item.name} ${item.group}`, note: item.ratio === null ? "Hat sonst keiner gemacht" : item.ratio >= 1.2 ? `${nd(item.ratio)} Mal so viel wie Platz 2` : "Knapp vor Platz 2", value: n(item.value) }))} />
      </> },
      player.rarest && player.featCount >= 5 && { id: "selten", label: "Dein seltenstes Achievement", scene: { x: 6400, z: 5200, span: 2800, dim: 0.52 }, content: <>
        <Title>{player.rarest.holders === 1 ? "Das hast nur du geschafft" : `Das haben nur ${n(player.rarest.holders)} Spieler geschafft`}</Title>
        <Rise className="wr-feat"><MinecraftIcon statKey={player.rarest.key} achievement size={56} /><div><strong>{player.rarest.title}</strong><p>{player.rarest.description}</p><small>{day(player.rarest.at)}, {clock(player.rarest.at)} Uhr</small></div></Rise>
        <Text>Insgesamt hast du {n(player.featCount)} Achievements.</Text>
      </> },
      { id: "bild", label: "Dein Bild", scene: { ...place, span: home ? home.image.size : 1300, dim: 0.5, overlay: home ? { kind: "land", land: home } : undefined }, content: <>
        <Title>Das war dein Wrapped</Title>
        <ShareCard base={`${wrappedHref(player.name)}/bild`} name={player.name} text="Mein CookieAttack Wrapped" />
      </> },
      { id: "weiter", label: "Weiter schauen", scene: { x: 0, z: 0, span: 1300, dim: 0.45 }, content: <>
        <Title>Noch ein Wrapped anschauen?</Title>
        <FindPlayer players={others} suggested={next} />
        <Rise className="wr-more"><Link className="wr-button" data-primary href="/stats/wrapped">Server-Wrapped anschauen</Link></Rise>
      </> },
    ];
    return chapters.filter(chapter => !!chapter);
  }, [player, start, everyone, server]);
  return <Story chapters={chapters} closeUps={closeUps} closeHref={player.bedrock ? "/stats" : playerHref(player.name)} title={`Wrapped von ${player.name}`} />;
}
