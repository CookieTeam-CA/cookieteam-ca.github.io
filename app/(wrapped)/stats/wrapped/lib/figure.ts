import "server-only";
import sharp from "sharp";

/** A small software renderer for posed Minecraft players, so the share picture needs no GPU. */
type Vec = [number, number, number];
type Matrix = [Vec, Vec, Vec];
type Texture = { pixels: Buffer; width: number; scale: number };
export type Pose = { yaw: number; lean?: number; head: [x: number, y: number]; rightArm: Vec; leftArm: Vec; rightLeg: Vec; leftLeg: Vec; cape: number };

const deg = Math.PI / 180;
const multiply = (a: Matrix, b: Matrix): Matrix => a.map(row => [0, 1, 2].map(i => row[0] * b[0][i] + row[1] * b[1][i] + row[2] * b[2][i])) as Matrix;
const apply = (m: Matrix, v: Vec): Vec => m.map(row => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]) as Vec;
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
/** Rotation in degrees around x, then z, then y. */
function turn(x: number, y: number, z = 0): Matrix {
  const [cx, sx, cy, sy, cz, sz] = [x, y, z].flatMap(angle => [Math.cos(angle * deg), Math.sin(angle * deg)]);
  return multiply([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], multiply([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], [[1, 0, 0], [0, cx, -sx], [0, sx, cx]]));
}

/** Angles in degrees. Limbs swing forward with negative x, like in the game. */
export const poses = {
  /** Walking away and looking back, so the cape is the star. */
  cape: { yaw: 143, head: [-4, -62], rightArm: [-68, 0, 0], leftArm: [30, 0, 6], rightLeg: [26, 0, 0], leftLeg: [-28, 0, 0], cape: 34 },
  swing: { yaw: -30, lean: 8, head: [2, 16], rightArm: [-138, 0, -8], leftArm: [28, 0, 14], rightLeg: [24, 0, 0], leftLeg: [-30, 0, 0], cape: 26 },
  run: { yaw: 42, lean: 10, head: [-6, -26], rightArm: [-58, 0, 0], leftArm: [52, 0, 6], rightLeg: [44, 0, 0], leftLeg: [-46, 0, 0], cape: 40 },
  wave: { yaw: 24, head: [-4, -16], rightArm: [-42, 0, -4], leftArm: [-8, 0, 152], rightLeg: [8, 0, 0], leftLeg: [-10, 0, 0], cape: 12 },
} satisfies Record<string, Pose>;

async function decode(bytes: Buffer, baseWidth: number): Promise<Texture & { height: number }> {
  const { data, info } = await sharp(bytes, { limitInputPixels: 4096 * 4096 }).toColourspace("srgb").ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { pixels: data, width: info.width, height: info.height, scale: info.width / baseWidth };
}

