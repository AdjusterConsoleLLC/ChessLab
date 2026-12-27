import assert from "node:assert/strict";
import { Chess } from "../public/chess.js";
import { reconcile } from "../public/recovery.js";
const base = {
  start: new Chess().fen(),
  session: "game",
  time: "3 + 2",
  clock: { w: 178, b: 180 },
  moves: [],
};
const w = { ...base, me: "w", side: "w" };
const b = { ...base, me: "b", side: "b", clock: { w: 177, b: 180 } };
assert.deepEqual(reconcile(w, b), { clock: b.clock, moves: [] });
const advanced = { ...w, moves: ["e4"], clock: { w: 179, b: 179 } };
assert.deepEqual(reconcile(advanced, b), reconcile(b, advanced));
assert.deepEqual(reconcile(b, advanced), {
  clock: advanced.clock,
  moves: ["e4"],
});
for (const change of [
  { side: "b" },
  { session: "wrong" },
  { time: "5 + 0" },
  { moves: ["e5"] },
  { moves: ["e4", "e5"] },
  { clock: { w: 190, b: 179 } },
  { clock: { w: NaN, b: 180 } },
])
  assert.equal(reconcile(b, { ...advanced, ...change }), null);
assert.equal(reconcile({ ...b, moves: ["d4"] }, advanced), null);
assert.equal(reconcile(w, { ...b, moves: ["e4"] }), null);
console.log(
  "Same position, clock agreement, in-flight move and incompatible snapshots passed",
);
