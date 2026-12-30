"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Check, Download, Link2, Share2 } from "lucide-react";
import { rise } from "./parts";

/** The picture at the end. It is loaded ahead of the tap, because browsers only open the share sheet right after one. */
export default function ShareCard({ base, name, text }: { base: string; name: string; text: string }) {
  const image = `${base}/story.png`, filename = `CookieAttack-Wrapped-${name}.png`;
  const file = useRef<File | null>(null), pending = useRef<Promise<void> | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  const [source, setSource] = useState<string>();
  /** Loads the picture once; after a failure the next call tries again. */
  const load = useCallback(() => pending.current ??= fetch(image).then(response => { if (!response.ok) throw new Error(String(response.status)); return response.blob(); }).then(blob => {
    file.current = new File([blob], filename, { type: "image/png" });
    setSource(URL.createObjectURL(blob)); setState("ready");
    setCanShare(!!navigator.canShare?.({ files: [file.current] }));
  }).catch(() => { pending.current = null; setState("failed"); }), [image, filename]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => () => { if (source) URL.revokeObjectURL(source); }, [source]);
  const save = async () => {
    if (!file.current) { setState("loading"); await load(); }
    if (!file.current) return;
    const link = document.createElement("a"), url = URL.createObjectURL(file.current);
    link.href = url; link.download = filename; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };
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
      <button type="button" className="wr-button" data-primary={!canShare || undefined} onClick={save}><Download size={18} strokeWidth={1.5} />Bild speichern</button>
      <button type="button" className="wr-button" onClick={copy}>{copied ? <Check size={18} strokeWidth={1.5} /> : <Link2 size={18} strokeWidth={1.5} />}<span aria-live="polite">{copied ? "Kopiert" : "Link kopieren"}</span></button>
    </div>
  </motion.div>;
}