export async function renderFigure({ skin, cape, item, pose, height }: { skin: Buffer; cape?: Buffer; item?: Buffer; pose: Pose; height: number }): Promise<{ png: Buffer; width: number; height: number }> {
  const unit = height / 36 * 2, size = Math.ceil(56 * unit), camera = turn(9, 0);
  const color = Buffer.alloc(size * size * 4), depth = new Float32Array(size * size).fill(-Infinity);
  const light: Vec = [-0.42, 0.72, 0.55];

  /** Draws one parallelogram; `sample` maps 0..1 coordinates to a color. */
  function quad(p: Vec, a: Vec, b: Vec, sample: (u: number, v: number) => ArrayLike<number> | null, twoSided = false) {
    const [vp, va, vb] = [p, a, b].map(v => apply(camera, v));
    const normal: Vec = [-(va[1] * vb[2] - va[2] * vb[1]), -(va[2] * vb[0] - va[0] * vb[2]), -(va[0] * vb[1] - va[1] * vb[0])];
    if (normal[2] <= 0 && !twoSided) return;
    const length = Math.hypot(...normal) || 1, shade = 0.62 + 0.42 * Math.max(0, (normal[0] * light[0] + normal[1] * light[1] + normal[2] * light[2]) / length);
    const x0 = size / 2 + vp[0] * unit, y0 = size / 2 - (vp[1] - 17) * unit;
    const ax = va[0] * unit, ay = -va[1] * unit, bx = vb[0] * unit, by = -vb[1] * unit, determinant = ax * by - ay * bx;
    if (Math.abs(determinant) < 1e-6) return;
    const xs = [x0, x0 + ax, x0 + bx, x0 + ax + bx], ys = [y0, y0 + ay, y0 + by, y0 + ay + by];
    for (let y = Math.max(0, Math.floor(Math.min(...ys))); y < Math.min(size, Math.ceil(Math.max(...ys))); y++) for (let x = Math.max(0, Math.floor(Math.min(...xs))); x < Math.min(size, Math.ceil(Math.max(...xs))); x++) {
      const dx = x + 0.5 - x0, dy = y + 0.5 - y0, u = (dx * by - dy * bx) / determinant, v = (dy * ax - dx * ay) / determinant;
      if (u < 0 || v < 0 || u >= 1 || v >= 1) continue;
      const z = vp[2] + u * va[2] + v * vb[2], index = y * size + x;
      if (z <= depth[index]) continue;
      const pixel = sample(u, v);
      if (!pixel || pixel[3] < 100) continue;
      depth[index] = z;
      for (let channel = 0; channel < 3; channel++) color[index * 4 + channel] = Math.min(255, pixel[channel] * shade);
      color[index * 4 + 3] = 255;
    }
  }
  function box(texture: Texture, place: (v: Vec) => Vec, rotate: (v: Vec) => Vec, center: Vec, [w, h, d]: Vec, [u, v]: [number, number], inflate = 0, overlay = false, mirror = false) {
    const [x, y, z] = [w / 2 + inflate, h / 2 + inflate, d / 2 + inflate];
    const faces: [Vec, Vec, Vec, number, number, number, number][] = [
      [[-x, y, z], [2 * x, 0, 0], [0, -2 * y, 0], u + d, v + d, w, h], [[x, y, -z], [-2 * x, 0, 0], [0, -2 * y, 0], u + 2 * d + w, v + d, w, h],
      [[x, y, z], [0, 0, -2 * z], [0, -2 * y, 0], mirror ? u : u + d + w, v + d, d, h], [[-x, y, -z], [0, 0, 2 * z], [0, -2 * y, 0], mirror ? u + d + w : u, v + d, d, h],
      [[-x, y, -z], [2 * x, 0, 0], [0, 0, 2 * z], u + d, v, w, d], [[-x, -y, z], [2 * x, 0, 0], [0, 0, -2 * z], u + d + w, v, w, d],
    ];
    for (const [p, a, b, tx, ty, tw, th] of faces) quad(place(add(center, p)), rotate(a), rotate(b), (s, t) => {
      const px = Math.floor((tx + (mirror ? 1 - s - 1e-6 : s) * tw) * texture.scale), py = Math.floor((ty + t * th) * texture.scale), index = (py * texture.width + px) * 4, pixel = texture.pixels.subarray(index, index + 4);
      // The base layer is always opaque in the game, whatever the file says.
      return overlay ? pixel : [pixel[0], pixel[1], pixel[2], 255];
    }, overlay);
  }

  const body = multiply(turn(0, pose.yaw), turn(pose.lean ?? 0, 0));
  const texture = await decode(skin, 64), legacy = texture.height < texture.width;
  // Slim skins leave the last arm column empty.
  const slim = !legacy && texture.pixels[(Math.floor(52 * texture.scale) * texture.width + Math.floor(47.5 * texture.scale)) * 4 + 3] === 0
    && texture.pixels[(Math.floor(24 * texture.scale) * texture.width + Math.floor(55 * texture.scale)) * 4 + 3] === 0;
  // Some old editors fill the unused hat layer with one opaque color.
  const opaque = texture.pixels.every((value, index) => index % 4 !== 3 || value === 255);
  const arm = slim ? 3 : 4;
  const joint = (pivot: Vec, rotation: Matrix) => { const all = multiply(body, rotation); return { place: (v: Vec) => add(apply(body, pivot), apply(all, v)), rotate: (v: Vec) => apply(all, v) }; };
  const parts: [ReturnType<typeof joint>, Vec, Vec, [number, number], [number, number], number, boolean?][] = [
    [joint([0, 24, 0], turn(pose.head[0], pose.head[1])), [0, 4, 0], [8, 8, 8], [0, 0], [32, 0], 0.5],
    [joint([0, 18, 0], turn(0, 0)), [0, 0, 0], [8, 12, 4], [16, 16], [16, 32], 0.25],
    [joint([-5, 22, 0], turn(...pose.rightArm)), [slim ? -0.5 : -1, -4, 0], [arm, 12, 4], [40, 16], [40, 32], 0.25],
    [joint([5, 22, 0], turn(...pose.leftArm)), [slim ? 0.5 : 1, -4, 0], [arm, 12, 4], legacy ? [40, 16] : [32, 48], [48, 48], 0.25, legacy],
    [joint([-2, 12, 0], turn(...pose.rightLeg)), [0, -6, 0], [4, 12, 4], [0, 16], [0, 32], 0.25],
    [joint([2, 12, 0], turn(...pose.leftLeg)), [0, -6, 0], [4, 12, 4], legacy ? [0, 16] : [16, 48], [0, 48], 0.25, legacy],
  ];
  for (const [at, center, dimensions, uv, overlay, inflate, mirror] of parts) {
    box(texture, at.place, at.rotate, center, dimensions, uv, 0, false, mirror);
    if (!opaque && (!legacy || overlay[1] === 0)) box(texture, at.place, at.rotate, center, dimensions, overlay, inflate, true);
  }
  if (cape) {
    const capeTexture = await decode(cape, 64);
    // Some capes are cropped to 22×17 or 46×22 instead of the full 64×32 sheet.
    if (capeTexture.width * 17 === capeTexture.height * 22) capeTexture.scale = capeTexture.width / 22;
    else if (capeTexture.width * 11 === capeTexture.height * 23) capeTexture.scale = capeTexture.width / 46;
    const at = joint([0, 24, -2.1], multiply(turn(pose.cape, 0), turn(0, 180)));
    box(capeTexture, at.place, at.rotate, [0, -8, 0.5], [10, 16, 1], [0, 0], 0, true);
  }
  if (item) {
    // Every opaque pixel of the 16×16 icon becomes a small cube, like a held item in the game.
    const { data } = await sharp(item).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const hand = joint([-5, 22, 0], turn(...pose.rightArm)), step = 0.86, half = step / 2, thick = 0.5;
    const right: Vec = [0, -Math.SQRT1_2, Math.SQRT1_2], up: Vec = [0, Math.SQRT1_2, Math.SQRT1_2];
    for (let py = 0; py < 16; py++) for (let px = 0; px < 16; px++) {
      const pixel = data.subarray((py * 16 + px) * 4, (py * 16 + px) * 4 + 4);
      if (pixel[3] < 100) continue;
      const s = (px - 3) * step, t = (12 - py) * step;
      const center = add([slim ? -0.5 : -1, -9.2, 0.6], [0, right[1] * s + up[1] * t, right[2] * s + up[2] * t]);
      const at = (x: number, r: number, u: number): Vec => add(center, [x, right[1] * r + up[1] * u, right[2] * r + up[2] * u]);
      const minus = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
      const corners: [Vec, Vec, Vec][] = [
        [at(thick, -half, half), at(thick, half, half), at(thick, -half, -half)], [at(-thick, -half, half), at(-thick, half, half), at(-thick, -half, -half)],
        [at(-thick, -half, half), at(thick, -half, half), at(-thick, half, half)], [at(-thick, -half, -half), at(thick, -half, -half), at(-thick, half, -half)],
        [at(-thick, half, half), at(thick, half, half), at(-thick, half, -half)], [at(-thick, -half, half), at(thick, -half, half), at(-thick, -half, -half)],
      ];
      for (const [p, a, b] of corners) quad(hand.place(p), hand.rotate(minus(a, p)), hand.rotate(minus(b, p)), () => pixel, true);
    }
  }
  // Drawn at twice the size, then halved for smooth edges.
  const half = await sharp(color, { raw: { width: size, height: size, channels: 4 } }).resize(Math.round(size / 2)).png().toBuffer();
  const { data, info } = await sharp(half).trim().png().toBuffer({ resolveWithObject: true });
  return { png: data, width: info.width, height: info.height };
}
