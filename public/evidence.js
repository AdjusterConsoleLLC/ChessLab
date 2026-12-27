import { Chess } from "./chess.js";
export function replay(fen, moves) {
  try {
    if (!Array.isArray(moves) || !moves.length) return null;
    const board = new Chess(fen);
    return moves.map((san) => {
      if (typeof san !== "string" || san.length > 12) throw Error();
      if (/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(san))
        return board.move({
          from: san.slice(0, 2),
          to: san.slice(2, 4),
          promotion: san[4],
        });
      const m = board.move(san, { strict: true });
      if (m.san !== san) throw Error();
      return m;
    });
  } catch {
    return null;
  }
}
export function verified(fen, rows) {
  return rows.flatMap((row) => {
    const moves = replay(fen, row.pv);
    if (!moves || !Number.isFinite(row.score)) return [];
    return [{ ...row, line: moves.map((m) => m.san) }];
  });
}
const habits = {
  REPLY: "Before choosing, look for your opponent’s strongest reply.",
  SAFETY:
    "Check whether the destination is defended and whether moving leaves another piece exposed.",
  CALCULATE:
    "Calculate checks and captures for both sides before evaluating the resulting position.",
  PLAN: "Compare which pieces become more active and which squares they can reach.",
  TRADE:
    "After a trade, count the remaining material and check for an immediate recapture.",
};
export function choose(prompt) {
  return (
    prompt +
    "\nOutput only a single teaching label that best answers the question. REPLY for threats, SAFETY for defense, CALCULATE for tactics, PLAN for strategy, TRADE for exchanges. No other text."
  );
}
export function teaching(response, fen, line) {
  const key = typeof response === "string" ? response.trim().toUpperCase() : "";
  if (!Object.hasOwn(habits, key)) return "";
  const moves = replay(fen, line);
  if (!moves) return habits[key];
  const [first, reply] = moves,
    board = new Chess(first.after);
  const side = first.color === "w" ? "White" : "Black";
  if (board.isCheckmate())
    return first.san + " ends the game. There is no legal reply.";
  if (key === "SAFETY") {
    const attacks = board
      .moves({ verbose: true })
      .filter((x) => x.captured && x.to === first.to)
      .map((x) => x.san);
    return (
      "After " +
      first.san +
      ", " +
      (attacks.length
        ? "the piece on " +
          first.to +
          " can be taken with " +
          attacks.join(" or ") +
          ". Check the recapture before committing."
        : "there is no immediate legal capture on " +
          first.to +
          ". Check what changed on " +
          first.from +
          " too.")
    );
  }
  if (key === "CALCULATE" && moves.length >= 3)
    return (
      "Calculate " +
      first.san +
      " " +
      reply.san +
      " before looking at the next move. In this line " +
      side +
      " continues with " +
      moves[2].san +
      "."
    );
  if (key === "TRADE") {
    const values = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
    const delta = moves
      .slice(0, 4)
      .reduce(
        (v, m) =>
          v +
          (m.color === first.color ? 1 : -1) *
            ((values[m.captured] || 0) +
              (m.promotion ? values[m.promotion] - 1 : 0)),
        0,
      );
    return (
      "After " +
      line.slice(0, 4).join(" ") +
      ", " +
      side +
      "’s material balance changes by " +
      (delta > 0 ? "+" : "") +
      delta +
      " pawn units. Check whether the exchanges are over."
    );
  }
  if (key === "PLAN") {
    const squares = ["d4", "e4", "d5", "e5"].filter((s) =>
      board.attackers(s, first.color).includes(first.to),
    );
    if (squares.length)
      return (
        "After " +
        first.san +
        ", the piece on " +
        first.to +
        " helps control " +
        squares.join(" and ") +
        ". Compare that central influence with the other candidates."
      );
  }
  return reply
    ? "After " +
        first.san +
        ", test " +
        reply.san +
        " first. " +
        (reply.san.endsWith("#")
          ? "That reply is checkmate."
          : reply.san.endsWith("+")
            ? "That reply gives check."
            : reply.captured
              ? "That reply captures on " + reply.to + "."
              : habits[key])
    : habits[key];
}
