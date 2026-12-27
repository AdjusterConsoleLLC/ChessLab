import { Chess } from "./chess.js";
import { replay } from "./evidence.js";
import { shiftDay, playable } from "./coaching.js";
export const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
const cost = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const lessons = {
  "Discovered attack":
    "Follow the newly opened line behind the piece that moved. Check both threats.",
  "Back-rank mate":
    "Check the king’s escape squares and look for a rook or queen on its home rank.",
  "Overloaded defender":
    "Count the targets this piece must protect and calculate which one falls after a forced recapture.",
  Fork: "Look for one move that attacks two valuable targets. Calculate what the defender can save.",
  Pin: "Trace the line through the front piece to the king or a more valuable piece behind it.",
  Skewer:
    "Check which target lies behind the attacked king or major piece once it moves.",
  Deflection:
    "Look for a forcing move that draws a defender away from a critical square.",
  "Exposed king":
    "Count the king’s safe exits and look for a forcing check before collecting material.",
  "Loose piece":
    "Look for undefended captures. Check whether the opponent has a stronger counterattack.",
  "General calculation":
    "Compare checks, captures and threats with the best reply to each.",
};
export function diagnose(fen, line) {
  const general = "General calculation";
  const ms = replay(fen, line?.slice(0, 3));
  if (!ms?.length) return general;
  const [m, r, t] = ms,
    b = new Chess(m.after),
    a = new Chess(fen);
  const targets = b
    .board()
    .flat()
    .filter(
      (x) =>
        x &&
        x.color !== m.color &&
        b.attackers(x.square, m.color).includes(m.to),
    );
  if (
    b.isCheckmate() &&
    "rq".includes(m.promotion || m.piece) &&
    m.to[1] === (m.color === "w" ? "8" : "1") &&
    b.findPiece({ type: "k", color: b.turn() })[0][1] === m.to[1]
  )
    return "Back-rank mate";
  if (
    t?.captured &&
    m.captured &&
    r?.captured &&
    r.to === m.to &&
    t.to !== m.to &&
    a.attackers(t.to, r.color).includes(r.from) &&
    !new Chess(r.after).attackers(t.to, r.color).includes(r.to)
  )
    return "Overloaded defender";
  if (
    t?.captured &&
    t.from !== m.to &&
    b.attackers(t.to, m.color).includes(t.from) &&
    !a.attackers(t.to, m.color).includes(t.from) &&
    a.get(t.to)?.color === r.color
  )
    return "Discovered attack";
  if (
    t?.captured &&
    r &&
    r.to !== t.to &&
    a.attackers(t.to, r.color).includes(r.from) &&
    !new Chess(r.after).attackers(t.to, r.color).includes(r.to) &&
    (m.san.includes("+") || r.to === m.to)
  )
    return "Deflection";
  if ("brq".includes(m.promotion || m.piece))
    for (const x of targets) {
      const dx = Math.sign(x.square.charCodeAt(0) - m.to.charCodeAt(0)),
        dy = Math.sign(+x.square[1] - m.to[1]);
      let i = x.square.charCodeAt(0) + dx,
        j = +x.square[1] + dy;
      while (i >= 97 && i <= 104 && j >= 1 && j <= 8) {
        const sq = String.fromCharCode(i) + j,
          y = b.get(sq);
        if (y) {
          if (
            y.color === x.color &&
            !a.attackers(x.square, m.color).includes(m.from)
          ) {
            if (
              cost[y.type] > cost[x.type] &&
              (y.type === "k" || (t?.to === x.square && t.captured))
            )
              return "Pin";
            if (
              cost[x.type] > cost[y.type] &&
              r?.from === x.square &&
              t?.to === sq &&
              t.captured
            )
              return "Skewer";
          }
          break;
        }
        i += dx;
        j += dy;
      }
    }
  if (
    targets.filter((x) => cost[x.type] >= 3).length >= 2 &&
    t?.from === m.to &&
    t.captured &&
    targets.some((x) => x.square === t.to)
  )
    return "Fork";
  if (
    b.inCheck() &&
    b.moves({ verbose: true }).filter((v) => v.piece === "k").length <= 1
  )
    return "Exposed king";
  if (
    m.captured &&
    !m.isEnPassant() &&
    !a.attackers(m.to, b.turn()).length &&
    r?.to !== m.to
  )
    return "Loose piece";
  return general;
}
export function weeklyPlan(
  minutes,
  history = [],
  focus,
  due = 0,
  openings = 0,
  now = Date.now(),
  since = now,
) {
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const start = +today;
  const past = history.filter((s) => s.academy && s.date < start);
  const last = past.at(-1)?.date || since;
  const missed = last < shiftDay(start, -1);
  const step = past.length ? ((past.at(-1).day || 0) + 1) % 7 : 0;
  const themes = [
    history.length ? "Tactics" : "Mate in one",
    "Endgame",
    "Calculation",
    "Openings",
    "Mate in one",
    "Tactics",
    "Endgame",
  ];
  const out = [];
  for (let i = 0; i < 7; i++) {
    const day = (step + i) % 7,
      main = themes[day];
    const parts = [];
    if (due > 0) {
      parts.push(["Review", focus + " · revisit a due position"]);
      due--;
    }
    if (openings > 0) {
      parts.push(["Openings", "Rehearse a saved line that is due"]);
      openings--;
    }
    parts.push([
      main === "Openings" && !openings ? "Calculation" : main,
      "Test a fresh position without hints",
    ]);
    if (minutes >= 20)
      parts.push(
        main === "Endgame"
          ? ["Calculation", "Calculate two moves ahead"]
          : ["Endgame", "Practice converting or defending a result"],
      );
    if (minutes >= 30)
      parts.push(["Adaptive mix", "Adapt the last block to recent accuracy"]);
    const n = parts.length;
    out.push({
      day,
      date: shiftDay(start, i),
      missed: i === 0 && missed,
      parts: parts.map(([mode, reason], k) => ({
        mode,
        reason,
        minutes: Math.floor(minutes / n) + (k < minutes % n ? 1 : 0),
      })),
    });
  }
  return out;
}
export function impact(games, history, anchor, now = Date.now()) {
  if (!anchor || anchor >= now) return [];
  const width = Math.min(now - anchor, 28 * 86400000);
  return [
    [anchor - width, anchor],
    [anchor, anchor + width],
  ].map(([from, to]) => {
    const during = (x) => x.date >= from && x.date < to;
    const selected = games.filter((x) => playable(x) && during(x));
    let reviewed = 0,
      positions = 0,
      errors = 0;
    for (const x of selected) {
      const moves = (x.report || []).filter(
        (r, i) =>
          i >= (x.base || 0) && r?.side === x.me && Number.isFinite(r.loss),
      );
      if (moves.length) reviewed++;
      positions += moves.length;
      errors += moves.filter((r) => r.loss >= 5).length;
    }
    const drills = history.filter(during),
      fresh = drills.filter((s) => s.fresh);
    return {
      from,
      to,
      total: selected.length,
      reviewed,
      positions,
      errors,
      rate: positions ? +((100 * errors) / positions).toFixed(1) : null,
      drills: drills.length,
      first: drills.filter((x) => x.first).length,
      fresh: fresh.length,
      clean: fresh.filter((x) => x.first).length,
    };
  });
}
