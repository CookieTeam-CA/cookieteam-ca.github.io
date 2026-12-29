"use client";

import { useEffect, useRef } from "react";
import type { CloseUp, Land, WorldName } from "@/app/stats/lib/wrapped-types";
import tileIndex from "@/app/stats/data/wrapped-tiles.json";
import { bounce, easeInOut, easeOut, flight, type View } from "../lib/camera";

export type Overlay =
  /** Cells appear over time: [x, z, time, weight?]. */
  | { kind: "lapse"; src: string; cell: number; until: number; seconds: number }
  | { kind: "land"; land: Land }
  | { kind: "path"; blocks: number }
  /** Real routes: segments of [x, z, hours]. */
  | { kind: "trail"; src: string }
  /** How many players were in each cell: [x, z, players]. */
  | { kind: "heat"; src: string; cell: number; max: number }
  /** Places marked with a cross, either listed or from a file. */
  | { kind: "crosses"; src?: string; points?: [number, number][] }
  | { kind: "pin"; x: number; z: number }
  /** A square drawn to scale. */
  | { kind: "square"; x: number; z: number; size: number };
export type Scene = View & { world?: WorldName; dim?: number; overlay?: Overlay };
/** Time lapse position, for captions: hours since the start and cells drawn. */
export type LapseTick = (hours: number, cells: number) => void;

const WORLD_SIZE = 20480;
const ORANGE = "#ff7b00";
type Cells = number[][];
type Tile = { image: HTMLImageElement; loaded: number };
const tileSets = Object.fromEntries(Object.entries(tileIndex).map(([world, zooms]) => [world, Object.fromEntries(Object.entries(zooms).map(([zoom, names]) => [zoom, new Set(names)]))])) as Partial<Record<WorldName, Record<string, Set<string>>>>;
const focus = (width: number, height: number) => width > 900 ? [width * 0.69, height * 0.5] : [width * 0.5, height * 0.27];

/** Softens the edges of a close-up so it melts into the coarse overview. */
function feather(image: HTMLImageElement) {
  const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = image.naturalWidth;
  const context = canvas.getContext("2d");
  if (!context) return image;
  context.drawImage(image, 0, 0);
  context.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[size, 0], [0, size]]) {
    const gradient = context.createLinearGradient(0, 0, x, y);
    gradient.addColorStop(0, "#0000"); gradient.addColorStop(0.14, "#000"); gradient.addColorStop(0.86, "#000"); gradient.addColorStop(1, "#0000");
    context.fillStyle = gradient; context.fillRect(0, 0, size, size);
  }
  return canvas;
}

