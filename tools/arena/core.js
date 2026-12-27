import { Chess, DEFAULT_POSITION } from "../../public/chess.js";
import { automatic, claim, canMate } from "../../public/rules.js";
export const day = 86400000;
export const pools = [
  "Bullet",
  "Blitz",
  "Rapid",
  "Classical",
  "Daily",
  "Unlimited",
];
export const empty = () => ({
  games: {},
  clubs: {},
  events: {},
  cases: {},
  players: {},
  queue: {},
  traffic: {},
  blocks: {},
});
const check = (ok, msg = "Action unavailable") => {
  if (!ok) throw Error(msg);
};
const valid = (n) =>
  typeof n === "string" &&
  /^[a-z][a-z0-9_]{2,23}$/.test(n) &&
  !["constructor", "prototype"].includes(n);
const text = (v, n = 400) => {
  check(
    typeof v === "string" && v.trim().length && v.length <= n,
    "Check the text length",
  );
  return v.trim();
};
const other = (s) => (s === "w" ? "b" : "w");
const sides = ["w", "b"];
export function control(t) {
  if (t === "Unlimited") return { base: 0, inc: 0, pool: "Unlimited" };
  if (/^(1 day|3 days|7 days|14 days)$/.test(t))
    return { base: parseInt(t) * 86400, inc: 0, pool: "Daily" };
  const m = typeof t === "string" && /^(\d{1,3}) *\+ *(\d{1,3})$/.exec(t);
  check(m && +m[1] > 0, "Choose a valid clock");
  const base = +m[1] * 60,
    inc = +m[2],
    n = base + 40 * inc;
  return {
    base,
    inc,
    pool:
      n < 180 ? "Bullet" : n < 600 ? "Blitz" : n < 1800 ? "Rapid" : "Classical",
  };
}
export function rounds(list) {
  const a = [...list],
    out = [];
  if (a.length % 2) a.push(null);
  for (let i = 0; i < a.length - 1; i++) {
    for (let j = 0; j < a.length / 2; j++) {
      let w = a[j],
        b = a[a.length - 1 - j];
      if ((j === 0 ? i : j) % 2) [w, b] = [b, w];
      out.push({ round: i + 1, w, b, result: w && b ? "" : "bye" });
    }
    a.splice(1, 0, a.pop());
  }
  return out;
}
export function standings(e) {
  const rows = Object.fromEntries(
    e.roster.map((name) => [
      name,
      { name, points: 0, games: 0, wins: 0, tie: 0 },
    ]),
  );
  if (e.swiss)
    for (const p of e.pairs) if (p.result === "bye") rows[p.w].points++;
  const complete = e.pairs.filter(
    (p) => [0, 1, 2].includes(p.result) && !p.dispute,
  );
  for (const p of complete)
    for (const s of sides) {
      const v = s === "w" ? p.result : 2 - p.result,
        r = rows[p[s]];
      r.points += v / 2;
      r.games++;
      if (v === 2) r.wins++;
    }
  for (const p of complete)
    for (const s of sides)
      rows[p[s]].tie +=
        (rows[p[other(s)]].points * (s === "w" ? p.result : 2 - p.result)) / 2;
  return Object.values(rows).sort(
    (a, b) =>
      b.points - a.points ||
      b.tie - a.tie ||
      b.wins - a.wins ||
      a.name.localeCompare(b.name),
  );
}
export function swiss(e) {
  const ranked = standings(e).filter((x) => !e.withdrawn.includes(x.name));
  const round = 1 + Math.max(0, ...e.pairs.map((p) => p.round));
  check(round <= e.maxRounds && ranked.length >= 2, "No further rounds");
  const plays = (a, b) =>
    e.pairs.some((p) => (p.w === a && p.b === b) || (p.w === b && p.b === a));
  const imbalance = (n) =>
    e.pairs.reduce(
      (v, p) =>
        v + (p.result === "bye" ? 0 : p.w === n ? 1 : p.b === n ? -1 : 0),
      0,
    );
  const out = [];
  if (ranked.length % 2) {
    const bye =
      ranked
        .slice()
        .reverse()
        .find(
          (x) => !e.pairs.some((p) => p.result === "bye" && p.w === x.name),
        ) || ranked.at(-1);
    out.push({ w: bye.name, b: null, round, result: "bye" });
    ranked.splice(ranked.indexOf(bye), 1);
  }
  const failed = new Set();
  function pair(list) {
    if (!list.length) return [];
    const key = list.map((x) => x.name).join(",");
    if (failed.has(key)) return;
    const [a, ...rest] = list;
    for (const b of rest) {
      if (plays(a.name, b.name)) continue;
      const tail = pair(rest.filter((x) => x !== b));
      if (!tail) continue;
      const swap =
        imbalance(a.name) > imbalance(b.name) ||
        (imbalance(a.name) === imbalance(b.name) && round % 2 === 0);
      return [
        {
          w: swap ? b.name : a.name,
          b: swap ? a.name : b.name,
          round,
          result: "",
        },
        ...tail,
      ];
    }
    failed.add(key);
  }
  const next = pair(ranked);
  check(next, "No non-repeating pairing remains");
  return [...out, ...next];
}
export function register(d, user, seed = {}) {
  check(valid(user));
  if (Object.hasOwn(d.players, user)) return;
  d.players[user] = {
    ratings: Object.fromEntries(
      pools.map((p) => {
        const r = seed[p];
        return [
          p,
          Number.isInteger(r?.rating) && Number.isInteger(r.games)
            ? { rating: r.rating, games: r.games }
            : { rating: 1200, games: 0 },
        ];
      }),
    ),
  };
}
const involved = (g, n) => g.w === n || g.b === n;
const active = (d, n) =>
  Object.values(d.games).find((g) => involved(g, n) && g.state === "live");
