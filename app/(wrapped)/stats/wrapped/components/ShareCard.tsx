"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { rise } from "./parts";

/** The picture at the end. It is loaded ahead of the tap, because browsers only open the share sheet right after one. */
export default function ShareCard({ base, name, text }: { base: string; name: string; text: string }) {
  const image = `${base}/story.png`, filename = `CookieAttack-Wrapped-${name}.png`;
  const file = useRef<File | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [source, setSource] = useState<string>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    fetch(image, { signal: controller.signal }).then(response => { if (!response.ok) throw new Error(String(response.status)); return response.blob(); }).then(blob => {
      file.current = new File([blob], filename, { type: "image/png" });
      url = URL.createObjectURL(blob);
      setSource(url); setState("ready");
      setCanShare(!!navigator.canShare?.({ files: [file.current] }));
    }).catch(() => { if (!controller.signal.aborted) setState("failed"); });
    return () => { controller.abort(); if (url) URL.revokeObjectURL(url); };
  }, [image, filename]);
  const share = async () => {
    if (!file.current) return;
    try { await navigator.share({ files: [file.current], text, url: location.origin + base.replace(/\/bild$/, "") }); }
    catch { /* The share sheet was closed. */ }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(location.origin + base.replace(/\/bild$/, "")); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    catch { /* Without clipboard access the address bar still has the link. */ }
  };
  return <motion.div className="wr-share" variants={rise}>
    <div className="wr-poster" data-state={state}>
      {source && <motion.img src={source} alt={`Wrapped-Bild von ${name}`} width={1080} height={1920} initial={{ opacity: 0, y: 24, rotate: -4 }} animate={{ opacity: 1, y: 0, rotate: 0 }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />}
      {state !== "ready" && <span role="status">{state === "loading" ? "Bild wird geladen" : "Das Bild konnte nicht geladen werden"}</span>}
    </div>
    <div className="wr-actions">
      {canShare && <button type="button" className="wr-button" data-primary onClick={share}><Share2 size={18} strokeWidth={1.5} />Bild teilen</button>}
      <a className="wr-button" data-primary={!canShare || undefined} href={source ?? image} download={filename}><Download size={18} strokeWidth={1.5} />Bild speichern</a>
      <button type="button" className="wr-button" onClick={copy}>{copied ? <Check size={18} strokeWidth={1.5} /> : <Link2 size={18} strokeWidth={1.5} />}<span aria-live="polite">{copied ? "Kopiert" : "Link kopieren"}</span></button>
    </div>
  </motion.div>;
}
