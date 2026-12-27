import { standings, pools } from "../tools/ratings.js";
import {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} from "@firebase/rules-unit-testing";
import {
  serverTimestamp,
  doc,
  setDoc,
  updateDoc,
  getDoc,
  writeBatch,
  deleteDoc,
} from "firebase/firestore";
const env = await initializeTestEnvironment({
  projectId: "demo-chesslab",
  firestore: { host: "127.0.0.1", port: 18080 },
});
const stamp = Date.now(),
  names = ["aa", "bb", "cc"].map((s) => s + stamp);
try {
  const [a, b, c] = await Promise.all(
    names.map(async (name) => {
      const db = env.authenticatedContext(name).firestore();
      const batch = writeBatch(db);
      batch.set(doc(db, "cl_names", name), { uid: name });
      batch.set(doc(db, "cl_accounts", name), { name });
      await batch.commit();
      return db;
    }),
  );
  const library = (db) => doc(db, "cl_library", names[0], "records", "g-first");
  const data1 = { version: 1, payload: "{}", updated: serverTimestamp() };
  await assertFails(setDoc(library(b), data1));
  await assertSucceeds(setDoc(library(a), data1));
  await assertFails(getDoc(library(b)));
  await assertFails(getDoc(library(env.unauthenticatedContext().firestore())));
  await assertFails(setDoc(library(a), data1));
  await assertFails(setDoc(library(a), { ...data1, version: 3 }));
  await assertFails(
    setDoc(library(a), { ...data1, version: 2, foreign: true }),
  );
  await assertSucceeds(setDoc(library(a), { ...data1, version: 2 }));
  await assertFails(deleteDoc(library(b)));
  console.log(
    "Private library ownership, schema and stale revision protection passed",
  );
  const pair = names[0] + "~" + names[1];
  const link = (db) => doc(db, "cl_links", pair);
  await assertSucceeds(
    setDoc(link(a), { sender: names[0], recipient: names[1], accepted: false }),
  );
  await assertFails(getDoc(link(c)));
  await assertFails(updateDoc(link(a), { accepted: true }));
  await assertFails(updateDoc(link(c), { accepted: true }));
  await assertFails(getDoc(doc(b, "cl_presence", names[0])));
  await assertSucceeds(updateDoc(link(b), { accepted: true }));
  await assertSucceeds(getDoc(doc(b, "cl_presence", names[0])));
  await assertFails(deleteDoc(link(c)));
  await assertSucceeds(deleteDoc(link(a)));
  await assertFails(getDoc(doc(b, "cl_presence", names[0])));
  const block = (db) => doc(db, "cl_blocks", names[1], "users", names[0]);
  await assertFails(setDoc(block(a), { blocked: true }));
  await assertSucceeds(setDoc(block(b), { blocked: true }));
  await assertFails(getDoc(block(a)));
  await assertFails(
    setDoc(link(a), { sender: names[0], recipient: names[1], accepted: false }),
  );
  const card = {
    peer: "chesslab-" + crypto.randomUUID(),
    rating: 1200,
    clock: "5 + 0",
    gap: 200,
    seen: serverTimestamp(),
  };
  const queue = (db) => doc(db, "cl_queue", names[0]);
  await assertFails(setDoc(queue(b), card));
  await assertFails(setDoc(queue(a), { ...card, clock: "x".repeat(100) }));
  await assertFails(setDoc(queue(a), { ...card, email: "private" }));
  await assertSucceeds(setDoc(queue(a), card));
  await assertFails(deleteDoc(queue(b)));
  await assertFails(getDoc(queue(env.unauthenticatedContext().firestore())));
  await assertSucceeds(deleteDoc(queue(a)));
  const report = (db) => doc(db, "cl_reports", "test" + stamp);
  const data = {
    by: names[0],
    player: names[1],
    reason: "Conduct",
    seen: serverTimestamp(),
  };
  await assertFails(setDoc(report(b), data));
  await assertSucceeds(setDoc(report(a), data));
  await assertFails(getDoc(report(b)));
  await assertFails(updateDoc(report(a), { reason: "Stalling" }));
  console.log("Queue ownership, private blocks, reports and validation passed");
  console.log("Friend access rules passed");
  const table = (d, n) => doc(d, "cl_ratings", "Rapid", "players", n);
  const id = crypto.randomUUID().replaceAll("-", "").repeat(2);
  const result = (d) => doc(d, "cl_results", id);
  const game = {
    pool: "Rapid",
    white: names[0],
    black: names[1],
    score: 2,
    plies: 4,
  };
  const claim = { ...game, by: names[0], done: false };
  await assertFails(setDoc(result(c), claim));
  await assertSucceeds(setDoc(result(a), claim));
  await assertFails(getDoc(result(c)));
  const settle = (db, r = 1216) => {
    const batch = writeBatch(db);
    batch.update(result(db), { done: true });
    batch.set(table(db, names[0]), { rating: r, games: 1, last: id });
    batch.set(table(db, names[1]), { rating: 1184, games: 1, last: id });
    return batch.commit();
  };
  await assertFails(settle(a));
  await assertFails(settle(c));
  await assertFails(settle(b, 3900));
  await assertFails(updateDoc(result(b), { done: true }));
  await assertSucceeds(settle(b));
  await assertFails(settle(b));
  await assertFails(updateDoc(table(a, names[0]), { rating: 4000 }));
  const players = [a, b, c].map((d, i) => standings(d, () => names[i]));
  for (const pool of pools) {
    const key = crypto.randomUUID().replaceAll("-", "").repeat(2);
    const data = { ...game, pool, score: 0 };
    const fail = (e) => {
      throw e;
    };
    const stop = await players[0].settle(key, data, () => {}, fail);
    await players[1].settle(key, data, () => {}, fail);
    stop();
    await players[1].settle(key, data, () => {}, fail);
    const page = await players[2].leaders(pool);
    const item = page.rows.find((x) => x.name === names[1]);
    if (
      item.games !== (pool === "Rapid" ? 2 : 1) ||
      item.rating !== (pool === "Rapid" ? 1201 : 1216)
    )
      throw Error(JSON.stringify(item));
  }
  console.log(
    "All six standings, independent totals, authorization, correct Elo and replay protection passed",
  );
} finally {
  await env.cleanup();
}
