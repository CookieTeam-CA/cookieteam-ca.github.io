import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import sharp from "sharp";
import { download, playerTextures } from "@/app/cookiecapes/lib/preview-source";
import atlas from "@/app/stats/lib/sprites.json";
import type { Axis, Land } from "@/app/stats/lib/wrapped-types";
import { poses, renderFigure } from "./figure";
import { isBedrock, skinUrl } from "./skins";

type Card = { title: string; subtitle: string; path: string; land: Land | null; figure?: { uuid: string; type: Axis | null; item?: string }; figures: [string, string][]; note?: string };
const sizes: Record<string, { width: number; height: number }> = { "story.png": { width: 1080, height: 1920 }, "quer.png": { width: 1200, height: 630 } };
// Without the ignore, tracing packs all of public/ (with the gallery over 250 MB) into the function. New files belong in next.config.ts.
const file = (path: string) => readFile(join(/* turbopackIgnore: true */ process.cwd(), "public", path));
const uri = (bytes: Buffer, type: string) => `data:${type};base64,${bytes.toString("base64")}`;

/** The player in a pose that fits how they play, with their CookieCapes cape and favourite tool. */
async function figureOf({ uuid, type, item }: NonNullable<Card["figure"]>, height: number) {
  try {
    const signal = AbortSignal.timeout(8000);
    const { skin, cape } = isBedrock(uuid) ? { skin: await file(`wrapped/skins/${uuid}.png`), cape: undefined } : await playerTextures(uuid, signal).catch(async () => ({ skin: await download(skinUrl(uuid), signal, true), cape: undefined }));
    const position = item ? (atlas.sprites as Record<string, number[]>)[item] : undefined;
    const sprite = position && await sharp(await file("minecraft/sprites.webp")).extract({ left: position[0] * 16, top: position[1] * 16, width: 16, height: 16 }).png().toBuffer();
    const pose = cape ? poses.cape : type === "mining" || type === "fighting" ? poses.swing : type === "exploring" || type === "trading" ? poses.run : poses.wave;
    const figure = await renderFigure({ skin, cape, item: sprite, pose, height });
    return { ...figure, src: uri(figure.png, "image/png") };
  } catch { return null; }
}

/** The land from above with its claims drawn in, or the whole world. */
async function backdrop(land: Land | null, width: number, height: number) {
  const box = Math.max(width, height);
  if (!land) {
    const claims = JSON.parse((await file("wrapped/claims.json")).toString()) as [number, number, number][];
    // The world border is at 10000 blocks; everything behind it is empty.
    const inner = { left: 60, top: 60, width: 2440, height: 2440 }, scale = box / (inner.width * 8);
    const dots = claims.map(([x, z]) => `<rect x="${((x * 16 + 10240) - inner.left * 8) * scale - 1}" y="${((z * 16 + 10240) - inner.top * 8) * scale - 1}" width="4" height="4"/>`).join("");
    const map = await sharp(await file("wrapped/world.webp")).extract(inner).resize(box, box).modulate({ brightness: 0.62 }).flatten({ background: "#050505" }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}" fill="#ff7b00">${dots}</svg>`) }]).png().toBuffer();
    return uri(await sharp(map).resize(width, height).jpeg({ quality: 86 }).toBuffer(), "image/jpeg");
  }
  const { image } = land, scale = box / image.size, claimed = new Set(land.claims.map(([x, z]) => `${x},${z}`));
  const px = (x: number, z: number) => [(x * 16 - image.x) * scale, (z * 16 - image.z) * scale], size = 16 * scale;
  const shapes = land.claims.map(([x, z]) => {
    const [left, top] = px(x, z);
    const edges = [[!claimed.has(`${x},${z - 1}`), 0, 0, 1, 0], [!claimed.has(`${x},${z + 1}`), 0, 1, 1, 1], [!claimed.has(`${x - 1},${z}`), 0, 0, 0, 1], [!claimed.has(`${x + 1},${z}`), 1, 0, 1, 1]] as const;
    return `<rect x="${left}" y="${top}" width="${size}" height="${size}" fill="#ff7b00" fill-opacity=".2"/>${edges.filter(edge => edge[0]).map(([, a, b, c, d]) => `<path d="M${left + a * size} ${top + b * size}L${left + c * size} ${top + d * size}" stroke="#ff7b00" stroke-width="5" stroke-linecap="square"/>`).join("")}`;
  }).join("");
  const map = await sharp(await file(image.src)).resize(box, box).flatten({ background: "#050505" }).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${box}" height="${box}">${shapes}</svg>`) }]).png().toBuffer();
  return uri(await sharp(map).resize(width, height).jpeg({ quality: 86 }).toBuffer(), "image/jpeg");
}

