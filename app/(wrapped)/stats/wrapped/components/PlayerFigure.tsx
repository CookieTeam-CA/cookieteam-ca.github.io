"use client";

import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "motion/react";
import type { SkinViewer } from "skinview3d";
import { disposeSkinViewer } from "@/app/lib/dispose-skin-viewer";
import { easeInOut } from "../lib/camera";
import { isBedrock, skinUrl } from "../lib/skins";

const API = (process.env.NEXT_PUBLIC_COOKIECAPES_API_URL || "https://api.cookieattack.de").replace(/\/+$/, "");

/** The current public CookieCapes cape, if the player wears one. */
async function currentCape(uuid: string, signal: AbortSignal): Promise<string | null> {
  try {
    const response = await fetch(`${API}/get_player?identifier=${uuid}`, { signal });
    const id = response.ok ? (await response.json() as { cape_id?: unknown }).cape_id : null;
    return typeof id === "number" && id > 0 ? `${API}/capes/${id}.png` : null;
  } catch { return null; }
}

/** The player in 3D: with a cape they turn around and look back, without one they wave. */
export default function PlayerFigure({ uuid, name }: { uuid: string; name: string }) {
  const host = useRef<HTMLDivElement>(null), reduced = useReducedMotion() ?? false;
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const container = host.current;
    if (!container) return;
    const canvas = document.createElement("canvas"), controller = new AbortController();
    container.appendChild(canvas);
    let viewer: SkinViewer | null = null;
    (async () => {
      const [{ SkinViewer, FunctionAnimation }, cape] = await Promise.all([import("skinview3d"), isBedrock(uuid) ? null : currentCape(uuid, controller.signal)]);
      if (controller.signal.aborted) return;
      viewer = new SkinViewer({ canvas, width: container.clientWidth, height: container.clientHeight, pixelRatio: Math.min(window.devicePixelRatio, 2), zoom: 0.8, renderPaused: true });
      viewer.controls.enableZoom = false; viewer.controls.enablePan = false;
      await viewer.loadSkin(skinUrl(uuid));
      const worn = cape ? await Promise.resolve(viewer.loadCape(cape)).then(() => true, () => false) : false;
      if (controller.signal.aborted) return;
      viewer.animation = new FunctionAnimation((player, progress) => {
        const time = reduced ? 10 : progress, { skin } = player, sway = Math.sin(time * 2.2), t = easeInOut(Math.min(1, Math.max(0, (time - 0.7) / 1.3)));
        skin.leftLeg.rotation.x = -0.18; skin.rightLeg.rotation.x = 0.18;
        skin.rightArm.rotation.x = 0.14 + sway * 0.05; skin.rightArm.rotation.z = -0.08;
        if (worn) {
          player.rotation.y = -0.4 + t * 2.95; skin.head.rotation.y = 0.1 - t * 1.12; skin.head.rotation.x = -0.04 + sway * 0.02;
          skin.leftArm.rotation.x = -0.14 - sway * 0.05; skin.leftArm.rotation.z = 0.08;
          player.cape.rotation.x = 0.32 + Math.sin(t * Math.PI) * 0.5 + sway * 0.07;
        } else {
          player.rotation.y = -0.4; skin.head.rotation.y = 0.18; skin.head.rotation.x = -0.03 + sway * 0.02;
          skin.leftArm.rotation.x = 0; skin.leftArm.rotation.z = 0.08 + t * (2.45 + Math.sin(time * 7) * 0.22);
        }
      });
      if (reduced) { viewer.animation.speed = 0; viewer.animation.update(viewer.playerObject, 0); viewer.render(); viewer.controls.addEventListener("change", () => viewer?.render()); }
      else viewer.renderPaused = false;
      setReady(true);
    })().catch(() => { /* The name stays; the figure is a bonus. */ });
    return () => { controller.abort(); disposeSkinViewer(viewer); canvas.remove(); };
  }, [uuid, reduced]);
  return <div ref={host} className="wr-figure-3d" data-ready={ready || undefined} role="img" aria-label={`3D-Skin von ${name}`} />;
}
