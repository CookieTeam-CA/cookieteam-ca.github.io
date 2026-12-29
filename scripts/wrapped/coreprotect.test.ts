import { Database } from "bun:sqlite";
import { expect, test } from "bun:test";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { longestStreak, pairSessions, readCoreProtect, simplify } from "./coreprotect";

const start = Date.parse("2026-07-24T16:00:00Z") / 1000; // 18:00 in Berlin

function fixture() {
  const path = join(mkdtempSync(join(tmpdir(), "coreprotect-")), "database.db");
  const db = new Database(path);
  db.run("CREATE TABLE co_user (rowid INTEGER PRIMARY KEY, time INTEGER, user TEXT, uuid TEXT)");
  db.run("CREATE TABLE co_material_map (id INTEGER, material TEXT)");
  db.run("CREATE TABLE co_entity_map (id INTEGER, entity TEXT)");
  db.run("CREATE TABLE co_chat (time INTEGER, user INTEGER, wid INTEGER, x INTEGER, y INTEGER, z INTEGER, message TEXT)");
  db.run("CREATE TABLE co_world (id INTEGER, world TEXT)");
  db.run("CREATE TABLE co_session (time INTEGER, user INTEGER, wid INTEGER, x INTEGER, y INTEGER, z INTEGER, action INTEGER)");
  db.run("CREATE TABLE co_block (time INTEGER, user INTEGER, wid INTEGER, x INTEGER, y INTEGER, z INTEGER, type INTEGER, data INTEGER, meta BLOB, blockdata BLOB, action INTEGER, rolled_back INTEGER)");
  db.run("INSERT INTO co_user VALUES (1,0,'Anna','AAAA'),(2,0,'Ben','bbbb'),(3,0,'#creeper',NULL)");
  db.run("INSERT INTO co_material_map VALUES (1,'minecraft:stone'),(2,'minecraft:oak_log')");
  db.run("INSERT INTO co_world VALUES (1,'world')");
  db.run("INSERT INTO co_entity_map VALUES (1,'zombie')");
  for (const text of ["GG", "gg", "gg ", "hallo"]) db.query("INSERT INTO co_chat VALUES (?,1,1,0,64,0,?)").run(start, text);
  const block = db.query("INSERT INTO co_block VALUES (?,?,1,?,64,?,?,0,NULL,NULL,?,?)");
  for (let i = 0; i < 25; i++) block.run(start + i, 1, -70, 10, 1, 1, 0);
  block.run(start, 1, 0, 0, 2, 1, 1); // rolled back
  block.run(start, 1, 0, 0, 2, 0, 0); // broken
  block.run(start, 1, 0, 0, 2, 2, 0); // click
  block.run(start, 3, 0, 0, 1, 0, 0); // creeper
  block.run(start - 10, 1, 0, 0, 1, 1, 0); // before the season
  for (let i = 0; i < 30; i++) block.run(start + 100, 2, 0, 0, 2, 1, 0); // a tree grows in one second
  db.run(`INSERT INTO co_block VALUES (${start + 200},2,1,300,64,300,0,1,NULL,NULL,3,0)`); // Ben kills Anna
  db.run(`INSERT INTO co_block VALUES (${start + 300},2,1,0,64,0,1,0,NULL,NULL,3,0)`); // Ben kills a zombie
  const session = db.query("INSERT INTO co_session VALUES (?,?,1,0,64,0,?)");
  session.run(start, 1, 1); session.run(start + 1800, 2, 1); session.run(start + 5400, 1, 0); session.run(start + 7200, 2, 0);
  db.close();
  return path;
}

test("counts lasting player changes and attributes explosions to the world", () => {
  const data = readCoreProtect(fixture(), start);
  expect(data.placed).toBe(25);
  expect(data.broken).toBe(1);
  expect(data.explosions).toEqual([{ source: "creeper", count: 1 }]);
  expect(data.players.aaaa.topPlaced).toEqual([{ item: "stone", count: 25 }]);
  expect(data.players.aaaa.hotspot).toEqual({ world: "world", x: -96, z: 32, count: 25 });
  expect(data.heat).toEqual([[-2, 0, 0, 25]]);
});

test("splits playtime by Berlin hour and measures shared time", () => {
  const { players, week } = readCoreProtect(fixture(), start);
  expect(players.aaaa.hours[18]).toBe(60);
  expect(players.aaaa.hours[19]).toBe(30);
  expect(players.aaaa.together).toEqual([{ uuid: "bbbb", minutes: 60 }]);
  expect(players.bbbb.together).toEqual([{ uuid: "aaaa", minutes: 60 }]);
  expect(week[4][18]).toBe(90); // Friday
});

test("ignores sessions without a logout", () => {
  expect(pairSessions([{ time: 1, user: 1, action: 1 }, { time: 50, user: 1, action: 1 }, { time: 60, user: 1, action: 0 }, { time: 70, user: 2, action: 0 }]))
    .toEqual([{ user: 1, start: 50, end: 60 }]);
});

test("finds the longest run of consecutive days", () => {
  expect(longestStreak(["2026-08-01", "2026-07-31", "2026-08-02", "2026-08-05", "2026-08-05"])).toBe(3);
  expect(longestStreak([])).toBe(0);
});

test("ignores trees, and finds deaths, nemesis and the most sent messages", () => {
  const { players, deaths, chat } = readCoreProtect(fixture(), start);
  expect(players.bbbb.placed).toBe(0);
  expect(players.bbbb.mobKills).toBe(1);
  expect(players.aaaa.killedBy).toEqual([{ uuid: "bbbb", count: 1 }]);
  expect(deaths).toEqual([{ world: "world", x: 300, z: 300, at: (start + 200) * 1000 }]);
  expect(chat.top[0]).toEqual({ text: "gg", count: 3 });
});

test("simplifies a line without losing its corners", () => {
  expect(simplify([[0, 0], [5, 1], [10, 0], [10, 10]], 3)).toEqual([[0, 0], [10, 0], [10, 10]]);
});
