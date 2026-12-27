import { Chess } from "./chess.js";
export const schools = {
  "Pawn races": [
    "Count both promotion races. A pawn that promotes with check can gain a decisive tempo.",
    "6k1/8/8/P6p/8/8/8/1K6",
    "6k1/8/8/1P6/7p/8/8/1K6",
    "7k/8/8/2P5/6p1/8/8/K7",
  ],
  "Bishop vs knight": [
    "Check whether the knight can blockade the passed pawn. Look for bishop moves that cover both the promotion route and the knight.",
    "7k/8/1P6/3n4/8/8/6B1/1K6",
    "7k/8/1P6/3n4/8/8/8/1K3B2",
    "7k/8/2P5/4n3/8/8/8/1K3B2",
  ],
  "Finish the mate": [
    "Find mate in one. Use your king to cover escape squares before delivering the final check.",
    "7k/8/6K1/8/8/8/8/R7",
    "k7/8/1K6/8/8/8/8/7R",
    "7k/8/5KQ1/8/8/8/8/8",
  ],
  Opposition: [
    "Bring the kings face to face with one square between them. Make the defending king give way, then outflank it before pushing.",
    "8/4k3/8/8/3K4/4P3/8/8",
    "8/3k4/8/8/4K3/3P4/8/8",
    "8/8/3k4/8/8/2K5/3P4/8",
  ],
  "Key squares": [
    "For a central pawn on its own half, aim two ranks ahead of the pawn on its file or a neighboring file. Get the king there before advancing.",
    "8/6k1/8/8/3K4/3P4/8/8",
    "8/1k6/8/8/4K3/4P3/8/8",
    "8/8/6k1/8/8/2K5/2P5/8",
  ],
  Lucena: [
    "The defending king is cut off. Bring the rook to the fourth rank, lead your king out and use the rook as a shield against checks. Other winning moves also count.",
    "1K6/1P2k3/8/8/8/8/r7/3R4",
    "2K5/2P2k2/8/8/8/8/1r6/4R3",
    "3K4/3P2k1/8/8/8/8/2r5/5R2",
  ],
  Philidor: [
    "Defend with your king in front of the pawn. Keep the enemy king off its sixth rank with your rook. Once the pawn advances to that rank, switch to checks from behind.",
    "4k3/8/r7/3KP3/8/8/8/7R",
    "3k4/8/7r/3PK3/8/8/8/R7",
    "2k5/8/7r/2PK4/8/8/8/R7",
  ],
};
export function ending(name, side, variant) {
  const [tip, ...boards] = schools[name];
  const original = name === "Philidor" ? "b" : "w";
  let rows = boards[variant % boards.length].split("/");
  if (side !== original) rows.reverse();
  if (variant >= boards.length)
    rows = rows.map((r) => [...r].reverse().join(""));
  let layout = rows.join("/");
  if (side !== original)
    layout = layout.replace(/[a-zA-Z]/g, (x) =>
      x === x.toUpperCase() ? x.toLowerCase() : x.toUpperCase(),
    );
  return { tip, fen: new Chess(layout + " " + side + " - - 0 1").fen() };
}
export function solutions(board, answer) {
  const categories = { win: "loss", draw: "draw", loss: "win" };
  if (!categories[answer.category]) return [];
  const legal = new Set(board.moves());
  return answer.moves
    .filter(
      (m) => legal.has(m.san) && m.category === categories[answer.category],
    )
    .map((m) => m.san);
}
