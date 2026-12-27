import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Chess } from "../public/chess.js";
import { cached } from "../public/workload.js";
import { verified } from "../public/evidence.js";
const root = fs.mkdtempSync(path.join(os.tmpdir(), "chesslab-benchmark-"));
for (const ext of ["js", "wasm"])
  fs.copyFileSync(
    "public/stockfish-19-lite-single." + ext,
    path.join(root, ext === "js" ? "engine.cjs" : "engine.wasm"),
  );
const games = [..."abcde"]
  .flatMap((letter) =>
    fs
      .readFileSync("public/" + letter + ".tsv", "utf8")
      .trim()
      .split(/\r?\n/)
      .slice(1)
      .map((s) =>
        s
          .split("\t")[2]
          .replace(/\d+\. */g, "")
          .split(" "),
      )
      .filter((a) => a.length >= 8)
      .filter((_, i) => i % 11 === 0)
      .slice(0, 20),
  )
  .map((moves) => {
    const c = new Chess();
    return [c.fen(), ...moves.slice(0, 8).map((m) => c.move(m).after)];
  });
if (games.length !== 100) throw Error(games.length);
for (const reuse of [false, true]) {
  const p = spawn(process.execPath, [path.join(root, "engine.cjs")]);
  const stream = createInterface({ input: p.stdout })[Symbol.asyncIterator]();
  let searches = 0;
  async function run(fen) {
    searches++;
    p.stdin.write(
      "setoption name MultiPV value 2\nposition fen " + fen + "\ngo depth 10\n",
    );
    const rows = [];
    while (true) {
      const { value: l } = await stream.next();
      if (l.startsWith("bestmove")) return verified(fen, rows.filter(Boolean));
      const hit = l.match(/multipv (\d+) score (cp|mate) (-?\d+).* pv (.+)/);
      if (hit)
        rows[+hit[1] - 1] = {
          score: +hit[3],
          pv: hit[4].trim().split(" ").slice(0, 8),
        };
    }
  }
  try {
    const search = reuse ? cached(run) : run;
    const start = Date.now();
    for (const game of games)
      for (const fen of game) if (!(await search(fen)).length) throw Error(fen);
    console.log({
      reuse,
      games: games.length,
      searches,
      ms: Date.now() - start,
    });
  } finally {
    p.kill();
  }
}
