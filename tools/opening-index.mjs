import { Chess } from "../public/chess.js";
import fs from "node:fs";
import { lines, load } from "../public/engine.js";
global.fetch = async (f) => ({
  text: () => fs.readFileSync("public/" + f, "utf8"),
});
await load();
const index = {},
  prefix = new Map(),
  id = new Map();
function key(fen) {
  const k = fen.split(" ").slice(0, 4).join(" ");
  if (!id.has(k)) id.set(k, id.size);
  return id.get(k);
}
const root = new Chess().fen();
const paths = lines.map((x) => {
  let fen = root,
    s = "";
  const path = [key(root)];
  for (const m of x.moves) {
    s += " " + m;
    if (!prefix.has(s)) prefix.set(s, new Chess(fen).move(m).after);
    fen = prefix.get(s);
    path.push(key(fen));
  }
  return path;
});
console.log(lines.length, id.size);
fs.writeFileSync(
  "public/positions.json",
  JSON.stringify({ positions: [...id.keys()], paths }),
);
