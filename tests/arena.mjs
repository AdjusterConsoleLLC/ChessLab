import assert from "node:assert/strict";
import {
  swiss,
  empty,
  command,
  register,
  sweep,
  view,
  rounds,
  standings,
  day,
} from "../tools/arena/core.js";
const d = empty();
for (const user of ["alice", "bobby", "carol", "david", "owner"])
  register(d, user, { Blitz: { rating: 1350, games: 10 } });
let now = 100000;
function act(user, op, args = {}, reviewer = false) {
  sweep(d, now);
  return command(d, user, { v: 2, op, ...args }, now, reviewer);
}
const a = (op, args) => act("alice", op, args),
  b = (op, args) => act("bobby", op, args);
const clock = "3 + 2";
assert.throws(() => command(d, "alice", { op: "queue", v: 1 }));
const { id } = a("invite", { target: "bobby", time: clock, rated: true });
assert.throws(() => act("carol", "accept", { id }));
b("accept", { id });
const g = d.games[id];
assert.throws(() => a("result", { id, ply: 0, score: 2 }));
assert.throws(() => b("move", { id, ply: 0, san: "d5" }));
assert.throws(() => a("move", { id, ply: 0, san: "e5" }));
for (const [ply, san] of ["f3", "e5", "g4", "Qh4#"].entries()) {
  now += 3000;
  (ply % 2 ? b : a)("move", { id, ply, san, clock: 10000 });
  if (!ply) {
    assert.equal(g.clock.w, 179);
    assert.throws(() => a("move", { id, ply, san }));
  }
}
assert.equal(g.reason, "Checkmate");
assert.equal(g.score, 0);
assert.equal(d.players.alice.ratings.Blitz.rating, 1334);
assert.equal(d.players.bobby.ratings.Blitz.games, 11);
assert.throws(() => a("resign", { id, ply: 4 }));
assert.equal(d.players.bobby.ratings.Blitz.games, 11);
assert.equal(view(d, "carol").games.length, 0);
console.log(
  "Protocol, illegal moves, server time, duplicate and conflicting result rejection passed",
);
a("report", { id, note: "Manual investigation" });
const cid = Object.keys(d.cases)[0];
assert.equal(view(d, "carol").cases.length, 0);
assert(!view(d, "alice").cases[0].evidence);
assert(view(d, "owner", true).cases[0].evidence);
assert.throws(() => act("carol", "decide", { id: cid, note: "No", days: 7 }));
assert.throws(() =>
  act("alice", "decide", { id: cid, note: "No", days: 7 }, true),
);
act("owner", "decide", { id: cid, note: "Decision", days: 1 }, true);
assert.throws(() => b("queue", { time: clock }));
b("appeal", { id: cid, note: "Review" });
act("owner", "decide", { id: cid, note: "Cleared", days: 0 }, true);
assert.equal(d.cases[cid].state, "Final");
assert(!d.players.bobby.until);
b("queue", { time: clock });
const next = a("queue", { time: clock });
const restored = structuredClone(d);
now += 181000;
for (const state of [d, restored]) {
  sweep(state, now);
  assert.equal(state.games[next.id].reason, "Time expired");
}
assert.equal(d.players.bobby.ratings.Blitz.games, 11);
console.log(
  "Private evidence, reviewer restriction, manual decision, appeal and restart timeout passed",
);
a("club", { name: "Knights" });
const club = Object.keys(d.clubs)[0];
for (const n of ["bobby", "carol"]) {
  a("clubInvite", { id: club, target: n });
  act(n, "join", { id: club });
}
assert.equal(view(d, "david").clubs.length, 0);
a("event", { id: club, name: "Test", time: clock });
const e = Object.values(d.events)[0];
assert.equal(e.pairs.filter((p) => p.result === "bye").length, 3);
const index = e.pairs.findIndex((p) => p.w && p.b),
  pair = e.pairs[index];
const ready = { id: e.id, index };
act(pair.w, "ready", ready);
act(pair.b, "ready", ready);
act(pair.w, "resign", { id: pair.game, ply: 0 });
assert.equal(standings(e)[0].points, 1);
act(pair.w, "dispute", { ...ready, note: "Resigned in error" });
assert.equal(standings(e)[0].points, 0);
assert.throws(() => b("resolve", { ...ready, score: 2 }));
a("resolve", { ...ready, score: 1 });
assert.equal(standings(e)[0].points, 0.5);
act(
  e.roster.find((n) => n !== pair.w && n !== pair.b),
  "withdraw",
  { id: e.id },
);
assert.equal(standings(e)[0].points, 1.5);
for (let n = 2; n <= 16; n++) {
  const rows = rounds(Array.from({ length: n }, (_, i) => "p" + i)).filter(
    (p) => p.w && p.b,
  );
  assert.equal(
    new Set(rows.map((p) => [p.w, p.b].sort().join("-"))).size,
    (n * (n - 1)) / 2,
  );
}
now += 31 * day;
sweep(d, now);
assert.equal(Object.keys(d.cases).length, 0);
console.log(
  "Clubs, pairings, byes, forfeits, disputes, standings and evidence expiration passed",
);

for (let n = 3; n <= 16; n++) {
  const tournament = {
    swiss: true,
    maxRounds: Math.ceil(Math.log2(n)),
    roster: Array.from({ length: n }, (_, i) => "member" + i),
    withdrawn: [],
    pairs: [],
  };
  for (let round = 1; round <= tournament.maxRounds; round++) {
    const group = swiss(tournament);
    assert.equal(
      new Set(group.flatMap((p) => [p.w, p.b]).filter(Boolean)).size,
      n,
    );
    for (const p of group) if (p.b) p.result = round % 3;
    tournament.pairs.push(...group);
  }
  const real = tournament.pairs.filter((p) => p.b);
  assert.equal(
    new Set(real.map((p) => [p.w, p.b].sort().join("-"))).size,
    real.length,
  );
}
console.log("Swiss score pairing without repeat opponents passed");