function permitted(d, a, b) {
  return (
    valid(a) &&
    valid(b) &&
    a !== b &&
    !d.blocks[a]?.includes(b) &&
    !d.blocks[b]?.includes(a)
  );
}
function start(d, g, now) {
  check(
    g.state === "waiting" &&
      permitted(d, g.w, g.b) &&
      !active(d, g.w) &&
      !active(d, g.b),
    "Player unavailable",
  );
  const { base, pool } = control(g.time);
  for (const s of sides)
    check(
      d.players[g[s]] && (!g.rated || !(d.players[g[s]].until > now)),
      "Rated play unavailable",
    );
  g.state = "live";
  g.started = now;
  g.at = now;
  g.pool = pool;
  g.clock = { w: base, b: base };
  g.ratings = sides.map((s) => d.players[g[s]].ratings[pool].rating);
  for (const s of sides) delete d.queue[g[s]];
}
function create(d, w, b, time, rated, now, pair) {
  control(time);
  check(permitted(d, w, b) && !active(d, w));
  const id = crypto.randomUUID();
  return (d.games[id] = {
    id,
    w,
    b,
    inviter: w,
    time,
    rated,
    created: now,
    state: "waiting",
    moves: [],
    elapsed: [],
    pair,
  });
}
function finish(d, g, score, reason, now) {
  check(g.state === "live");
  Object.assign(g, { state: "done", score, reason, ended: now, offer: null });
  if (g.rated && g.moves.length >= 2) {
    const [a, b] = sides.map((s) => d.players[g[s]].ratings[g.pool]);
    const delta = Math.round(
      32 * (score / 2 - 1 / (1 + 10 ** ((b.rating - a.rating) / 400))),
    );
    for (const [r, n] of [
      [a, delta],
      [b, -delta],
    ]) {
      r.rating = Math.max(100, Math.min(4000, r.rating + n));
      r.games++;
    }
    g.after = [a.rating, b.rating];
  }
  if (g.pair) {
    const p = d.events[g.pair.event].pairs[g.pair.index];
    p.result = score;
  }
}
export function deadline(g) {
  if (g.state !== "live" || !control(g.time).base) return Infinity;
  return g.at + g.clock[g.moves.length % 2 ? "b" : "w"] * 1000;
}
function position(g) {
  const c = new Chess();
  for (const san of g.moves) c.move(san);
  return c;
}
export function sweep(d, now) {
  for (const g of Object.values(d.games)) {
    if (deadline(g) <= now) {
      const c = position(g),
        s = c.turn();
      g.clock[s] = 0;
      finish(
        d,
        g,
        canMate(c, other(s)) ? (s === "w" ? 0 : 2) : 1,
        "Time expired",
        now,
      );
    }
    if (
      (g.ended && g.ended + 30 * day <= now) ||
      (g.state === "waiting" && g.created + day <= now)
    )
      delete d.games[g.id];
  }
  for (const x of Object.values(d.cases))
    if (x.expires <= now) delete d.cases[x.id];
  for (const [n, q] of Object.entries(d.queue))
    if (q.at + 120000 < now) delete d.queue[n];
}
export function command(d, user, a, now = Date.now(), reviewer = false) {
  check(a?.v === 2, "Update ChessLab to play here");
  check(Object.hasOwn(d.players, user) && valid(user));
  const { op, id, target, time } = a;
  const g = Object.hasOwn(d.games, id) ? d.games[id] : null;
  const club = Object.hasOwn(d.clubs, id) ? d.clubs[id] : null;
  const event = Object.hasOwn(d.events, id) ? d.events[id] : null;
  const ticket = Object.hasOwn(d.cases, id) ? d.cases[id] : null;
  if (op === "ping") return;
  if (op === "blocks") {
    check(Array.isArray(a.names) && a.names.every(valid));
    d.blocks[user] = a.names.slice(0, 500);
    return;
  }
  if (op === "invite") {
    check(!a.rated || !(d.players[user].until > now), "Rated play restricted");
    check(
      valid(target) &&
        !Object.values(d.games).some(
          (x) =>
            x.state === "waiting" && x.inviter === user && involved(x, target),
        ),
      "Already invited",
    );
    check(
      Object.values(d.games).filter(
        (x) => x.inviter === user && x.state === "waiting",
      ).length < 10,
      "Invitation limit reached",
    );
    const game = create(d, user, target, time, !!a.rated, now);
    const old = d.games[a.rematch];
    if (old?.state === "done" && old.w === user && old.b === target) {
      game.w = target;
      game.b = user;
    }
    return game;
  }
  if (op === "leaveQueue") {
    delete d.queue[user];
    return;
  }
  if (op === "queue") {
    const { pool } = control(time);
    check(!active(d, user) && !(d.players[user].until > now));
    const rating = d.players[user].ratings[pool].rating;
    const rival = Object.keys(d.queue).find(
      (n) =>
        permitted(d, n, user) &&
        d.queue[n].time === time &&
        Math.abs(d.players[n].ratings[pool].rating - rating) <= 300,
    );
    if (!rival) {
      d.queue[user] = { time, at: now };
      return;
    }
    const match = create(d, rival, user, time, true, now);
    start(d, match, now);
    return match;
  }
  if (op === "club") {
    check(Object.values(d.clubs).filter((c) => c.owner === user).length < 10);
    const key = crypto.randomUUID();
    d.clubs[key] = {
      id: key,
      name: text(a.name, 48),
      owner: user,
      members: [user],
      invites: [],
    };
    return;
  }
  if (op === "clubInvite") {
    check(
      club?.owner === user &&
        permitted(d, user, target) &&
        !club.members.includes(target) &&
        !club.invites.includes(target) &&
        club.invites.length < 24,
    );
    club.invites.push(target);
    return;
  }
  if (op === "join" || op === "declineClub") {
    check(club?.invites.includes(user));
    if (op === "join") {
      check(club.members.length < 16);
      club.members.push(user);
    }
    club.invites = club.invites.filter((x) => x !== user);
    return;
  }
  if (op === "event") {
    check(
      club?.owner === user && club.members.length >= 2,
      "Invite at least one other member",
    );
    control(time);
    const key = crypto.randomUUID();
    const next = {
      id: key,
      club: id,
      owner: user,
      name: text(a.name, 48),
      time,
      roster: [...club.members],
      withdrawn: [],
      swiss: !!a.swiss,
      maxRounds: Math.ceil(Math.log2(club.members.length)),
      pairs: [],
    };
    next.pairs = next.swiss ? swiss(next) : rounds(club.members);
    d.events[key] = next;
    return;
  }
  if (op === "next") {
    check(
      event?.swiss &&
        event.owner === user &&
        event.pairs.every((p) => p.result !== "" && !p.dispute),
      "Finish all games and disputes first",
    );
    event.pairs.push(...swiss(event));
    return;
  }
  if (op === "withdraw") {
    check(event?.roster.includes(user) && !event.withdrawn.includes(user));
    event.withdrawn.push(user);
    for (const p of event.pairs)
      if (p.result === "" && involved(p, user)) {
        const match = d.games[p.game];
        if (match?.state === "live")
          finish(d, match, p.w === user ? 0 : 2, "Withdrawal", now);
        else p.result = p.w === user ? 0 : 2;
      }
    return;
  }
  if (["ready", "dispute", "resolve"].includes(op)) {
    const p = Number.isInteger(a.index) && event?.pairs[a.index];
    check(p && p.w && p.b && event.roster.includes(user));
    if (op === "resolve") {
      check(event.owner === user && p.dispute && [0, 1, 2].includes(a.score));
      p.result = a.score;
      delete p.dispute;
      return;
    }
    check(involved(p, user));
    if (op === "dispute") {
      check(
        (!event.swiss || event.pairs.at(-1).round === p.round) &&
          Number.isInteger(p.result) &&
          !p.dispute,
      );
      p.dispute = text(a.note);
      return;
    }
    check(p.result === "" && !p.game && !active(d, user));
    if (!p.ready || p.ready === user || p.at + 120000 < now) {
      p.ready = user;
      p.at = now;
      return;
    }
    check(!active(d, p.ready) && permitted(d, p.w, p.b));
    const match = create(d, p.w, p.b, event.time, false, now, {
      event: id,
      index: a.index,
    });
    start(d, match, now);
    p.game = match.id;
    return match;
  }
  if (op === "appeal") {
    check(
      ticket?.state === "Decided" &&
        (ticket.days ? ticket.target : ticket.by) === user &&
        !ticket.appeal,
    );
    ticket.appeal = text(a.note);
    ticket.state = "Appealed";
    ticket.expires = now + 30 * day;
    return;
  }
  if (op === "decide") {
    check(
      reviewer &&
        ticket &&
        ["Open", "Appealed"].includes(ticket.state) &&
        ![ticket.by, ticket.target].includes(user),
    );
    check([0, 1, 7].includes(a.days));
    const note = text(a.note);
    const who = d.players[ticket.target];
    if (a.days) {
      who.until = now + a.days * day;
      who.caseId = id;
      delete d.queue[ticket.target];
    } else if (who.caseId === id) {
      delete who.until;
      delete who.caseId;
    }
    Object.assign(ticket, {
      decision: note,
      days: a.days,
      state: ticket.appeal ? "Final" : "Decided",
      expires: now + 30 * day,
      reviewedBy: user,
    });
    return;
  }
  check(g && involved(g, user), "Game unavailable");
  const side = g.w === user ? "w" : "b";
  if (op === "report") {
    check(
      g.state === "done" &&
        !Object.values(d.cases).some((x) => x.game === id && x.by === user),
      "One report per player per game",
    );
    const key = crypto.randomUUID();
    d.cases[key] = {
      id: key,
      by: user,
      target: g[other(side)],
      game: id,
      note: text(a.note),
      state: "Open",
      expires: now + 30 * day,
      evidence: {
        w: g.w,
        b: g.b,
        moves: g.moves,
        elapsed: g.elapsed,
        time: g.time,
        reason: g.reason,
        score: g.score,
      },
    };
    return;
  }
  if (op === "accept") {
    check(user !== g.inviter);
    start(d, g, now);
    return g;
  }
  if (op === "decline") {
    check(g.state === "waiting");
    delete d.games[id];
    return;
  }
  check(g.state === "live" && a.ply === g.moves.length, "Stale position");
  if (op === "resign")
    return finish(d, g, side === "w" ? 0 : 2, "Resignation", now);
  if (op === "offer") {
    check(!g.offer);
    g.offer = side;
    return;
  }
  if (op === "agree") {
    check(g.offer === other(side));
    return finish(d, g, 1, "Draw agreed", now);
  }
  const c = position(g);
  check(c.turn() === side, "Wait for your turn");
  if (op === "claim") {
    check(claim(c));
    return finish(d, g, 1, "Draw claimed", now);
  }
  check(op === "move" && typeof a.san === "string" && a.san.length < 15);
  const move = c.move(a.san, { strict: true }),
    spent = Math.max(0, now - g.at) / 1000;
  const { base, inc, pool } = control(g.time);
  if (base)
    g.clock[side] = pool === "Daily" ? base : g.clock[side] - spent + inc;
  g.moves.push(move.san);
  g.elapsed.push(spent);
  g.at = now;
  if (g.offer !== side) g.offer = null;
  const reason = automatic(c, DEFAULT_POSITION);
  if (reason)
    finish(d, g, c.isCheckmate() ? (side === "w" ? 2 : 0) : 1, reason, now);
}
export function view(d, n, reviewer = false) {
  return {
    games: Object.values(d.games)
      .filter((g) => involved(g, n))
      .sort((a, b) => b.created - a.created)
      .filter((g, i) => g.state !== "done" || i < 20),
    clubs: Object.values(d.clubs)
      .filter((c) => c.members.includes(n) || c.invites.includes(n))
      .map((c) =>
        c.members.includes(n) ? c : { id: c.id, name: c.name, owner: c.owner },
      ),
    events: Object.values(d.events)
      .filter((e) => e.roster.includes(n))
      .map((e) => ({ ...e, standings: standings(e) })),
    cases: Object.values(d.cases).flatMap((c) =>
      reviewer
        ? [c]
        : c.by === n || (c.target === n && c.decision)
          ? [
              {
                id: c.id,
                game: c.game,
                state: c.state,
                decision: c.decision,
                days: c.days,
                canAppeal: (c.days ? c.target : c.by) === n,
                appeal: !!c.appeal,
                expires: c.expires,
              },
            ]
          : [],
    ),
    reviewer,
    me: d.players[n],
    queue: d.queue[n],
    traffic: d.traffic,
  };
}
