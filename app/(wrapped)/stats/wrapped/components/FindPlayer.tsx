"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { Search } from "lucide-react";
import type { Ref } from "@/app/stats/lib/wrapped-types";
import { wrappedHref } from "../lib/format";
import { plainName } from "../lib/skins";
import { Head, rise } from "./parts";

export default function FindPlayer({ players, suggested }: { players: Ref[]; suggested?: Ref[] }) {
  const [query, setQuery] = useState("");
  const router = useRouter();
  const found = useMemo(() => {
    const text = query.trim().toLowerCase();
    if (!text && suggested?.length) return suggested.slice(0, 5);
    const starts = (name: string) => name.toLowerCase().startsWith(text) || plainName(name).toLowerCase().startsWith(text);
    return players.filter(player => player.name.toLowerCase().includes(text)).sort((a, b) => Number(starts(b.name)) - Number(starts(a.name))).slice(0, text ? 6 : 5);
  }, [players, suggested, query]);
  return <motion.form className="wr-find" variants={rise} role="search" onSubmit={event => { event.preventDefault(); if (query.trim() && found[0]) router.push(wrappedHref(found[0].name)); }}>
    <label><Search size={18} strokeWidth={1.5} aria-hidden="true" /><span className="sr-only">Minecraft-Name</span><input onKeyDown={event => { if (event.key === "Escape" && query) { event.preventDefault(); setQuery(""); } }} value={query} onChange={event => setQuery(event.target.value)} placeholder="Minecraft-Name" autoComplete="off" spellCheck={false} enterKeyHint="go" /></label>
    <ul data-scroll>{found.map(player => <li key={player.uuid}><Link href={wrappedHref(player.name)} prefetch={false}><Head player={player} size={28} />{player.name}</Link></li>)}</ul>
    {!found.length && <p className="wr-note">Kein Spieler gefunden</p>}
  </motion.form>;
}
