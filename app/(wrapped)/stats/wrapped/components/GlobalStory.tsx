"use client";

import { useMemo } from "react";
import type { GlobalWrapped, Ref } from "@/app/stats/lib/wrapped-types";
import { day, n, nd, since } from "../lib/format";
import { deeds } from "../lib/types";
import FindPlayer from "./FindPlayer";
import { Figure, Head, itemRows, LapseCaption, Player, Rise, Rows, Text, Title, WeekGrid, Weeks } from "./parts";
import ShareCard from "./ShareCard";
import Story, { type Chapter } from "./Story";

const EARTH = 40075;
const WEEKDAYS = ["Montags", "Dienstags", "Mittwochs", "Donnerstags", "Freitags", "Samstags", "Sonntags"];
const HOME = { x: 0, z: 0 };
const WHOLE = { ...HOME, span: 21500 };

export default function GlobalStory({ data, players }: { data: GlobalWrapped; players: Ref[] }) {
  const closeUps = useMemo(() => [data.spawn, ...data.nether, data.biggest], [data]);
  const chapters = useMemo<Chapter[]>(() => {
    const known = new Set(players.map(player => player.uuid)), isKnown = (player: Ref) => known.has(player.uuid);
    const hoursAll = Math.round((data.end - data.start) / 3600000), side = Math.cbrt(data.mined);
    const claims = data.pulse.map(week => week.claims), early = claims.slice(0, 5).reduce((a, b) => a + b, 0) / data.chunks;
    const topVictim = data.victims[0], topKiller = data.killers[0], topBlock = data.topMined[0], core = data.core;
    const busiest = Math.max(...core?.week.flat() ?? [0]), busiestDay = core?.week.findIndex(hours => hours.includes(busiest)) ?? 0;
    return [
      { id: "start", label: "Start", scene: { ...HOME, span: 1300, dim: 0.25 }, content: <>
        <Title level={1}>{`${n(data.players)} Spieler, eine Welt`}</Title>
        <Text>Am {day(data.start)} ging CookieAttack 6 los.</Text>
        <Rise><p className="wr-note">Scrollen, wischen oder Pfeiltasten</p></Rise>
      </> },
      ...(core ? [{ id: "erster-block", label: "Der erste Block", scene: { x: core.firstBlock.x, z: core.firstBlock.z, span: 260, dim: 0.15, overlay: { kind: "pin", x: core.firstBlock.x, z: core.firstBlock.z } }, content: <>
        <Title>Das war der erste Block</Title>
        <Text><Player player={core.firstBlock.player} known={isKnown(core.firstBlock.player)} /> hat hier {n((core.firstBlock.at - data.start) / 1000)} Sekunden nach dem Start den ersten Block platziert: {core.firstBlock.item}.</Text>
        <Rise><p className="wr-note">Koordinaten: {core.firstBlock.x}, {core.firstBlock.y}, {core.firstBlock.z}</p></Rise>
      </> }] satisfies Chapter[] : []),
      { id: "zeit", label: "Spielzeit", scene: { x: -3000, z: -1200, span: 3600, dim: 0.45 }, content: <>
        <Figure value={data.hours} unit="Stunden" />
        <Title>So viel Zeit habt ihr miteinander verbracht</Title>
        <Text>Eine einzelne Person müsste dafür {n(data.hours / 24)} Tage am Stück wach bleiben.</Text>
      </> },
      { id: "die-ersten", label: "Die Ersten", scene: { world: "world_nether", ...HOME, span: 850, dim: 0.35 }, content: <>
        <Title>Sie waren die Ersten</Title>
        <Text>So lange nach dem Start hat es gedauert:</Text>
        <Rows label="Die Ersten" rows={data.firsts.map(item => ({ key: item.key, icon: <Head player={item.player} size={36} />, label: <Player player={item.player} known={isKnown(item.player)} />, note: deeds[item.key] ?? item.description, value: since(item.at - data.start) }))} />
      </> },
      { id: "claims", label: "Die Claims", scene: { ...WHOLE, dim: 0.55, overlay: { kind: "lapse", src: "/wrapped/claims.json", cell: 16, until: hoursAll, seconds: 11 } }, content: <>
        <Title>So habt ihr die Map geclaimt</Title>
        <LapseCaption start={data.start} unit="Chunks" />
        <Text>Das ist nur die Overworld. Insgesamt habt ihr {n(data.chunks)} Chunks in {n(data.lands)} Lands geclaimt.</Text>
      </> },
      { id: "zusammen", label: "Zusammen", scene: { x: data.biggest.center[0], z: data.biggest.center[1], span: data.biggest.image.size * 0.8, dim: 0.2, overlay: { kind: "land", land: data.biggest } }, content: <>
        <Title>Die meisten haben zusammen gewohnt</Title>
        <Rise className="wr-dots"><span role="img" aria-label={`${data.shared} von ${data.lands} Lands haben mehrere Spieler`}>{Array.from({ length: data.lands }, (_, index) => <i key={index} data-marked={index < data.shared || undefined} style={{ animationDelay: `${600 + index * 9}ms` }} />)}</span></Rise>
        <Text>{n(data.shared)} von {n(data.lands)} Lands haben mehr als einen Spieler.{data.connected && <> Die meisten Mitbewohner hat <Player player={data.connected} known={isKnown(data.connected)} />: {data.connected.people} Spieler in {data.connected.lands} Lands.</>}</Text>
        <Rise><p className="wr-note">Auf der Karte: {data.biggest.name && `${data.biggest.name}, `}das größte Land mit {n(data.biggest.chunks)} Chunks</p></Rise>
      </> },
      { id: "strecke", label: "Die Strecke", scene: { ...WHOLE, dim: 0.62, overlay: { kind: "path", blocks: data.km * 1000 } }, content: <>
        <Figure value={data.km} unit="Kilometer" />
        <Title>{data.km < EARTH ? "Fast einmal um die Erde" : `${nd(data.km / EARTH)} Mal um die Erde`}</Title>
        <Text>{data.km < EARTH && <>Es fehlen nur noch {n(EARTH - data.km)} km. </>}Die Linie auf der Karte zeigt eure gesamte Strecke.</Text>
        <Rows label="Fortbewegung" rows={data.travel.slice(0, 5).map(item => ({ key: item.mode, label: item.mode, value: `${n(item.km)} km`, share: item.km / data.travel[0].km }))} />
      </> },
      { id: "abgebaut", label: "Abgebaut", scene: { ...HOME, span: 620, dim: 0.25, overlay: { kind: "square", ...HOME, size: side } }, content: <>
        <Figure value={data.mined} unit="Blöcke abgebaut" />
        <Title>{`Das wäre ein Loch von ${n(side)} × ${n(side)} × ${n(side)} Blöcken`}</Title>
        <Text>So groß wäre es am Spawn. {n(topBlock.count / data.mined * 100)} % davon waren {topBlock.name}.</Text>
        <Rows label="Meist abgebaute Blöcke" rows={itemRows(data.topMined.slice(0, 5), "mined")} />
      </> },
      ...(core ? [
        { id: "gebaut", label: "Gebaut", scene: { ...WHOLE, dim: 0.58, overlay: { kind: "lapse", src: "/wrapped/heat.json", cell: 64, until: data.pulse.length, seconds: 9 } }, content: <>
          <Figure value={core.placed} unit="Blöcke platziert" />
          <Title>Hier habt ihr gebaut</Title>
          {core.explosions.length > 0 && <Text>Gesprengt wurden auch viele: {core.explosions.filter(entry => ["tnt", "creeper"].includes(entry.source)).map(entry => `${n(entry.count)} durch ${entry.name}`).join(" und ")}.</Text>}
          <Rows label="Meist platzierte Blöcke" rows={itemRows(core.topPlaced.slice(0, 5), "used")} />
        </> },
        { id: "bester-tag", label: "Der größte Tag", scene: { x: -3600, z: 5600, span: 3000, dim: 0.52 }, content: <>
          <Figure value={core.bestDay.blocks} unit="Blöcke" />
          <Title>{`Am ${day(core.bestDay.at)} habt ihr am meisten geschafft`}</Title>
          <Text>So viele Blöcke habt ihr an diesem Tag alle zusammen platziert und abgebaut. An einem normalen Tag waren es zusammen {n(core.bestDay.average)}.</Text>
          <Text>Am meisten hat an diesem Tag <Player player={core.bestDay.player} known={isKnown(core.bestDay.player)} /> geschafft: {n(core.bestDay.own)} Blöcke alleine.</Text>
        </> },
        { id: "orte", label: "Die beliebtesten Orte", scene: { ...WHOLE, dim: 0.66, overlay: { kind: "heat", src: "/wrapped/visitors.json", cell: 64, max: core.busiest[0].players } }, content: <>
          <Title>Hier waren die meisten von euch</Title>
          <Text>Je heller, desto mehr verschiedene Spieler haben dort etwas gemacht. Der Spawn zählt nicht mit.</Text>
          <Rows label="Die beliebtesten Orte" rows={core.busiest.map(place => ({ key: `${place.x},${place.z}`, label: place.land ?? `Bei ${place.x}, ${place.z}`, value: `${n(place.players)} Spieler`, share: place.players / core.busiest[0].players, note: place.land ? `${place.x}, ${place.z}` : undefined }))} />
        </> },
      ] satisfies Chapter[] : []),
      { id: "tode", label: "Die Tode", scene: core ? { ...WHOLE, dim: 0.6, overlay: { kind: "crosses", src: "/wrapped/deaths.json" } } : { world: "world_nether", x: 900, z: -600, span: 800, dim: 0.45 }, content: <>
        <Figure value={data.deaths} unit="Tode" />
        <Title>{topKiller.key === "player" ? "Am häufigsten habt ihr euch gegenseitig getötet" : `Am gefährlichsten: ${topKiller.name}`}</Title>
        <Rows label="Todesursachen" rows={data.killers.slice(0, 5).map(item => ({ key: item.key, label: item.name, value: n(item.count), share: item.count / topKiller.count }))} />
        {core?.deadliest && <Text>Am gefährlichsten war es {core.deadliest.land ? `bei ${core.deadliest.land}` : `bei ${core.deadliest.x}, ${core.deadliest.z}`}: {n(core.deadliest.deaths)} Tode an einem Ort.</Text>}
      </> },
      { id: "mobs", label: "Die Mobs", scene: { x: 4200, z: -4300, span: 2600, dim: 0.5 }, content: <>
        <Figure value={data.mobKills} unit="Mobs getötet" />
        <Title>{`${n(topVictim.count / data.mobKills * 100)} % davon waren ${topVictim.name}`}</Title>
        <Rows label="Meist getötete Mobs" rows={data.victims.map(item => ({ key: item.key, label: item.name, value: n(item.count), share: item.count / topVictim.count }))} />
      </> },
      ...(core ? [
        { id: "online", label: "Online", scene: { x: -6200, z: 3600, span: 3400, dim: 0.58 }, content: <>
          <Title>{`${WEEKDAYS[busiestDay]} um ${core.week[busiestDay].indexOf(busiest)} Uhr war am meisten los`}</Title>
          <WeekGrid week={core.week} />
        </> },
        { id: "chat", label: "Der Chat", scene: { x: -1800, z: -7400, span: 3000, dim: 0.62 }, content: <>
          <Figure value={core.chat.total} unit="Chatnachrichten" />
          <Title>Das habt ihr am meisten geschrieben</Title>
          <Rise><ol className="wr-quotes">{core.chat.top.map(message => <li key={message.text}><q>{message.text}</q><span>{n(message.count)} Mal</span></li>)}</ol></Rise>
          <Text>Am meisten geschrieben hat <Player player={core.chat.best} known={isKnown(core.chat.best)} />: {n(core.chat.best.count)} Nachrichten.</Text>
        </> },
        { id: "befehle", label: "Die Befehle", scene: { x: 7200, z: -2400, span: 3000, dim: 0.6 }, content: <>
          <Title>{`Euer Lieblingsbefehl: /${core.commands[0].name}`}</Title>
          <Rows label="Meist benutzte Befehle" rows={core.commands.slice(0, 7).map(command => ({ key: command.name, label: `/${command.name}`, value: `${n(command.count)} Mal`, share: command.count / core.commands[0].count }))} />
        </> },
      ] satisfies Chapter[] : []),
      { id: "verlauf", label: "Der Verlauf", scene: { x: -5200, z: -6400, span: 3600, dim: 0.52 }, content: core ? <>
        <Title>Am Anfang war am meisten los</Title>
        <Text>{n(core.playedWeeks.slice(0, 5).reduce((a, b) => a + b, 0) / core.playedWeeks.reduce((a, b) => a + b, 0) * 100)} % eurer Spielzeit war in den ersten fünf Wochen. In der ersten Woche habt ihr zusammen {n(core.playedWeeks[0])} Stunden gespielt.</Text>
        <Weeks values={core.playedWeeks} start={data.start} marked={week => week < 5} label="Gespielte Stunden pro Woche" />
        <Rise><p className="wr-note">Gespielte Stunden pro Woche</p></Rise>
      </> : <>
        <Title>Am Anfang war am meisten los</Title>
        <Text>{n(early * 100)} % aller Chunks habt ihr in den ersten fünf Wochen geclaimt.</Text>
        <Weeks values={claims} start={data.start} marked={week => week < 5} label="Neue Claims pro Woche" />
        <Rise><p className="wr-note">Neue Claims pro Woche</p></Rise>
      </> },
      { id: "einzig", label: "Nur einer", scene: { x: 6400, z: 5200, span: 2800, dim: 0.52 }, content: <>
        <Title>{`${n(data.lonely.length)} Achievements hat nur ein Spieler`}</Title>
        <Rows label="Achievements mit nur einem Spieler" rows={data.lonely.slice(0, 8).map(item => ({ key: item.key, icon: <Head player={item.player} size={36} />, label: <Player player={item.player} known={isKnown(item.player)} />, note: deeds[item.key] ?? item.description, value: day(item.at) }))} />
      </> },
      { id: "titel", label: "Die Titel", scene: { x: 1500, z: 2600, span: 3200, dim: 0.52 }, content: <>
        <Title>Eure Titel</Title>
        <Rows label="Titel" rows={data.awards.map(item => ({ key: item.title, icon: <Head player={item.player} size={40} />, label: item.title, note: <><Player player={item.player} known={isKnown(item.player)} />, {item.reason.charAt(0).toLowerCase() + item.reason.slice(1)}</>, value: item.value }))} />
      </> },
      { id: "bild", label: "Das Bild", scene: { ...WHOLE, dim: 0.62, overlay: { kind: "lapse", src: "/wrapped/claims.json", cell: 16, until: hoursAll, seconds: 2 } }, content: <>
        <Title>Danke fürs Mitspielen</Title>
        <ShareCard base="/stats/wrapped/bild" name="Server" text="CookieAttack 6 Wrapped" />
      </> },
      { id: "du", label: "Dein Wrapped", scene: { ...HOME, span: 1100, dim: 0.45 }, content: <>
        <Title>Jetzt bist du dran</Title>
        <Text>Such deinen Namen und schau dir dein eigenes Wrapped an.</Text>
        <FindPlayer players={players} />
      </> },
    ];
  }, [data, players]);
  return <Story chapters={chapters} closeUps={closeUps} closeHref="/stats" title="CookieAttack Wrapped" />;
}