export default function MapStage({ scene, closeUps, reduced, onTick }: { scene: Scene; closeUps: CloseUp[]; reduced: boolean; onTick?: LapseTick }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const goRef = useRef<((scene: Scene) => void) | null>(null);
  const tickRef = useRef(onTick);
  const firstScene = useRef(scene);
  useEffect(() => { tickRef.current = onTick; }, [onTick]);

  useEffect(() => {
    const canvas = canvasRef.current, context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let frame: number | undefined, disposed = false;
    const images = new Map<string, HTMLImageElement | HTMLCanvasElement | null>(), cells = new Map<string, Cells | null>();
    const load = (src: string, soft = false) => {
      if (images.has(src)) return images.get(src) ?? null;
      images.set(src, null);
      const image = new Image();
      image.decoding = "async";
      image.onload = () => { if (!disposed) { images.set(src, soft ? feather(image) : image); request(); } };
      image.src = src;
      return null;
    };
    const loadCells = (src: string, sorted = true) => {
      if (cells.has(src)) return cells.get(src) ?? null;
      cells.set(src, null);
      fetch(src).then(response => response.ok ? response.json() : []).catch(() => []).then((value: Cells) => {
        if (disposed) return;
        cells.set(src, sorted ? value.sort((a, b) => a[2] - b[2]) : value); if (!reduced) overlayStart = performance.now(); request();
      });
      return null;
    };

    let tiles = new Map<string, Tile>();
    /** Loads the tiles for where the camera will land; those of the last stop stay until then. */
    function loadTiles(target: Scene) {
      const width = canvas!.clientWidth, height = canvas!.clientHeight, scale = Math.min(width, height) / target.span, density = scale * Math.min(window.devicePixelRatio, 1.5);
      const zoom = density > 0.34 ? 1 : density > 0.13 ? 2 : 0, sets = tileSets[target.world ?? "world"]?.[zoom], [cx, cy] = focus(width, height), span = 512 * 2 ** zoom;
      const next = new Map<string, Tile>();
      if (zoom && sets) for (let x = Math.floor((target.x - cx / scale) / span); x * span < target.x + (width - cx) / scale; x++) for (let z = Math.floor((target.z - cy / scale) / span); z * span < target.z + (height - cy) / scale; z++) {
        if (!sets.has(`${x}_${z}`)) continue;
        const key = `${target.world ?? "world"}/${zoom}/${x}_${z}`, known = tiles.get(key);
        if (known) { next.set(key, known); continue; }
        const tile: Tile = { image: new Image(), loaded: 0 };
        tile.image.decoding = "async";
        tile.image.onload = () => { if (!disposed) { tile.loaded = performance.now(); request(); } };
        tile.image.src = `/wrapped/tiles/${key}.avif`;
        next.set(key, tile);
      }
      for (const [key, tile] of tiles) if (!next.has(key) && next.size + 1 < 160) next.set(key, tile);
      tiles = next;
    }
    let current = firstScene.current;
    // The opening shot falls towards its target from high above.
    let origin: View = reduced ? current : { x: current.x * 0.4, z: current.z * 0.4, span: Math.max(current.span * 1.9, 15000) };
    let path = flight(origin, current), start = performance.now(), overlayStart = start + path.duration;
    let previousDim = 0.9, view = origin, world: WorldName = current.world ?? "world", worldChange = false, animating = true;
    let walk: ReturnType<typeof bounce> | null = null;
    if (reduced) { path = { duration: 0, at: () => current }; overlayStart = start - 60000; }
    load(`/wrapped/${world}.webp`);
    loadTiles(current);

    function draw(now: number) {
      if (!canvas || !context) return;
      const ratio = Math.min(window.devicePixelRatio, 1.5), width = canvas.clientWidth, height = canvas.clientHeight;
      if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) { canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio); }
      const raw = path.duration ? Math.min(1, (now - start) / path.duration) : 1, t = easeInOut(raw);
      view = path.at(t);
      const target = current.world ?? "world";
      if (worldChange && raw >= 0.5) { world = target; worldChange = false; }
      const crossing = pendingFade ? Math.abs(raw * 2 - 1) : 1;
      // After landing the camera keeps breathing in very slowly for a few seconds.
      const rest = reduced ? 0 : Math.max(0, now - start - path.duration);
      const drift = 1 - 0.035 * easeOut(Math.min(1, rest / 14000));
      const scale = Math.min(width, height) / (view.span * drift);
      const [cx, cy] = focus(width, height);
      const sx = (x: number) => (x - view.x) * scale + cx, sz = (z: number) => (z - view.z) * scale + cy;

      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.clearRect(0, 0, width, height);
      context.globalAlpha = crossing;
      const overview = load(`/wrapped/${world}.webp`);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "medium";
      if (overview) context.drawImage(overview, sx(-WORLD_SIZE / 2), sz(-WORLD_SIZE / 2), WORLD_SIZE * scale, WORLD_SIZE * scale);
      let fading = false;
      for (const level of ["2", "1"]) for (const [key, tile] of tiles) {
        const [tileWorld, zoom, name] = key.split("/");
        if (zoom !== level || tileWorld !== world || !tile.loaded) continue;
        const span = 512 * 2 ** Number(zoom), [x, z] = name.split("_").map(Number), left = sx(x * span), top = sz(z * span), edge = span * scale;
        if (left > width || top > height || left + edge < 0 || top + edge < 0 || edge < 40) continue;
        const appear = reduced ? 1 : Math.min(1, (now - tile.loaded) / 350);
        if (appear < 1) fading = true;
        context.globalAlpha = crossing * appear;
        context.imageSmoothingEnabled = scale * 2 ** Number(zoom) < 1.6;
        // Half a pixel of overlap hides the seams between tiles.
        context.drawImage(tile.image, left, top, edge + 0.5, edge + 0.5);
      }
      for (const land of closeUps) {
        const { image } = land, picture = land.world === world && image.size * scale > 60 && sx(image.x) < width && sz(image.z) < height && sx(image.x + image.size) > 0 && sz(image.z + image.size) > 0 ? load(image.src, true) : null;
        if (!picture) continue;
        context.globalAlpha = crossing * Math.min(1, (image.size * scale - 60) / 160);
        context.imageSmoothingEnabled = picture.width / image.size * 1.4 > scale;
        context.drawImage(picture, sx(image.x), sz(image.z), image.size * scale, image.size * scale);
      }
      context.globalAlpha = 1;
      const dim = previousDim + ((current.dim ?? 0.35) - previousDim) * t;
      context.fillStyle = `rgba(5,5,5,${dim})`; context.fillRect(0, 0, width, height);

      const overlay = current.overlay, elapsed = now - overlayStart;
      let busy = fading || raw < 1 || rest < 14000 && !reduced;
      if (overlay && elapsed > 0 && world === target) {
        if (overlay.kind === "lapse") {
          const list = loadCells(overlay.src);
          if (list) {
            const progress = Math.min(1, elapsed / 1000 / overlay.seconds);
            // Most of the season happened in the first weeks, so early hours get more screen time.
            const hours = overlay.until * progress ** 2.4;
            const size = Math.max(overlay.cell * scale, 2.5);
            let shown = 0;
            for (const [x, z, time, weight = 1] of list) {
              if (time > hours) break;
              shown++;
              const fresh = Math.max(0, 1 - (hours - time) / (overlay.until * 0.035));
              context.globalAlpha = Math.min(1, 0.55 + fresh * 0.45) * Math.min(1, 0.4 + Math.log10(weight + 1) / 3.5);
              context.fillStyle = fresh > 0.35 && progress < 1 ? "#fff" : ORANGE;
              const grow = progress < 1 ? fresh * 3 : 0;
              context.fillRect(sx(x * overlay.cell) - grow / 2, sz(z * overlay.cell) - grow / 2, size + grow, size + grow);
            }
            context.globalAlpha = 1;
            tickRef.current?.(hours, shown);
            busy ||= progress < 1;
          }
        } else if (overlay.kind === "land") {
          const { claims, center } = overlay.land, size = 16 * scale;
          const claimed = new Set(claims.map(([x, z]) => `${x},${z}`));
          context.strokeStyle = ORANGE; context.lineWidth = 2;
          for (const [x, z] of claims) {
            const delay = Math.hypot(x * 16 - center[0], z * 16 - center[1]) * 1.6;
            const appear = reduced ? 1 : easeOut(Math.min(1, Math.max(0, (elapsed - delay) / 420)));
            if (appear < 1 && delay < 3000) busy = true;
            if (!appear) continue;
            const left = sx(x * 16), top = sz(z * 16);
            context.globalAlpha = 0.24 * appear; context.fillStyle = ORANGE;
            context.fillRect(left, top, size + 0.5, size + 0.5);
            context.globalAlpha = appear; context.beginPath();
            if (!claimed.has(`${x},${z - 1}`)) { context.moveTo(left, top); context.lineTo(left + size, top); }
            if (!claimed.has(`${x},${z + 1}`)) { context.moveTo(left, top + size); context.lineTo(left + size, top + size); }
            if (!claimed.has(`${x - 1},${z}`)) { context.moveTo(left, top); context.lineTo(left, top + size); }
            if (!claimed.has(`${x + 1},${z}`)) { context.moveTo(left + size, top); context.lineTo(left + size, top + size); }
            context.stroke();
          }
          context.globalAlpha = 1;
        } else if (overlay.kind === "path") {
          walk ??= bounce(overlay.blocks);
          const progress = reduced ? 1 : easeInOut(Math.min(1, elapsed / 4200)), distance = overlay.blocks * progress;
          context.strokeStyle = ORANGE; context.lineJoin = "round";
          context.lineWidth = walk.length > 400 ? 1 : 2; context.globalAlpha = walk.length > 400 ? 0.16 : walk.length > 60 ? 0.6 : 0.9;
          context.beginPath(); context.moveTo(sx(walk[0].x), sz(walk[0].z));
          let head = walk[0];
          for (let i = 1; i < walk.length; i++) {
            const a = walk[i - 1], b = walk[i];
            const part = b.at <= distance ? 1 : (distance - a.at) / (b.at - a.at);
            head = { x: a.x + (b.x - a.x) * part, z: a.z + (b.z - a.z) * part, at: distance };
            context.lineTo(sx(head.x), sz(head.z));
            if (part < 1) break;
          }
          context.stroke(); context.globalAlpha = 1;
          context.fillStyle = "#fff"; context.fillRect(sx(head.x) - 4, sz(head.z) - 4, 8, 8);
          busy ||= progress < 1;
        } else if (overlay.kind === "trail") {
          const segments = loadCells(overlay.src, false) as unknown as [number, number, number][][] | null;
          if (segments) {
            const total = segments.reduce((sum, segment) => sum + segment.length, 0), progress = reduced ? 1 : easeInOut(Math.min(1, elapsed / 6500));
            let left = Math.max(1, total * progress), head: [number, number, number] | undefined;
            context.strokeStyle = ORANGE; context.lineJoin = context.lineCap = "round"; context.lineWidth = 2; context.globalAlpha = 0.8;
            context.beginPath();
            for (const segment of segments) {
              if (left <= 0) break;
              segment.slice(0, Math.ceil(left)).forEach((point, index) => { head = point; if (index) context.lineTo(sx(point[0]), sz(point[1])); else context.moveTo(sx(point[0]), sz(point[1])); });
              left -= segment.length;
            }
            context.stroke(); context.globalAlpha = 1;
            if (head && progress < 1) { context.fillStyle = "#fff"; context.fillRect(sx(head[0]) - 4, sz(head[1]) - 4, 8, 8); }
            busy ||= progress < 1;
          }
        } else if (overlay.kind === "heat") {
          const list = loadCells(overlay.src), size = Math.max(overlay.cell * scale, 1.5) + 0.4;
          if (list) {
            // The quiet areas show first, the busy ones light up last.
            const level = reduced ? 1 : easeOut(Math.min(1, elapsed / 3200));
            for (const [x, z, players] of list) {
              const heat = Math.min(1, Math.log(players) / Math.log(overlay.max));
              if (heat > level + 0.02) break;
              context.globalAlpha = 0.3 + heat * 0.7;
              context.fillStyle = heat > 0.82 ? "#fff3d6" : heat > 0.6 ? "#ffb14a" : ORANGE;
              context.fillRect(sx(x * overlay.cell), sz(z * overlay.cell), size, size);
            }
            context.globalAlpha = 1;
            busy ||= level < 1;
          }
        } else if (overlay.kind === "crosses") {
          const list = overlay.points ?? loadCells(overlay.src!, false) as unknown as [number, number][] | null;
          if (list) {
            const shown = reduced ? list.length : Math.ceil(list.length * Math.min(1, elapsed / 2600)), arm = list.length > 60 ? 3.5 : 6;
            context.lineCap = "round";
            for (const [width, color] of [[4.5, "#050505"], [2, ORANGE]] as const) {
              context.lineWidth = width; context.strokeStyle = color; context.beginPath();
              for (let i = 0; i < shown; i++) { const x = sx(list[i][0]), z = sz(list[i][1]); context.moveTo(x - arm, z - arm); context.lineTo(x + arm, z + arm); context.moveTo(x + arm, z - arm); context.lineTo(x - arm, z + arm); }
              context.stroke();
            }
            busy ||= shown < list.length;
          }
        } else if (overlay.kind === "pin") {
          const appear = reduced ? 1 : easeOut(Math.min(1, elapsed / 700)), x = sx(overlay.x + 0.5), z = sz(overlay.z + 0.5), block = Math.max(10, scale);
          const ring = block + (1 - appear) * 160 + 30;
          context.globalAlpha = appear; context.fillStyle = ORANGE; context.fillRect(x - block / 2, z - block / 2, block, block);
          for (const [width, color] of [[7, "#050505"], [3, "#fff"]] as const) { context.lineWidth = width; context.strokeStyle = color; context.strokeRect(x - ring / 2, z - ring / 2, ring, ring); }
          context.globalAlpha = 1;
          busy ||= appear < 1;
        } else {
          const appear = reduced ? 1 : easeOut(Math.min(1, elapsed / 1100)), size = overlay.size * appear;
          const left = sx(overlay.x - size / 2), top = sz(overlay.z - size / 2);
          context.fillStyle = "rgba(5,5,5,.82)"; context.fillRect(left, top, size * scale, size * scale);
          context.strokeStyle = ORANGE; context.lineWidth = 2;
          // Inner rings make the square read as a shaft going down.
          for (let ring = 0; ring < 5; ring++) {
            const inset = size * scale * (0.5 - 0.5 * 0.72 ** ring);
            context.globalAlpha = 1 - ring * 0.2;
            context.strokeRect(left + inset, top + inset, size * scale - inset * 2, size * scale - inset * 2);
          }
          context.globalAlpha = 1;
          busy ||= appear < 1;
        }
      } else if (overlay) busy = true;
      animating = busy;
    }
    let pendingFade = false;
    function loop(now: number) { frame = undefined; draw(now); if (animating && !disposed && !document.hidden) frame = requestAnimationFrame(loop); }
    function request() { if (frame === undefined && !disposed) frame = requestAnimationFrame(loop); }

    goRef.current = next => {
      if (next === current) return;
      previousDim = current.dim ?? 0.35;
      const changing = (next.world ?? "world") !== world;
      loadTiles(next);
      origin = view; current = next; walk = null; start = performance.now();
      // Worlds have their own coordinates, so changing one is a dip to black, not a flight.
      path = reduced ? { duration: 0, at: () => next } : changing ? { duration: 1400, at: t => t < 0.5 ? origin : { ...next, span: next.span * (1 + (1 - t) * 0.6) } } : flight(origin, next);
      worldChange = changing; pendingFade = changing && !reduced;
      overlayStart = reduced ? start - 60000 : start + path.duration * 0.92;
      request();
    };
    const observer = new ResizeObserver(() => { loadTiles(current); request(); });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", request);
    request();
    return () => {
      disposed = true; goRef.current = null; observer.disconnect();
      document.removeEventListener("visibilitychange", request);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [closeUps, reduced]);

  useEffect(() => { goRef.current?.(scene); }, [scene]);
  return <canvas ref={canvasRef} className="wr-map" aria-hidden="true" />;
}