export async function wrappedImage(format: string, card: Card): Promise<Response> {
  const size = sizes[format];
  if (!size) return new Response("Not found", { status: 404 });
  const tall = format === "story.png", mapHeight = tall ? 1000 : size.height, mapWidth = tall ? size.width : 720;
  const [nexa, geist, logo, map, skin] = await Promise.all([
    file("fonts/Nexa-Heavy.woff"), readFile(join(process.cwd(), "node_modules/next/dist/compiled/@vercel/og/Geist-Regular.ttf")), file("minilogo.png"),
    backdrop(card.land, mapWidth, mapHeight), card.figure ? figureOf(card.figure, tall ? 600 : 470) : null,
  ]);
  const titleSize = Math.min(tall ? 128 : 76, (tall ? 1500 : 860) / Math.max(card.title.length, 8));
  const figures = tall ? card.figures : card.figures.slice(0, 4);
  return new ImageResponse(<div style={{ width: "100%", height: "100%", display: "flex", background: "#050505", color: "#f5f5f5", fontFamily: "Geist", position: "relative" }}>
    {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
    <img src={map} width={mapWidth} height={mapHeight} style={{ position: "absolute", top: 0, right: 0 }} />
    <div style={{ position: "absolute", top: 0, right: 0, width: mapWidth, height: mapHeight, display: "flex", backgroundImage: tall ? "linear-gradient(to bottom, rgba(5,5,5,.55), rgba(5,5,5,0) 22%, rgba(5,5,5,0) 48%, #050505 98%)" : "linear-gradient(to right, #050505, rgba(5,5,5,.2) 60%)" }} />
    {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
    {skin && <img src={skin.src} width={skin.width} height={skin.height} style={{ position: "absolute", ...(tall ? { right: Math.max(24, 260 - skin.width / 2), top: 1090 - skin.height } : { right: Math.max(24, 230 - skin.width / 2), bottom: 40 }) }} />}
    <div style={{ position: "relative", display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: tall ? "72px 80px" : "48px 56px" }}>
      <div style={{ display: "flex", alignItems: "center", fontFamily: "Nexa", fontSize: tall ? 44 : 30 }}>
        {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text */}
        <img src={uri(logo, "image/png")} height={tall ? 56 : 40} style={{ marginRight: 16 }} />Cookie<span style={{ color: "#ff7b00" }}>Wrapped</span>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: "auto" }}>
        {tall && card.note && <div style={{ fontSize: 30, color: "#d4d4d8", marginBottom: 20 }}>{card.note}</div>}
        <div style={{ fontFamily: "Nexa", fontSize: titleSize, lineHeight: 1.05, letterSpacing: "-0.03em" }}>{card.title}</div>
        <div style={{ fontSize: tall ? 42 : 28, color: "#ff7b00", marginTop: tall ? 16 : 8 }}>{card.subtitle}</div>
        <div style={{ display: "flex", flexWrap: "wrap", marginTop: tall ? 64 : 36, width: tall ? 920 : 600 }}>
          {figures.map(([value, label]) => <div key={label} style={{ display: "flex", flexDirection: "column", width: tall ? 460 : 300, marginBottom: tall ? 44 : 20 }}>
            <span style={{ fontFamily: "Nexa", fontSize: (tall ? 64 : 38) * Math.min(1, 12 / value.length), lineHeight: 1.15, height: tall ? 74 : 44, display: "flex", alignItems: "flex-end" }}>{value}</span>
            <span style={{ fontSize: tall ? 30 : 20, color: "#a1a1aa", marginTop: 4 }}>{label}</span>
          </div>)}
        </div>
        <div style={{ fontSize: tall ? 30 : 20, color: "#a1a1aa", marginTop: tall ? 28 : 8 }}>{`cookieattack.de/${card.path}`}</div>
      </div>
    </div>
  </div>, { ...size, fonts: [{ name: "Nexa", data: nexa, weight: 400 }, { name: "Geist", data: geist, weight: 400 }], headers: { "Cache-Control": "public, max-age=3600" } });
}
