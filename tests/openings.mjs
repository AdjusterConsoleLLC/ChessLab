import { Chess } from "../public/chess.js";
import { load, lines, book } from "../public/engine.js";
import fs from "node:fs";
import assert from "node:assert/strict";
global.fetch = async (f) => ({
  text: () => fs.readFileSync("public/" + f, "utf8"),
});
await load();
const positions = new Set(),
  seen = new Set();
assert(lines.length > 10000);
for (const x of lines) {
  const c = new Chess();
  for (const san of x.moves) c.move(san);
  const fen = c.fen().split(" ").slice(0, 4).join(" "),
    key = x.moves.join(" ");
  if (x.kind === "Named") positions.add(fen);
  else {
    assert(!seen.has(key));
    if (x.kind === "Transpositions")
      assert(positions.has(fen) && book.has(key));
    else assert(!book.has(key));
  }
  seen.add(key);
}
console.log(lines.length, "opening lines passed");
