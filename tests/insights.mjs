import assert from "node:assert/strict";
import { decisions, summarize } from "../public/fair-play.js";
import { chooseStep, track } from "../public/training-plan.js";
const game = {
  time: "10 + 0",
  me: "b",
  moves: Array(50).fill("Nf3"),
  elapsed: Array(50).fill(3.5),
  interrupted: [10],
};
const rows = game.moves.map((_, i) =>
  i < 4 ? { skip: i ? "Forced" : "Book" } : { best: "Nf3", gap: 120 },
);
let s = summarize(decisions(game, rows));
assert.deepEqual(
  [s.total, s.hits, s.excluded, s.critical, s.longest, s.timed, s.flags.length],
  [23, 23, 2, 23, 23, 22, 3],
);
assert.equal(summarize(decisions({ ...game, time: "1 day" }, rows)).timed, 0);
assert.equal(summarize(decisions(game, rows).slice(0, 7)).flags.length, 0);
assert.equal(
  summarize(
    decisions(
      game,
      rows.map(() => ({ skip: "Book" })),
    ),
  ).total,
  0,
);
assert.equal(
  summarize(
    decisions(
      game,
      rows.map(() => ({ skip: "Forced" })),
    ),
  ).flags.length,
  0,
);
const now = new Date(2026, 11, 15, 12).getTime(),
  day = 86400000;
const history = [0, 1, 2, 6, 7, 13, 14].map((i) => ({
  date: now - i * day,
  first: i % 2 === 0,
}));
const stats = track(history, now);
assert.deepEqual(
  [stats.today.count, stats.week.count, stats.previous.count, stats.week.first],
  [1, 4, 2, 3],
);
const missed = [
  { x: { date: now }, type: "captures", due: now + day },
  { x: { date: now - day }, type: "checkmate", due: now - 1 },
];
assert.equal(chooseStep(missed, (x) => x.type, history, now).retry, missed[1]);
assert.equal(
  chooseStep([], null, Array(5).fill({ first: true })).mode,
  "Calculation",
);
assert.equal(
  chooseStep([], null, Array(3).fill({ first: false })).mode,
  "Mate in one",
);
console.log(
  "Signal thresholds, exclusions, sample size, practice history and adaptive difficulty passed",
);
