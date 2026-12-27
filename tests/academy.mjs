import { Chess, DEFAULT_POSITION } from "../public/chess.js";
import { diagnose, weeklyPlan, impact, key } from "../public/academy.js";
import { schools, ending } from "../public/endings.js";
import {
  readPGN,
  makePGN,
  exportPGN,
  customLines,
  tree,
  branchStats,
  departure,
  savedTree,
  route,
} from "../public/repertoire.js";
import { lines, load } from "../public/engine.js";
import fs from "node:fs";
import assert from "node:assert/strict";
const cases = [
  ["Fork", "4k3/1r6/8/1N6/8/8/8/7K w - - 0 1", ["Nd6+", "Kd7", "Nxb7"]],
  ["Pin", "4k3/8/2n5/8/8/8/8/5B1K w - - 0 1", ["Bb5", "Kd7"]],
  ["Skewer", "8/4q3/4k3/8/8/8/8/R6K w - - 0 1", ["Re1+", "Kf6", "Rxe7"]],
  ["Deflection", "6k1/3rq3/8/8/8/8/8/R3R2K w - - 0 1", ["Ra8+", "Rd8", "Rxe7"]],
  ["Exposed king", "7k/8/5KQ1/8/8/8/8/8 w - - 0 1", ["Qg7#"]],
  ["Back-rank mate", "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1", ["Re8#"]],
  ["Loose piece", "6k1/8/8/8/1r6/B7/8/7K w - - 0 1", ["Bxb4"]],
  ["General calculation", DEFAULT_POSITION, ["e4", "e5", "Nf3"]],
  ["General calculation", DEFAULT_POSITION, ["Qh9"]],
];
for (const [expected, fen, line] of cases)
  assert.equal(diagnose(fen, line), expected, line.join(" "));
const data = JSON.parse(fs.readFileSync("public/ending-answers.json"));
for (const name in schools)
  for (const side of ["w", "b"])
    for (let i = 0; i < 6; i++) {
      const { fen } = ending(name, side, i),
        c = new Chess(fen),
        answer = data[fen];
      assert(!c.isGameOver());
      assert.equal(c.turn(), side);
      assert.equal(answer.category, name === "Philidor" ? "draw" : "win");
      assert(
        answer.moves.length && answer.moves.every((m) => c.moves().includes(m)),
      );
      if (name === "Key squares") {
        const pawn = c.findPiece({ type: "p", color: side })[0];
        assert(
          answer.moves.some(
            (s) =>
              s.startsWith("K") &&
              Math.abs(s.charCodeAt(1) - pawn.charCodeAt(0)) <= 1 &&
              +s[2] === +pawn[1] + (side === "w" ? 2 : -2),
          ),
        );
      }
    }
console.log("Labeled tactical fixtures and 84 endgame orientations passed");
const ms = 86400000,
  now = Date.now();
for (const n of [10, 20, 30]) {
  const week = weeklyPlan(
    n,
    [{ date: now - ms * 3, academy: now - ms * 3, day: 1 }],
    "Fork",
    2,
    1,
  );
  assert(
    week[0].missed &&
      week[0].day === 2 &&
      week[0].parts[0].reason.includes("Fork"),
  );
  assert.equal(week.length, 7);
  for (const d of week)
    assert.equal(
      d.parts.reduce((sum, x) => sum + x.minutes, 0),
      n,
    );
}
const game = {
  id: "1",
  moves: ["Nf3", "d5", "g3", "Nf6", "Bg2"],
  date: now - ms,
  me: "w",
  result: "1-0",
  report: [
    { side: "w", loss: 12 },
    { side: "b", loss: 22 },
  ],
};
const [before, after] = impact(
  [game, { ...game, date: now - 3 * ms, report: null }],
  [{ date: now - ms, first: true, fresh: true }],
  now - 2 * ms,
  now,
);
assert.equal(before.rate, null);
assert.equal(after.rate, 100);
assert.equal(after.clean, 1);
const source =
  '[Event "Example"]\n\n1. g3 d5 2. Nf3 Nf6 3. d4 {Center} (3. Bg2 {Develop}) *';
const entries = readPGN(source),
  branches = customLines(entries);
assert.equal(branches.length, 2);
const round = readPGN(
  exportPGN(entries, [{ name: "test", moves: ["e4", "e5"] }]),
);
assert.equal(round[0].source, source);
assert.deepEqual(round[0].branches[0], ["g3", "d5", "Nf3", "Nf6", "Bg2"]);
assert(makePGN(["e4"], "test").includes("{test}"));
const path = route(game.moves),
  saved = savedTree([branches[0]]);
assert(saved.get(path[4]).has("d4"));
assert.equal(departure(path, game.moves, saved).i, 0);
assert.equal(departure(path, game.moves, savedTree(branches), "b"), undefined);
assert.equal(branchStats([[game, path]], path[4]).get("Bg2").wins, 1);
global.fetch = async (f) => ({
  text: () => fs.readFileSync("public/" + f, "utf8"),
});
await load();
const index = JSON.parse(fs.readFileSync("public/positions.json"));
const graph = tree(index.positions, index.paths, lines);
assert(graph.get(key(DEFAULT_POSITION)).has("e4"));
assert.equal(index.paths.length, lines.length);
console.log(
  "Weekly planning, impact windows, PGN variations, transpositions, deviations and results passed",
);
