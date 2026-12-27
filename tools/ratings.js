import {
  doc,
  collection,
  query,
  orderBy,
  startAfter,
  limit,
  getDocsFromServer,
  onSnapshot,
  runTransaction,
} from "firebase/firestore";
export const pools = [
  "Bullet",
  "Blitz",
  "Rapid",
  "Classical",
  "Daily",
  "Unlimited",
];
export function standings(db, user) {
  const board = (p) => collection(db, "cl_ratings", p, "players");
  const ref = (p, n) => doc(board(p), n);
  return {
    watchRatings(fn, fail) {
      const name = user();
      const stops = pools.map((p) =>
        onSnapshot(
          ref(p, name),
          (s) => fn(p, s.data() || { rating: 1200, games: 0 }),
          fail,
        ),
      );
      return () => stops.forEach((stop) => stop());
    },
    async leaders(p, cursor) {
      const page = await getDocsFromServer(
        query(
          board(p),
          orderBy("rating", "desc"),
          ...(cursor ? [startAfter(cursor)] : []),
          limit(50),
        ),
      );
      return {
        rows: page.docs.map((s) => ({ name: s.id, ...s.data() })),
        cursor: page.docs.at(-1),
      };
    },
    async settle(id, r, notify, fail) {
      const receipt = doc(db, "cl_results", id),
        me = user();
      if (![r.white, r.black].includes(me)) throw Error("Account changed");
      const done = await runTransaction(db, async (tx) => {
        const old = (await tx.get(receipt)).data();
        if (!old) {
          tx.set(receipt, { ...r, by: me, done: false });
          return false;
        }
        if (Object.keys(r).some((k) => old[k] !== r[k]))
          throw Error("Disputed result");
        if (old.done) return true;
        if (old.by === me) return false;
        const refs = [ref(r.pool, r.white), ref(r.pool, r.black)];
        const [w, b] = await Promise.all(
          refs.map(
            async (d) => (await tx.get(d)).data() || { rating: 1200, games: 0 },
          ),
        );
        const delta = Math.round(
          32 * (r.score / 2 - 1 / (1 + 10 ** ((b.rating - w.rating) / 400))),
        );
        [w, b].forEach((v, i) =>
          tx.set(refs[i], {
            rating: Math.min(
              4000,
              Math.max(100, v.rating + (i ? -delta : delta)),
            ),
            games: v.games + 1,
            last: id,
          }),
        );
        tx.update(receipt, { done: true });
        return true;
      });
      if (done) {
        notify();
        return () => {};
      }
      const stop = onSnapshot(
        receipt,
        (s) => {
          if (s.data()?.done) {
            stop();
            notify();
          }
        },
        fail,
      );
      return stop;
    },
  };
}
