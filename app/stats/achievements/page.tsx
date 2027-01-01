import type { Metadata } from "next";
import Catalog from "../components/Catalog";
import { type Query } from "../lib/query";
import { Hero } from "../components/UI";
export const metadata: Metadata = { title: "Achievements", alternates: { canonical: "/stats/achievements" } };
export default async function AchievementsPage({ searchParams }: { searchParams: Promise<Query> }) { return <><Hero title="Achievements" description="Wer hat es zuerst geschafft? Für jedes Achievement zählt der früheste Abschluss." /><Catalog query={await searchParams} achievement /></>; }
