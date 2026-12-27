import { standings } from "./ratings.js";
import { initializeApp } from "firebase/app";
import {
  initializeAuth,
  GoogleAuthProvider,
  signInWithCredential,
  connectAuthEmulator,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  addDoc,
  orderBy,
  limit,
  getFirestore,
  connectFirestoreEmulator,
  doc,
  collection,
  query,
  where,
  onSnapshot,
  getDoc,
  getDocFromServer,
  writeBatch,
  updateDoc,
  deleteDoc,
  setDoc,
  serverTimestamp,
} from "firebase/firestore";
export function connect(config, local, notify, error) {
  if (local)
    config = {
      apiKey: "demo-key",
      projectId: "demo-chesslab",
      appId: "1:123:web:abc",
    };
  if (!config?.projectId) return null;
  class Vault {
    static type = "LOCAL";
    type = "LOCAL";
    async _isAvailable() {
      return true;
    }
    async _get(k) {
      return JSON.parse(window.desktop.vault(k) || "null");
    }
    async _set(k, v) {
      window.desktop.vault(k, JSON.stringify(v));
    }
    async _remove(k) {
      window.desktop.vault(k, "");
    }
    _addListener() {}
    _removeListener() {}
  }
  const app = initializeApp(config),
    auth = initializeAuth(app, { persistence: Vault }),
    db = getFirestore(app);
  if (local) {
    connectAuthEmulator(auth, "http://127.0.0.1:19099", {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, "127.0.0.1", 18080);
  }
  const ref = (table, key) => doc(db, "cl_" + table, key);
  let me = "",
    stops = [],
    links = new Map(),
    presence = new Map(),
    gen = 0;
  const refresh = () =>
    notify(
      auth.currentUser?.uid,
      me,
      [...links.values()].map((l) => ({ ...l, ...presence.get(l.name)?.data })),
    );
  async function load(user) {
    const version = ++gen;
    for (const stop of stops) stop();
    for (const item of presence.values()) item.stop();
    stops = [];
    links.clear();
    presence.clear();
    me = "";
    if (!user) return refresh();
    const data = (await getDoc(ref("accounts", user.uid))).data();
    if (version !== gen) return;
    me = data?.name || "";
    refresh();
    if (!me) return;
    for (const field of ["sender", "recipient"]) {
      stops.push(
        onSnapshot(
          query(collection(db, "cl_links"), where(field, "==", me)),
          { includeMetadataChanges: true },
          (snap) => {
            if (gen !== version) return;
            for (const change of snap.docChanges({
              includeMetadataChanges: true,
            })) {
              if (change.doc.metadata.hasPendingWrites) continue;
              const d = change.doc.data(),
                id = change.doc.id,
                name = field === "sender" ? d.recipient : d.sender;
              if (change.type === "removed") {
                links.delete(id);
                presence.get(name)?.stop();
                presence.delete(name);
                continue;
              }
              links.set(id, {
                id,
                name,
                relation: d.accepted
                  ? "friend"
                  : field === "sender"
                    ? "sent"
                    : "received",
              });
              if (d.accepted && !presence.has(name)) {
                const item = {};
                presence.set(name, item);
                item.stop = onSnapshot(
                  ref("presence", name),
                  (s) => {
                    item.data = s.data();
                    refresh();
                  },
                  (e) => {
                    console.error(e.message);
                    item.data = null;
                    refresh();
                  },
                );
              }
            }
            refresh();
          },
          error,
        ),
      );
    }
  }
  onAuthStateChanged(auth, (user) => load(user).catch(error));
  window.addEventListener("online", () => {
    if (auth.currentUser && !me) load(auth.currentUser).catch(error);
  });
  const nameOf = (s) => {
    const n = s.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{2,23}$/.test(n))
      throw Error(
        "Use 3–24 letters, numbers or underscores. Start with a letter.",
      );
    return n;
  };
  return {
    ...standings(db, () => me),
    async arenaCredentials() {
      const u = auth.currentUser;
      if (!u) throw Error("Sign in first");
      return { uid: u.uid, token: await u.getIdToken(true) };
    },
    library(uid, receive, failed) {
      if (!me || auth.currentUser?.uid !== uid) throw Error("Sign in again");
      const home = collection(db, "cl_library", uid, "records");
      let initial = true;
      const stop = onSnapshot(
        home,
        { includeMetadataChanges: true },
        (snap) => {
          if (
            auth.currentUser?.uid !== uid ||
            snap.metadata.fromCache ||
            snap.metadata.hasPendingWrites
          )
            return;
          receive(
            snap.docs.map((d) => [d.id, d.data()]),
            initial,
          );
          initial = false;
        },
        failed,
      );
      return {
        stop,
        async push(rows) {
          if (auth.currentUser?.uid !== uid) throw Error("Account changed");
          const batch = writeBatch(db);
          for (const [id, payload, version] of rows)
            batch.set(doc(home, id), {
              version,
              payload,
              updated: serverTimestamp(),
            });
          await batch.commit();
        },
      };
    },
    blocks: (fn) =>
      onSnapshot(
        collection(db, "cl_blocks", me, "users"),
        (s) => fn(s.docs.map((d) => d.id)),
        error,
      ),
    block: (n, on) => {
      const d = doc(db, "cl_blocks", me, "users", n);
      return on ? setDoc(d, { blocked: true }) : deleteDoc(d);
    },
    report: (player, reason) =>
      addDoc(collection(db, "cl_reports"), {
        by: me,
        player,
        reason,
        seen: serverTimestamp(),
      }),
    queue: (card) =>
      card
        ? setDoc(ref("queue", me), { ...card, seen: serverTimestamp() })
        : deleteDoc(ref("queue", me)),
    lobby: (fn) =>
      onSnapshot(
        query(collection(db, "cl_queue"), orderBy("seen", "desc"), limit(60)),
        (s) => fn(s.docs.map((d) => ({ ...d.data(), name: d.id }))),
        error,
      ),
    async google() {
      const request = (path, data) =>
        fetch("/api/google/" + path, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        });
      const r = await request("start", {});
      if (!r.ok) throw Error("Could not open the browser.");
      const { id } = await r.json();
      for (;;) {
        await new Promise((resolve) => setTimeout(resolve, 1000));
        const check = await request("result", { id });
        if (check.status === 202) continue;
        if (!check.ok) throw Error("Google sign-in expired. Please retry.");
        const { idToken } = await check.json();
        return signInWithCredential(
          auth,
          GoogleAuthProvider.credential(idToken),
        );
      }
    },
    login: (email, pw, signup) =>
      (signup ? createUserWithEmailAndPassword : signInWithEmailAndPassword)(
        auth,
        email.trim(),
        pw,
      ),
    reset: (email) => sendPasswordResetEmail(auth, email.trim()),
    async claim(s) {
      const n = nameOf(s),
        uid = auth.currentUser.uid;
      const batch = writeBatch(db);
      batch.set(ref("accounts", uid), { name: n });
      batch.set(ref("names", n), { uid });
      try {
        await batch.commit();
      } catch (e) {
        if ((await getDoc(ref("names", n))).exists())
          throw Error("Username already taken");
        throw e;
      }
      await load(auth.currentUser);
    },
    async find(s) {
      const n = nameOf(s);
      if (n === me) throw Error("That’s your username.");
      if (!(await getDocFromServer(ref("names", n))).exists())
        throw Error("Username not found");
      return n;
    },
    send: (n) =>
      setDoc(ref("links", me + "~" + n), {
        sender: me,
        recipient: n,
        accepted: false,
      }),
    accept: (id) => updateDoc(ref("links", id), { accepted: true }),
    remove: (id) => deleteDoc(ref("links", id)),
    pulse: (peer, busy) =>
      setDoc(ref("presence", me), { peer, busy, seen: serverTimestamp() }),
    async logout() {
      if (me) await deleteDoc(ref("presence", me)).catch(() => {});
      await signOut(auth);
    },
  };
}
