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
} finally {
  await env.cleanup();
}
