import { expect, test } from "bun:test";
import { bounce, flight } from "./camera";

test("a flight starts and ends exactly on its views and zooms out in between", () => {
  const from = { x: 0, z: 0, span: 500 }, to = { x: 8000, z: -3000, span: 700 };
  const path = flight(from, to);
  expect(path.at(0).x).toBeCloseTo(0, 3);
  expect(path.at(0).span).toBeCloseTo(500, 3);
  expect(path.at(1)).toEqual(to);
  expect(path.at(0.9999).x).toBeCloseTo(8000, -1);
  expect(path.at(0.5).span).toBeGreaterThan(2000);
});
test("a pure zoom stays in place", () => {
  const path = flight({ x: 5, z: 5, span: 100 }, { x: 5, z: 5, span: 10000 });
  expect(path.at(0.5)).toEqual({ x: 5, z: 5, span: expect.closeTo(1000, 3) });
});
test("the bouncing line has the requested length and stays inside the border", () => {
  const points = bounce(328_400);
  const length = points.slice(1).reduce((sum, point, i) => sum + Math.hypot(point.x - points[i].x, point.z - points[i].z), 0);
  expect(length).toBeCloseTo(328_400, 0);
  expect(points.every(point => Math.abs(point.x) <= 9801 && Math.abs(point.z) <= 9801)).toBe(true);
});
