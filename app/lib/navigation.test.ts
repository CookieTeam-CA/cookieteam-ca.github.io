import { expect, test } from "bun:test";
import { activeArea, activePage } from "./navigation";

test("finds the area of a page", () => {
  expect(activeArea("/")?.href).toBe("/");
  expect(activeArea("/stats/spieler/abc")?.href).toBe("/stats");
  expect(activeArea("/cookiecapes/account")?.href).toBe("/cookiecapes");
  expect(activeArea("/privacy-policy")).toBeUndefined();
});

test("marks exactly the page somebody is on", () => {
  expect(activePage("/stats")?.href).toBe("/stats");
  expect(activePage("/stats/statistiken")?.href).toBe("/stats/statistiken");
  expect(activePage("/stats/statistik/minecraft%3Acustom/minecraft%3Ajump")?.href).toBe("/stats/statistiken");
  expect(activePage("/cookiecapes/capes/1")?.href).toBe("/cookiecapes/capes");
  expect(activePage("/cookiecapes/account")).toBeUndefined();
});
