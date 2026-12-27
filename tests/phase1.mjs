import assert from "node:assert/strict";
import { Chess, DEFAULT_POSITION as start } from "../public/chess.js";
import { automatic, claim, canMate } from "../public/rules.js";
import { replay, teaching, verified } from "../public/evidence.js";
import { budget, cached } from "../public/workload.js";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import recovery from "../snapshots.cjs";
const board = new Chess();
for (let i = 1; i <= 4; i++) {
  for (const m of ["Nf3", "Nf6", "Ng1", "Ng8"]) board.move(m);
  assert.equal(claim(board), i >= 2);
  assert.equal(automatic(board, start), i === 4 ? "Fivefold repetition" : "");
}
for (const n of [99, 100, 149, 150]) {
  const c = new Chess("7k/8/8/8/8/8/8/R3K3 w - - " + n + " 80");
  assert.equal(claim(c), n >= 100);
  assert.equal(automatic(c, c.fen()), n === 150 ? "75 moves" : "");
}
for (const [fen, why] of [
  ["7k/6Q1/5K2/8/8/8/8/8 b - - 150 80", "Checkmate"],
  ["7k/5Q2/5K2/8/8/8/8/8 b - - 0 1", "Stalemate"],
  ["7k/8/8/8/8/8/8/K1B5 w - - 0 1", "Insufficient material"],
])
  assert.equal(automatic(new Chess(fen), fen), why);
for (const [last, expected] of [
  ["K7", false],
  ["KB6", false],
  ["KN6", false],
  ["KNN5", true],
  ["KBN5", true],
  ["KBR5", true],
  ["KB1b4", false],
  ["KBb5", true],
  ["KBNn4", true],
  ["KB2r3", false],
  ["KN2q3", false],
  ["KN2r3", true],
  ["KR6", true],
]) {
  assert.equal(
    canMate(new Chess("7k/8/8/8/8/8/8/" + last + " w - - 0 1"), "w"),
    expected,
    last,
  );
}
const castle = "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1";
assert(replay(castle, ["O-O", "O-O-O"]));
assert(!replay(castle.replace("8/8", "5r2/8"), ["O-O"]));
assert(!replay(castle.replace("KQkq", "-"), ["O-O-O"]));
assert(replay(start, ["e4", "a6", "e5", "d5", "exd6"])[4].isEnPassant());
assert(!replay(start, ["e4", "a6", "e5", "d5", "a3", "b6", "exd6"]));
assert(!replay("k3r3/8/8/3pP3/8/8/8/4K3 w - d6 0 2", ["exd6"]));
for (const p of "qrbn")
  assert.equal(
    replay("7k/P7/8/8/8/8/8/K7 w - - 0 1", ["a7a8" + p])[0].promotion,
    p,
  );
assert.equal(
  verified(start, [
    { pv: ["e2e4", "e7e5"], score: 10 },
    { pv: ["e2e4", "e2e5"], score: 50 },
  ]).length,
  1,
);
assert(!teaching("TRADE. Play Qh9"));
assert(teaching("plan"));
assert(!replay(start, ["e4#"]));
assert.equal(budget("Auto", 2, 16), 0.25);
assert.equal(budget("Auto", 8, 16), 1);
let calls = 0;
const run = cached(async () => {
  calls++;
  return calls === 1 ? [] : [{ ok: true }];
});
await assert.rejects(run(start));
await run(start);
await run(start);
await run(castle, () => false);
assert.equal(calls, 2);
console.log(
  "Claim and automatic draws, mate precedence, flag material, special moves, coaching evidence and retry passed",
);
const root = fs.mkdtempSync(path.join(os.tmpdir(), "ChessLab-phase1-"));
const db = new DatabaseSync(path.join(root, "library.sqlite"));
db.exec(
  "CREATE TABLE kv(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE games(id TEXT PRIMARY KEY,data TEXT)",
);
const training = {
  rep: ["A"],
  openingScores: { e4: { streak: 3 } },
  dailyGoal: 10,
  sessions: [{ date: 2 }],
  reviewDrills: [{ fen: start }],
  guided: { fen: start },
};
const game = {
  id: "one",
  owner: "Test",
  moves: ["e4"],
  start,
  markings: { 1: ["mark"] },
  notes: "first",
  report: [{ best: "e4" }],
};
db.prepare("INSERT INTO games VALUES(?,?)").run(game.id, JSON.stringify(game));
db.prepare("INSERT INTO kv VALUES(?,?)").run(
  "prefs:Test",
  JSON.stringify({ ...training, libraryEnabled: true }),
);
db.prepare("INSERT INTO kv VALUES(?,?)").run("auth:test", "vault-sentinel");
const archive = recovery(root, db, "1.8.0");
archive.upgrade();
const act = (mode, id) => archive.run("Test", mode, id);
const [{ id }] = act("list");
assert.equal(act("preview", id).notes, 1);
assert(archive.run("Other", "preview", id).error);
const copy = act("clone", id).target;
const read = (p) =>
  JSON.parse(db.prepare("SELECT v FROM kv WHERE k=?").get("prefs:" + p).v);
const readGame = (p) =>
  JSON.parse(
    db
      .prepare("SELECT data FROM games WHERE json_extract(data,'$.owner')=?")
      .get(p).data,
  );
for (const [k, v] of Object.entries(training))
  assert.deepEqual(read(copy)[k], v);
assert.equal(read(copy).libraryEnabled, false);
assert.deepEqual(readGame(copy).markings, game.markings);
assert.equal(readGame(copy).notes, "first");
db.prepare("DELETE FROM games WHERE id=?").run(game.id);
assert.equal(act("restore", id).target, "Test");
assert.deepEqual(readGame("Test"), game);
assert.equal(act("list")[0].reason, "Before restore");
for (let i = 0; i < 24; i++) act("Manual");
assert.equal(act("list").length, 20);
archive.close();
db.close();
assert(
  !fs
    .readFileSync(path.join(root, "recovery.sqlite"))
    .includes("vault-sentinel"),
);
console.log(
  "Offline upgrade, clean profile, notes, library, training, restore, isolation and retention passed",
);
