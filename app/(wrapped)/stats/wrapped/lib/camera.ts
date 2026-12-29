export type View = { x: number; z: number; /** Blocks across the shorter side of the screen. */ span: number };

/**
 * Smooth zoom and pan between two map views (van Wijk & Nuij, 2003): far targets
 * zoom out, travel and zoom back in, near ones simply glide.
 */
export function flight(from: View, to: View): { duration: number; at: (t: number) => View } {
  const rho = 1.2, rho2 = rho * rho, rho4 = rho2 * rho2;
  const dx = to.x - from.x, dz = to.z - from.z, d2 = dx * dx + dz * dz, w0 = from.span, w1 = to.span;
  let length: number;
  let at: (t: number) => View;
  if (d2 < 1) {
    length = Math.abs(Math.log(w1 / w0)) / rho;
    at = t => ({ x: to.x, z: to.z, span: w0 * Math.exp(t * Math.log(w1 / w0)) });
  } else {
    const d1 = Math.sqrt(d2);
    const b0 = (w1 * w1 - w0 * w0 + rho4 * d2) / (2 * w0 * rho2 * d1), b1 = (w1 * w1 - w0 * w0 - rho4 * d2) / (2 * w1 * rho2 * d1);
    const r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
    length = (r1 - r0) / rho;
    at = t => {
      const s = t * length, u = w0 / (rho2 * d1) * (Math.cosh(r0) * Math.tanh(rho * s + r0) - Math.sinh(r0));
      return { x: from.x + u * dx, z: from.z + u * dz, span: w0 * Math.cosh(r0) / Math.cosh(rho * s + r0) };
    };
  }
  return { duration: length < 0.01 ? 0 : Math.min(2600, Math.max(900, length * 620)), at: t => t >= 1 ? to : at(t) };
}

/** A ball bouncing off the world border for exactly `blocks` blocks, as points of a line. */
export function bounce(blocks: number, edge = 9800, start = { x: 0, z: 0 }, angle = 0.62): { x: number; z: number; at: number }[] {
  const points = [{ ...start, at: 0 }];
  let { x, z } = start, dx = Math.cos(angle), dz = Math.sin(angle), done = 0;
  while (done < blocks && points.length < 6000) {
    const step = Math.min((dx > 0 ? edge - x : -edge - x) / dx, (dz > 0 ? edge - z : -edge - z) / dz, blocks - done);
    x += dx * step; z += dz * step; done += step;
    points.push({ x, z, at: done });
    if (Math.abs(x) >= edge - 0.01) dx = -dx;
    if (Math.abs(z) >= edge - 0.01) dz = -dz;
  }
  return points;
}
export const easeInOut = (t: number) => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
export const easeOut = (t: number) => 1 - (1 - t) ** 3;
