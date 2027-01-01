"use client";

import { useTranslations } from "@/app/cookiecapes/i18n/client";
import Link from "next/link";
import Image from "next/image";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { UserRound } from "lucide-react";
import { fetchPlayerCountAction } from "../actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import StatNumber from "@/app/components/StatNumber";
import SiteHeader from "@/app/components/SiteHeader";

interface NavbarIdentity {
  name: string;
  image?: string | null;
  minecraftUuid?: string;
}

export default function CookieNavbar({ identity = null }: { identity?: NavbarIdentity | null }) {
  const { t, locale } = useTranslations();
  const pathname = usePathname();
  const [totalPlayers, setTotalPlayers] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const fetchData = async () => {
      try {
        const count = await fetchPlayerCountAction();
        if (active) setTotalPlayers(count);
      } catch {
        if (active) setTotalPlayers(null);
      }
    };
    void fetchData();
    const interval = setInterval(fetchData, 60000);
    return () => { active = false; clearInterval(interval); };
  }, []);

  if (pathname?.startsWith("/cookiecapes/editor")) return null;

  const avatar = identity?.minecraftUuid
    ? `https://minotar.net/helm/${encodeURIComponent(identity.minecraftUuid)}/40`
    : identity?.image;
  const isAccount = pathname?.startsWith("/cookiecapes/account");

  const account = <Button asChild variant="outline" className={cn("group h-11 min-w-11 shrink gap-2.5 rounded-xl px-1.5 py-0 focus-visible:ring-orange-400/50 sm:pr-3", isAccount ? "border-orange-400/40 bg-orange-400/10 hover:bg-orange-400/15 dark:border-orange-400/40 dark:bg-orange-400/10 dark:hover:bg-orange-400/15" : "border-white/10 bg-white/3 hover:bg-white/8 dark:border-white/10 dark:bg-white/3 dark:hover:bg-white/8")}>
    <Link href="/cookiecapes/account" aria-current={isAccount ? "page" : undefined} aria-label={identity ? `${t("Your account")}: ${identity.name}` : t("Sign in")}>
      <span className={`flex size-8 shrink-0 items-center justify-center overflow-hidden bg-white/5 ring-1 ring-white/10 ${identity?.minecraftUuid || !avatar ? "rounded-lg" : "rounded-full"}`}>
        {avatar ? <Image src={avatar} alt="" width={32} height={32} unoptimized className={`size-8 object-cover ${identity?.minecraftUuid ? "[image-rendering:pixelated]" : ""}`} /> : <UserRound aria-hidden="true" className="size-4 text-orange-400" />}
      </span>
      <span className="hidden max-w-24 truncate text-sm font-medium leading-none text-zinc-100 group-hover:text-white group-aria-[current=page]:text-orange-300 sm:block">{identity?.name ?? t("Sign in")}</span>
    </Link>
  </Button>;

  return <SiteHeader locale={locale} account={account} action={{ href: "/cookiecapes#setup-wizard", label: t("Create a cape") }}
    badges={totalPlayers === null ? undefined : { "/cookiecapes/players": <span className="text-xs text-zinc-500 tabular-nums"><StatNumber value={totalPlayers} locale={locale} /></span> }} />;
}
