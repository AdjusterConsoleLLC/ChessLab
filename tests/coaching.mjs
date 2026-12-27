import assert from "node:assert/strict";
import {
  monday,
  weekly,
  history,
  summarizeGames,
  shiftDay,
  pattern,
  gameSource,
} from "../public/coaching.js";
const now = +new Date(2026, 2, 11, 12),
  week = monday(now);
assert.equal(new Date(week).getDay(), 1);
assert.equal(new Date(week).getHours(), 0);
const sample = (id, date, result = "1-0") => ({
  id,
  date,
  me: "w",
  result,
  moves: ["a3", "a6", "h3"],
  report: [
    { side: "w", acc: 60, best: "Nxe4", loss: 12, phase: "Opening" },
    { side: "b", acc: 0, best: "d5", loss: 50 },
    { side: "w", acc: 80, best: "Nxe4", loss: 7, phase: "Opening" },
  ],
});
const games = [
  sample("a", week),
  sample("b", now - 1, "1/2-1/2"),
  sample("c", week - 1, "0-1"),
  sample("d", shiftDay(now, -7)),
  sample("e", now, "*"),
  sample("f", shiftDay(now, -790)),
];
const w = weekly(games, [{ date: now - 5, first: true }], 0, now);
assert.deepEqual(
  [
    w.current.total,
    w.current.accuracy,
    w.current.score,
    w.current.clean,
    w.current.errors,
    w.previous.total,
  ],
  [2, 70, 75, 1, 4, 1],
);
assert.equal(w.current.ranked[0].count, 2);
assert.equal(w.current.ranked[0].cases.length, 4);
assert.equal(weekly(games, [], 1, now).current.total, 2);
assert.equal(summarizeGames([games[0]]).ranked[0].count, 1);
assert.equal(summarizeGames([{ ...games[0], base: 2 }]).positions, 1);
assert.equal(summarizeGames([{ ...games[0], report: null }]).accuracy, null);
assert.equal(summarizeGames([]).score, null);
assert.equal(
  pattern({ best: "Qh4+" }, { best: "Qxf7#" }),
  "Mate threats allowed",
);
assert.equal(gameSource({ ...games[0], bot: 0 }), "Bots");
for (const range of ["4 weeks", "12 weeks", "12 months", "All time"]) {
  const h = history(games, range, now);
  assert.equal(h.now.total, range === "All time" ? 5 : 4);
  assert.equal(
    h.now.total,
    h.buckets.reduce((n, b) => n + b.total, 0),
  );
  h.buckets.slice(1).forEach((b, i) => assert.equal(h.buckets[i].to, b.from));
}
console.log(
  "Weekly boundaries, matching weekdays, distinct-game patterns, historical totals and missing data passed",
);
const { pace } = await import("../public/coaching.js");
const timing = pace([
  {
    me: "w",
    time: "5+0",
    elapsed: [1, 1, 2, null, 1],
    report: ["Good", "Good", "Good", "Good", "Book"].map((tag, i) => ({
      tag,
      side: i === 1 ? "b" : "w",
      loss: 9,
    })),
  },
]);
if (timing.cases.length !== 1 || !timing.summary.includes("1/1"))
  throw Error("Timing filters");
