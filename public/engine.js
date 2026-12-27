import { verified } from "./evidence.js";
import { Chess } from "./chess.js";
export const book = new Map(),
  lines = [];
export async function load() {
  for (let f of [..."abcde", "orders", "branches"]) {
    for (let row of (await (await fetch(f + ".tsv")).text())
      .trim()
      .split(/\r?\n/)
      .slice(1)) {
      let [eco, name, pgn] = row.split("\t"),
        moves = pgn.replace(/\d+\. */g, "").split(/ +/);
      const kind =
        f === "orders"
          ? "Transpositions"
          : f === "branches"
            ? "Stockfish"
            : "Named";
      if (kind !== "Stockfish")
        book.set(moves.join(" "), name.split(" · via ")[0]);
      lines.push({ eco, name, moves, kind });
    }
  }
}
export function opening(moves) {
  for (let n = moves.length; n; n--) {
    let name = book.get(moves.slice(0, n).join(" "));
    if (name) return name;
  }
  return "Unclassified";
}
export const value = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export function idea(fen, san) {
  let c = new Chess(fen),
    m = c.move(san),
    p = {
      p: "pawn",
      n: "knight",
      b: "bishop",
      r: "rook",
      q: "queen",
      k: "king",
    },
    a = [];
  if (c.isCheckmate())
    return "Checkmate. The king has no escape and the check cannot be blocked or captured.";
  if (san.startsWith("O"))
    return "Castling brings the king away from the center and activates the rook.";
  if (m.captured)
    a.push(
      "Captures the " +
        p[m.captured] +
        " on " +
        (m.isEnPassant() ? m.to[0] + m.from[1] : m.to),
    );
  if (m.promotion) a.push("promotes to a " + p[m.promotion]);
  if (c.inCheck()) a.push("forces a response to check");
  if ("bn".includes(m.piece) && "18".includes(m.from[1]))
    a.push("develops a " + p[m.piece] + " from the back rank");
  let hits = c
    .board()
    .flat()
    .filter(
      (t) =>
        t &&
        t.color !== m.color &&
        t.type !== "k" &&
        c.attackers(t.square, m.color).includes(m.to),
    )
    .sort((a, b) => value[b.type] - value[a.type]);
  if (hits.length)
    a.push(
      "attacks " +
        hits
          .slice(0, 2)
          .map((t) => "the " + p[t.type] + " on " + t.square)
          .join(" and "),
    );
  let center = ["e4", "d4", "e5", "d5"].filter((s) =>
    c.attackers(s, m.color).includes(m.to),
  );
  if (center.length) a.push("controls " + center.join(" and "));
  if (!a.length)
    a.push(
      "moves the " +
        p[m.piece] +
        " to " +
        m.to +
        (c.isAttacked(m.to, m.color) ? " with support" : ""),
    );
  let s = a.join(", ");
  return s[0].toUpperCase() + s.slice(1) + ".";
}
export function engine() {
  let stopped = false,
    cancel,
    w = new Worker("stockfish-19-lite-single.js"),
    queue = Promise.resolve();
  w.postMessage("uci");
  const search = (fen, depth = 12, count = 3) =>
    (queue = queue.then(
      () =>
        new Promise((resolve) => {
          let list = [];
          if (stopped) return resolve([]);
          const reset = () => {
            clearTimeout(timeout);
            w.terminate();
            if (!stopped) {
              w = new Worker("stockfish-19-lite-single.js");
              w.postMessage("uci");
            }
            resolve([]);
          };
          const timeout = setTimeout(reset, 90000);
          w.onerror = cancel = reset;
          w.onmessage = ({ data }) => {
            let hit = data.match(
              /multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/,
            );
            if (hit) {
              let [, i, t, n, pv] = hit;
              list[i - 1] = {
                score:
                  t === "mate" ? Math.sign(+n) * (10000 - Math.abs(n)) : +n,
                pv: pv.trim().split(" ").slice(0, 8),
              };
            }
            if (data.startsWith("bestmove")) {
              clearTimeout(timeout);
              resolve(verified(fen, list.filter(Boolean)));
            }
          };
          for (let cmd of [
            "setoption name MultiPV value " + count,
            "position fen " + fen,
            "go depth " + depth,
          ])
            w.postMessage(cmd);
        }),
    ));
  search.terminate = () => {
    stopped = true;
    if (cancel) cancel();
    else w.terminate();
  };
  return search;
}
export const pct = (s) => 100 / (1 + Math.exp(-s / 270));
export function grade(before, after, m, moves) {
  let loss = Math.max(0, pct(before[0].score) - pct(-after)),
    best = before[0].line[0] === m.san;
  let sacrifice =
    value[m.piece] - (value[m.captured] || 0) >= 2 &&
    new Chess(m.after).isAttacked(m.to, new Chess(m.after).turn());
  let tag =
    before.length === 1
      ? "□ Forced"
      : book.has(moves.join(" ")) && loss < 6
        ? "📖 Book"
        : best && sacrifice && after < 100
          ? "!! Brilliant"
          : best && pct(before[0].score) - pct(before[1].score) > 15
            ? "! Great"
            : best
              ? "★ Best"
              : loss < 2
                ? "✓ Excellent"
                : loss < 5
                  ? "+ Good"
                  : before[0].score > 200 && -after < 50
                    ? "× Missed opportunity"
                    : loss < 10
                      ? "?! Inaccuracy"
                      : loss < 21
                        ? "? Mistake"
                        : "?? Blunder";
  return {
    loss,
    tag,
    acc: 100 * Math.exp(-loss / 22),
    best: before[0].line[0],
    line: before[0].line,
    score: after * (m.color === "w" ? -1 : 1),
    phase:
      moves.length < 21 && opening(moves) !== "Unclassified"
        ? "Opening"
        : new Chess(m.after)
              .board()
              .flat()
              .filter((t) => t && "qrbn".includes(t.type)).length <= 5
          ? "Endgame"
          : "Middlegame",
  };
}
