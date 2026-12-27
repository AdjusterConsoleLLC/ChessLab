import { DurableObject } from "cloudflare:workers";
import {
  empty,
  register,
  command,
  sweep,
  deadline,
  pools,
  view,
  day,
} from "./core.js";
const project = "rookfriends-726148";
const test = (env) =>
  env.TEST_LOCAL === "true" && env.FIRESTORE_HOST === "http://127.0.0.1:18080";
export default {
  fetch(req, env) {
    if (req.method === "GET" && new URL(req.url).pathname === "/health")
      return Response.json({ protocol: 2, local: test(env) });
    if (req.headers.get("Upgrade") !== "websocket")
      return new Response("WebSocket required", { status: 426 });
    return env.ARENA.get(env.ARENA.idFromName("chesslab-v2")).fetch(req);
  },
};
async function identity(env, a) {
  const local = test(env);
  if (
    typeof a.token !== "string" ||
    a.token.length > 6500 ||
    !/^[-a-zA-Z0-9_]{1,128}$/.test(a.uid)
  )
    throw Error("Sign in again");
  const base =
    (local ? env.FIRESTORE_HOST : "https://firestore.googleapis.com") +
    "/v1/projects/" +
    (local ? "demo-chesslab" : project) +
    "/databases/(default)/documents/";
  const read = async (path) => {
    const r = await fetch(base + path, {
      headers: { authorization: "Bearer " + a.token },
      signal: AbortSignal.timeout(7000),
    });
    if (r.status === 404) return;
    if (!r.ok) throw Error("Firebase identity or standings unavailable");
    return (await r.json()).fields;
  };
  const name = (await read("cl_accounts/" + a.uid))?.name?.stringValue;
  if (!name) throw Error("Claim a ChessLab username first");
  const reviewer = env.REVIEWER_UID && a.uid === env.REVIEWER_UID;
  return { name, reviewer: !!reviewer, read };
}
const send = (ws, obj) => {
  try {
    ws.send(JSON.stringify(obj));
  } catch {}
};
export class Arena extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.db = ctx.storage.sql;
    this.db.exec(
      "CREATE TABLE IF NOT EXISTS records (bucket TEXT, id TEXT, body TEXT,PRIMARY KEY(bucket,id))",
    );
    this.data = empty();
    this.lastView = new WeakMap();
    this.latest = new Map();
    for (const row of this.db.exec("SELECT * FROM records")) {
      this.data[row.bucket][row.id] = JSON.parse(row.body);
      this.latest.set(row.bucket + ":" + row.id, row.body);
    }
    this.usage();
  }
  usage() {
    const date = new Date().toISOString().slice(0, 10);
    if (this.data.traffic.date !== date)
      this.data.traffic = { date, bytes: 0, packets: 0 };
  }
  persist() {
    const alive = new Set();
    this.ctx.storage.transactionSync(() => {
      for (const [bucket, entries] of Object.entries(this.data)) {
        for (const [id, value] of Object.entries(entries)) {
          const k = bucket + ":" + id,
            body = JSON.stringify(value);
          alive.add(k);
          if (this.latest.get(k) !== body) {
            this.db.exec(
              "INSERT OR REPLACE INTO records VALUES(?,?,?)",
              bucket,
              id,
              body,
            );
            this.latest.set(k, body);
          }
        }
      }
      for (const k of this.latest.keys())
        if (!alive.has(k)) {
          this.db.exec(
            "DELETE FROM records WHERE bucket=? AND id=?",
            ...k.split(":"),
          );
          this.latest.delete(k);
        }
    });
  }
  async schedule() {
    const d = this.data;
    const times = [
      ...Object.values(d.games).map((g) =>
        g.ended
          ? g.ended + 30 * day
          : g.state === "waiting"
            ? g.created + day
            : deadline(g),
      ),
      ...Object.values(d.cases).map((x) => x.expires),
      ...Object.values(d.queue).map((x) => x.at + 120001),
    ];
    const t = Math.min(...times);
    if (Number.isFinite(t))
      await this.ctx.storage.setAlarm(Math.max(Date.now() + 100, Math.ceil(t)));
  }
  async alarm() {
    sweep(this.data, Date.now());
    this.persist();
    this.broadcast();
    await this.schedule();
  }
  fetch(req) {
    const [client, ws] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(ws);
    ws.serializeAttachment({ connected: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }
  broadcast() {
    for (const ws of this.ctx.getWebSockets()) {
      const s = ws.deserializeAttachment();
      if (s?.name && s.until > Date.now()) {
        const update = view(this.data, s.name, s.reviewer);
        const snapshot = JSON.stringify({ ...update, traffic: undefined });
        if (snapshot === this.lastView.get(ws)) continue;
        this.lastView.set(ws, snapshot);
        send(ws, { type: "state", now: Date.now(), ...update });
      }
    }
  }
  forward(ws, s, a) {
    const g = this.data.games[a.id],
      d = a.payload;
    if (
      !g ||
      g.state === "waiting" ||
      ![g.w, g.b].includes(s.name) ||
      !d ||
      (!d.review &&
        typeof d.message !== "string" &&
        typeof d.voice !== "boolean" &&
        !d.audio) ||
      (d.review && g.state !== "done")
    )
      return;
    const target = g.w === s.name ? g.b : g.w;
    if (
      this.data.blocks[target]?.includes(s.name) ||
      this.data.blocks[s.name]?.includes(target)
    )
      return;
    if (typeof d.voice === "boolean") {
      s.voice = d.voice ? a.id : null;
      ws.serializeAttachment(s);
    }
    const t = this.data.traffic;
    if (t.packets >= 300000 || t.bytes >= 500000000)
      return send(ws, {
        type: "error",
        message: "Daily chat relay budget reached. Board remains active.",
      });
    for (const peer of this.ctx.getWebSockets()) {
      const p = peer.deserializeAttachment();
      if (
        p?.name !== target ||
        p.until < Date.now() ||
        (d.audio && (s.voice !== a.id || p.voice !== a.id))
      )
        continue;
      const body = JSON.stringify({ type: "relay", id: a.id, payload: d });
      try {
        peer.send(body);
        t.packets++;
        t.bytes += new TextEncoder().encode(body).length;
      } catch {}
    }
    if (t.packets % 100 === 0) this.persist();
    if (
      [240000, 285000].includes(t.packets) ||
      (!t.alert && t.bytes >= 400000000)
    ) {
      this.lastView = new WeakMap();
      t.alert = true;
      this.persist();
      this.broadcast();
    }
  }
  async webSocketMessage(ws, msg) {
    const s = ws.deserializeAttachment();
    try {
      if (typeof msg !== "string" || msg.length > 18000)
        throw Error("Invalid message");
      const a = JSON.parse(msg);
      if (a.v !== 2) throw Error("Update ChessLab to connect");
      this.usage();
      if (a.op === "auth") {
        if (s.name && s.until > Date.now() + 12 * 60000)
          throw Error("Already signed in");
        const { name, reviewer, read } = await identity(this.env, a);
        if (!Object.hasOwn(this.data.players, name)) {
          const seed = {};
          await Promise.all(
            pools.map(async (p) => {
              const row = await read("cl_ratings/" + p + "/players/" + name);
              if (row)
                seed[p] = {
                  rating: +row.rating?.integerValue,
                  games: +row.games?.integerValue,
                };
            }),
          );
          register(this.data, name, seed);
        }
        for (const other of this.ctx.getWebSockets())
          if (other !== ws && other.deserializeAttachment()?.name === name)
            other.close(4001, "Another session connected");
        this.lastView.delete(ws);
        ws.serializeAttachment({
          name,
          reviewer,
          until: Date.now() + 50 * 60000,
          voice: s?.name === name ? s.voice : null,
        });
      } else {
        if (!s.name || s.until < Date.now())
          throw Error("Reconnect to refresh sign-in");
        if (a.op === "relay") {
          if (!this.data.players[s.name]) return;
          return this.forward(ws, s, a);
        }
        if (a.op === "ping")
          return send(ws, {
            type: "pong",
            at: a.at,
            now: Date.now(),
            traffic: this.data.traffic,
          });
        if (a.op === "ladder") {
          if (!pools.includes(a.pool)) throw Error("Choose a pool");
          return send(ws, {
            type: "ladder",
            pool: a.pool,
            rows: Object.entries(this.data.players)
              .map(([name, x]) => ({ name, ...x.ratings[a.pool] }))
              .filter((x) => x.games)
              .sort(
                (a, b) => b.rating - a.rating || b.name.localeCompare(a.name),
              )
              .slice(0, 100),
          });
        }
        const now = Date.now();
        sweep(this.data, now);
        command(this.data, s.name, a, now, s.reviewer);
      }
      sweep(this.data, Date.now());
      this.persist();
      this.broadcast();
      await this.schedule();
    } catch (err) {
      send(ws, { type: "error", message: String(err.message).slice(0, 130) });
      if (!s.name) ws.close(4003, "Login failed");
      else {
        this.persist();
        send(ws, {
          type: "state",
          now: Date.now(),
          ...view(this.data, s.name, s.reviewer),
        });
        await this.schedule();
      }
    }
  }
  webSocketClose(ws) {
    const s = ws.deserializeAttachment();
    if (s?.name)
      for (const p of this.ctx.getWebSockets()) {
        const n = p.deserializeAttachment()?.name;
        if (
          n &&
          Object.values(this.data.games).some(
            (g) =>
              g.state !== "waiting" &&
              [g.w, g.b].includes(n) &&
              [g.w, g.b].includes(s.name),
          )
        )
          send(p, { type: "offline", name: s.name });
      }
  }
}
