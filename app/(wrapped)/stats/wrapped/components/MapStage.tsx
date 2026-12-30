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
type Walk = ReturnType<typeof bounce>;
type Outline = { x: number; z: number; delay: number; edges: boolean[] }[];
type Picture = ImageBitmap | HTMLImageElement | HTMLCanvasElement;
type Tile = { world: WorldName; zoom: number; x: number; z: number; image: Picture | null; loaded: number; request: AbortController };
/** Decoded tiles take about 1 MB each, so only the last few stops stay in memory. */
const MAX_TILES = 80;
/** How far the camera keeps moving in after landing. */
const DRIFT = 0.036;
/** How long the drawings of the last chapter take to disappear, in ms. The next ones start later than that. */
const FADE = 350;
const tileSets = Object.fromEntries(Object.entries(tileIndex).map(([world, zooms]) => [world, Object.fromEntries(Object.entries(zooms).map(([zoom, names]) => [zoom, new Set(names)]))])) as Partial<Record<WorldName, Record<string, Set<string>>>>;
const focus = (width: number, height: number) => width > 900 ? [width * 0.69, height * 0.5] : [width * 0.5, height * 0.27];

/** Fetches and decodes a picture away from the main thread, so drawing it never stalls a frame. */
async function picture(src: string, signal: AbortSignal): Promise<ImageBitmap | HTMLImageElement> {
  const response = await fetch(src, { signal });
  if (!response.ok) throw new Error(String(response.status));
  const blob = await response.blob();
  try { return await createImageBitmap(blob); }
  catch {
    const image = new Image(), url = URL.createObjectURL(blob);
    image.src = url;
    try { await image.decode(); } finally { URL.revokeObjectURL(url); }
    return image;
  }
}
const release = (image: Picture | null) => { if (image && "close" in image) image.close(); };

/**
 * The picture in halving sizes. Canvas filtering good enough for strong shrinking rebuilds
 * these on every draw, which costs more than the rest of a frame.
 */
async function halvings(image: Picture): Promise<Picture[]> {
  const levels = [image];
  try {
    for (let size = image.width / 2; size >= 320; size /= 2) levels.push(await createImageBitmap(levels[levels.length - 1], { resizeWidth: size, resizeHeight: size, resizeQuality: "high" }));
  } catch { /* The full size works too, it only flickers a little. */ }
  return levels;
}
/** The smallest level that still has a pixel for every one on screen. */
const levelFor = (levels: Picture[], pixels: number) => levels.findLast(level => level.width >= pixels) ?? levels[0];

/** Softens the edges of a close-up so it melts into the coarse overview. */
function feather(image: ImageBitmap | HTMLImageElement) {
  const canvas = document.createElement("canvas"), size = canvas.width = canvas.height = image.width;
  const context = canvas.getContext("2d");
  if (!context) return image;
  context.drawImage(image, 0, 0); release(image);
  context.globalCompositeOperation = "destination-in";
  for (const [x, y] of [[size, 0], [0, size]]) {
    const gradient = context.createLinearGradient(0, 0, x, y);
    gradient.addColorStop(0, "#0000"); gradient.addColorStop(0.14, "#000"); gradient.addColorStop(0.86, "#000"); gradient.addColorStop(1, "#0000");
    context.fillStyle = gradient; context.fillRect(0, 0, size, size);
  }
  return canvas;
}

