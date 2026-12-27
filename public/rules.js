export function repetitions(c, start) {
  if (!c.isThreefoldRepetition()) return 0;
  const key = (fen) => fen.split(" ").slice(0, 4).join(" ");
  const now = key(c.fen());
  return [start, ...c.history({ verbose: true }).map((m) => m.after)].filter(
    (f) => key(f) === now,
  ).length;
}
export function claim(c) {
  return c.isThreefoldRepetition() || c.isDrawByFiftyMoves();
}
export function automatic(c, start) {
  if (c.isCheckmate()) return "Checkmate";
  if (c.isStalemate()) return "Stalemate";
  if (c.isInsufficientMaterial()) return "Insufficient material";
  if (repetitions(c, start) >= 5) return "Fivefold repetition";
  if (+c.fen().split(" ")[4] >= 150) return "75 moves";
  return "";
}
export function canMate(c, side) {
  const pieces = c
    .board()
    .flat()
    .filter((x) => x && x.type !== "k");
  const mine = pieces.filter((x) => x.color === side);
  if (!mine.length || c.isInsufficientMaterial()) return false;
  if (mine.some((x) => "prq".includes(x.type))) return true;
  if (mine.some((x) => x.type === "n")) {
    return (
      mine.length >= 2 || pieces.some((x) => x.color !== side && x.type !== "q")
    );
  }
  const colors = new Set(
    pieces
      .filter((x) => x.type === "b")
      .map((x) => (x.square.charCodeAt(0) + Number(x.square[1])) % 2),
  );
  return colors.size > 1 || pieces.some((x) => "pn".includes(x.type));
}