export default function MapStage({ scene, next, closeUps, reduced, onTick }: { scene: Scene; /** Loaded ahead once the camera rests. */ next?: Scene; closeUps: CloseUp[]; reduced: boolean; onTick?: LapseTick }) {
  const stageRef = useRef<HTMLDivElement>(null), mapRef = useRef<HTMLCanvasElement>(null), overlayRef = useRef<HTMLCanvasElement>(null);
  const goRef = useRef<((scene: Scene) => void) | null>(null);
  const tickRef = useRef(onTick);
  const firstScene = useRef(scene), nextScene = useRef(next);
  useEffect(() => { tickRef.current = onTick; }, [onTick]);
  useEffect(() => { nextScene.current = next; }, [next]);

  useEffect(() => {
    const stage = stageRef.current, canvas = mapRef.current, overlayCanvas = overlayRef.current, mapContext = canvas?.getContext("2d"), overlayContext = overlayCanvas?.getContext("2d");
    if (!stage || !canvas || !overlayCanvas || !mapContext || !overlayContext) return;
    let frame: number | undefined, disposed = false;
    // The map only changes while the camera moves or a picture arrives, the overlay only while it is animated.
    let landed = false, mapDirty = true, fading = false, overlayBusy = true;
    const closing = new AbortController();
    const images = new Map<string, Picture[] | null>(), cells = new Map<string, Cells | null>();
    const load = (src: string, soft = false) => {
      if (images.has(src)) return images.get(src) ?? null;
      images.set(src, null);
      picture(src, closing.signal).then(image => halvings(soft ? feather(image) : image)).then(levels => {
        if (disposed) return levels.forEach(release);
        images.set(src, levels); mapDirty = true; request();
      }).catch(() => { /* The coarser map stays visible. */ });
      return null;
    };
    const sourceOf = (overlay?: Overlay) => overlay && "src" in overlay ? overlay.src : undefined;
    const loadCells = (src: string, sorted: boolean) => {
      if (cells.has(src)) return cells.get(src) ?? null;
      cells.set(src, null);
      fetch(src, { signal: closing.signal }).then(response => response.ok ? response.json() : []).catch(() => []).then((value: Cells) => {
        if (disposed) return;
        cells.set(src, sorted ? value.sort((a, b) => a[2] - b[2]) : value);
        if (sourceOf(current.overlay) !== src) return;
        if (!reduced) overlayStart = Math.max(overlayStart, performance.now());
        overlayBusy = true; request();
      });
      return null;
    };
    const loadOverlay = (overlay?: Overlay) => { const src = sourceOf(overlay); if (src) loadCells(src, overlay!.kind === "lapse" || overlay!.kind === "heat"); };

    let tiles = new Map<string, Tile>();
    /** Loads the tiles for where the camera will land; those of the last stops stay as long as there is room. */
    function loadTiles(target: Scene, ahead = false) {
      const width = canvas!.clientWidth, height = canvas!.clientHeight, scale = Math.min(width, height) / target.span, density = scale * Math.min(window.devicePixelRatio, 1.5);
      const zoom = density > 0.34 ? 1 : density > 0.13 ? 2 : 0, world = target.world ?? "world", sets = tileSets[world]?.[zoom], [cx, cy] = focus(width, height), span = 512 * 2 ** zoom;
      const wanted = new Map<string, Tile>();
      if (zoom && sets) for (let x = Math.floor((target.x - cx / scale) / span); x * span < target.x + (width - cx) / scale; x++) for (let z = Math.floor((target.z - cy / scale) / span); z * span < target.z + (height - cy) / scale; z++) {
        if (!sets.has(`${x}_${z}`)) continue;
        const key = `${world}/${zoom}/${x}_${z}`, known = tiles.get(key);
        if (known) { wanted.set(key, known); continue; }
        const tile: Tile = { world, zoom, x, z, image: null, loaded: 0, request: new AbortController() };
        picture(`/wrapped/tiles/${key}.avif`, tile.request.signal).then(image => {
          if (tile.request.signal.aborted) return release(image);
          tile.image = image; tile.loaded = performance.now(); mapDirty = true; request();
        }).catch(() => { /* The coarser map stays visible. */ });
        wanted.set(key, tile);
      }
      // Tiles loaded ahead must never push out the ones on screen.
      const [first, second] = ahead ? [tiles, wanted] : [wanted, tiles], kept = new Map(first);
      for (const [key, tile] of second) {
        if (kept.has(key)) continue;
        if (ahead || tile.image && kept.size < MAX_TILES) kept.set(key, tile);
        else { tile.request.abort(); release(tile.image); }
      }
      tiles = kept;
    }
    /** Fetches what the next chapter needs while nothing else is going on. */
    function loadAhead() {
      const target = nextScene.current;
      if (!target || (navigator as { connection?: { saveData?: boolean } }).connection?.saveData) return;
      load(`/wrapped/${target.world ?? "world"}.avif`);
      loadTiles(target, true);
      loadOverlay(target.overlay);
      for (const { world, image } of closeUps) if (world === (target.world ?? "world") && target.span < image.size * 3 && Math.hypot(image.x + image.size / 2 - target.x, image.z + image.size / 2 - target.z) < image.size) load(image.src, true);
    }
    let current = firstScene.current;
    // The opening shot falls towards its target from high above.
    let origin: View = reduced ? current : { x: current.x * 0.4, z: current.z * 0.4, span: Math.max(current.span * 1.9, 15000) };
    let path = flight(origin, current), start = performance.now(), overlayStart = start + path.duration;
    let previousDim = 0.9, view = origin, drift: Animation | undefined, world: WorldName = current.world ?? "world", worldChange = false;
    let walk: Walk | null = null, outline: Outline | null = null;
    let leaving: { overlay: Overlay; world: WorldName; overlayStart: number; walk: Walk | null; outline: Outline | null; since: number } | null = null;
    if (reduced) { path = { duration: 0, at: () => current }; overlayStart = start - 60000; }
    load(`/wrapped/${world}.avif`);
    loadTiles(current);
    loadOverlay(current.overlay);

    /** Paints what changed and tells whether another frame is needed. */
    function draw(now: number) {
      const ratio = Math.min(window.devicePixelRatio, 1.5), width = canvas!.clientWidth, height = canvas!.clientHeight, [cx, cy] = focus(width, height);
      let moved = !landed;
      if (canvas!.width !== Math.round(width * ratio) || canvas!.height !== Math.round(height * ratio)) {
        for (const layer of [canvas!, overlayCanvas!]) { layer.width = Math.round(width * ratio); layer.height = Math.round(height * ratio); }
        stage!.style.transformOrigin = `${cx}px ${cy}px`;
        moved = true;
      }
      const raw = path.duration ? Math.min(1, (now - start) / path.duration) : 1, t = easeInOut(raw);
      view = path.at(t);
      if (worldChange && raw >= 0.5) { world = current.world ?? "world"; worldChange = false; }
      if (!landed) {
        drift?.cancel(); drift = undefined;
        if (raw === 1) {
          landed = true;
          // After landing the camera keeps breathing in very slowly. The compositor does that without repainting the map.
          if (!reduced) drift = stage!.animate([{ transform: "none" }, { transform: `scale(${1 + DRIFT})` }], { duration: 14000, easing: "cubic-bezier(.215,.61,.355,1)", fill: "forwards" });
          loadAhead();
        }
      }
      const scale = Math.min(width, height) / view.span;
      const sx = (x: number) => (x - view.x) * scale + cx, sz = (z: number) => (z - view.z) * scale + cy;
      if (moved || mapDirty || fading) { mapDirty = false; drawMap(); }
      if (leaving && now - leaving.since >= FADE) leaving = null;
      if (moved || overlayBusy) {
        overlayCanvas!.style.opacity = leaving ? String(1 - Math.max(0, now - leaving.since) / FADE) : "";
        if (leaving) {
          // The old drawings stay on the moving map while they fade.
          const next = { overlayStart, walk, outline };
          ({ overlayStart, walk, outline } = leaving);
          drawOverlay(leaving.overlay, leaving.world);
          ({ overlayStart, walk, outline } = next);
          overlayBusy = true;
        } else overlayBusy = drawOverlay(current.overlay, current.world ?? "world");
      }
      return !landed || fading || overlayBusy;

      function drawMap() {
        const context = mapContext!, crossing = pendingFade ? Math.abs(raw * 2 - 1) : 1;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        context.globalAlpha = crossing;
        const overview = load(`/wrapped/${world}.avif`);
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = "low";
        if (overview) context.drawImage(levelFor(overview, WORLD_SIZE * scale * ratio), sx(-WORLD_SIZE / 2), sz(-WORLD_SIZE / 2), WORLD_SIZE * scale, WORLD_SIZE * scale);
        fading = false;
        for (const level of [2, 1]) for (const tile of tiles.values()) {
          if (tile.zoom !== level || tile.world !== world || !tile.image) continue;
          const span = 512 * 2 ** level, left = sx(tile.x * span), top = sz(tile.z * span), edge = span * scale;
          if (left > width || top > height || left + edge < 0 || top + edge < 0) continue;
          // Tiles this small show nothing the overview does not.
          const detail = Math.min(1, (edge * ratio - 120) / 80);
          if (detail <= 0) continue;
          const appear = reduced ? 1 : Math.min(1, Math.max(0, now - tile.loaded) / 350);
          if (appear < 1) fading = true;
          context.globalAlpha = crossing * appear * detail;
          context.imageSmoothingEnabled = scale * 2 ** level < 1.6;
          // Half a pixel of overlap hides the seams between tiles.
          context.drawImage(tile.image, left, top, edge + 0.5, edge + 0.5);
        }
        for (const land of closeUps) {
          const { image } = land, detail = land.world === world && image.size * scale > 60 && sx(image.x) < width && sz(image.z) < height && sx(image.x + image.size) > 0 && sz(image.z + image.size) > 0 ? load(image.src, true) : null;
          if (!detail) continue;
          context.globalAlpha = crossing * Math.min(1, (image.size * scale - 60) / 160);
          context.imageSmoothingEnabled = detail[0].width / image.size * 1.4 > scale;
          context.drawImage(levelFor(detail, image.size * scale * ratio), sx(image.x), sz(image.z), image.size * scale, image.size * scale);
        }
        context.globalAlpha = 1;
        const dim = previousDim + ((current.dim ?? 0.35) - previousDim) * t;
        context.fillStyle = `rgba(5,5,5,${dim})`; context.fillRect(0, 0, width, height);
      }

      function drawOverlay(overlay: Overlay | undefined, overlayWorld: WorldName) {
        const context = overlayContext!, elapsed = now - overlayStart;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.clearRect(0, 0, width, height);
        let busy = false;
        if (overlay && elapsed > 0 && world === overlayWorld) {
          if (overlay.kind === "lapse") {
            const list = loadCells(overlay.src, true);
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
              if (!leaving) tickRef.current?.(hours, shown);
              busy ||= progress < 1;
            }
          } else if (overlay.kind === "land") {
            const { claims, center } = overlay.land, size = 16 * scale;
            if (!outline) {
              const claimed = new Set(claims.map(([x, z]) => `${x},${z}`));
              outline = claims.map(([x, z]) => ({ x, z, delay: Math.hypot(x * 16 - center[0], z * 16 - center[1]) * 1.6, edges: [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([dx, dz]) => !claimed.has(`${x + dx},${z + dz}`)) }));
            }
            context.strokeStyle = ORANGE; context.lineWidth = 2;
            for (const { x, z, delay, edges } of outline) {
              const appear = reduced ? 1 : easeOut(Math.min(1, Math.max(0, (elapsed - delay) / 420)));
              if (appear < 1 && delay < 3000) busy = true;
              if (!appear) continue;
              const left = sx(x * 16), top = sz(z * 16);
              context.globalAlpha = 0.24 * appear; context.fillStyle = ORANGE;
              context.fillRect(left, top, size + 0.5, size + 0.5);
              context.globalAlpha = appear; context.beginPath();
              if (edges[0]) { context.moveTo(left, top); context.lineTo(left + size, top); }
              if (edges[1]) { context.moveTo(left, top + size); context.lineTo(left + size, top + size); }
              if (edges[2]) { context.moveTo(left, top); context.lineTo(left, top + size); }
              if (edges[3]) { context.moveTo(left + size, top); context.lineTo(left + size, top + size); }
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
            const list = loadCells(overlay.src, true), size = Math.max(overlay.cell * scale, 1.5) + 0.4;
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
            context.strokeRect(left, top, size * scale, size * scale);
            busy ||= appear < 1;
          }
        } else if (overlay) busy = true;
        return busy;
      }
    }
    let pendingFade = false;
    function loop(now: number) { frame = undefined; if (draw(now) && !disposed && !document.hidden) frame = requestAnimationFrame(loop); }
    function request() { if (frame === undefined && !disposed) frame = requestAnimationFrame(loop); }

    goRef.current = next => {
      if (next === current) return;
      // Continue from where the drift got to.
      const drifted = drift?.effect?.getComputedTiming().progress ?? 0;
      previousDim = current.dim ?? 0.35;
      const changing = (next.world ?? "world") !== world;
      // While skipping, whatever is still fading keeps fading.
      const now = performance.now();
      if (reduced) leaving = null;
      else if (!leaving && current.overlay && now > overlayStart) leaving = { overlay: current.overlay, world: current.world ?? "world", overlayStart, walk, outline, since: now };
      landed = false; overlayBusy = true;
      loadTiles(next); loadOverlay(next.overlay);
      origin = { ...view, span: view.span / (1 + DRIFT * drifted) }; current = next; walk = outline = null; start = performance.now();
      // Worlds have their own coordinates, so changing one is a dip to black, not a flight.
      path = reduced ? { duration: 0, at: () => next } : changing ? { duration: 1400, at: t => t < 0.5 ? origin : { ...next, span: next.span * (1 + (1 - t) * 0.6) } } : flight(origin, next);
      worldChange = changing; pendingFade = changing && !reduced;
      overlayStart = reduced ? start - 60000 : start + path.duration * 0.92;
      request();
    };
    const observer = new ResizeObserver(() => { loadTiles(current); mapDirty = true; request(); });
    observer.observe(canvas);
    document.addEventListener("visibilitychange", request);
    request();
    return () => {
      disposed = true; goRef.current = null; observer.disconnect(); closing.abort(); drift?.cancel();
      for (const tile of tiles.values()) { tile.request.abort(); release(tile.image); }
      for (const image of images.values()) image?.forEach(release);
      document.removeEventListener("visibilitychange", request);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [closeUps, reduced]);

  useEffect(() => { goRef.current?.(scene); }, [scene]);
  return <div ref={stageRef} className="wr-map" aria-hidden="true"><canvas ref={mapRef} /><canvas ref={overlayRef} /></div>;
}
