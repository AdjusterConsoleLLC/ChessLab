import { Chess, DEFAULT_POSITION } from "./chess.js";
import { key } from "./academy.js";
import { playable } from "./coaching.js";

export function readPGN(source) {
  if (!source?.trim() || source.length > 350000)
    throw Error("Choose a repertoire PGN under 350,000 characters.");
  const entries = [];
  for (const chunk of source.trim().split(/\r?\n(?=\[Event\s)/)) {
    const p = new Chess();
    p.loadPgn(chunk);
    if (p.getHeaders().FEN && p.getHeaders().FEN !== DEFAULT_POSITION)
      throw Error("Opening lines must start from the standard position.");
    const moves = p.history();
    if (!moves.length || moves.length > 180)
      throw Error("Choose an opening with 1 to 180 plies.");
    const text = chunk
      .replace(/^\s*\[[^\n]*\]\s*$/gm, "")
      .replace(/\{[^}]*\}|;[^\n]*|\$\d+|\d+\.+|[!?]/g, " ");
    const stack = [],
      branches = [];
    let board = new Chess(),
      path = [];
    for (const token of text.match(/\(|\)|[^\s()]+/g) || []) {
      if (token === "(") {
        if (!path.length || stack.length > 15) throw Error("Invalid variation");
        stack.push({ board, path });
        path = path.slice(0, -1);
        board = new Chess();
        for (const move of path) board.move(move);
      } else if (token === ")") {
        if (!stack.length || !path.length) throw Error("Invalid variation");
        branches.push(path);
        ({ board, path } = stack.pop());
      } else if (!["*", "1-0", "0-1", "1/2-1/2", "..."].includes(token)) {
        path.push(board.move(token).san);
        if (path.length > 180) throw Error("Line too long");
      }
    }
    if (stack.length || moves.join(" ") !== path.join(" "))
      throw Error("Check PGN variations.");
    const label = p.getHeaders().Event;
    entries.push({
      source: chunk.trim(),
      name: label && label !== "?" ? label : "My line",
      moves,
      branches,
    });
  }
  return entries;
}
export function makePGN(moves, note) {
  const p = new Chess();
  p.header("Event", "ChessLab repertoire");
  for (const m of moves) p.move(m);
  if (note) p.setComment(note.replace(/[{}]/g, ""));
  return p.pgn();
}
export function customLines(entries = []) {
  return entries.flatMap((e) =>
    [e.moves, ...e.branches].map((moves, i) => ({
      moves,
      name: e.name + (i ? " · variation " + i : ""),
      custom: true,
    })),
  );
}
export function exportPGN(entries, bookmarks) {
  return [
    ...entries.map((x) => x.source),
    ...bookmarks.map((x) => makePGN(x.moves, x.name)),
  ].join("\n\n");
}
export function route(moves, limit = 180) {
  const p = new Chess(),
    path = [key(p.fen())];
  for (const m of moves.slice(0, limit)) path.push(key(p.move(m).after));
  return path;
}
export function tree(positions, paths, lines) {
  const graph = new Map();
  function edges(key) {
    if (!graph.has(key)) graph.set(key, new Map());
    return graph.get(key);
  }
  for (const [i, path] of paths.entries()) {
    for (let j = 0; j < path.length - 1; j++) {
      const moves = edges(positions[path[j]]),
        san = lines[i].moves[j];
      if (!moves.has(san)) moves.set(san, { count: 0, line: i, offset: j });
      moves.get(san).count++;
    }
  }
  return graph;
}
export function savedTree(lines) {
  const saved = new Map();
  for (const line of lines) {
    const path = route(line.moves);
    for (const [i, san] of line.moves.entries()) {
      if (!saved.has(path[i])) saved.set(path[i], new Map());
      saved.get(path[i]).set(san, line.moves.slice(i));
    }
  }
  return saved;
}
export function departure(path, moves, saved, side) {
  for (let i = 0; i < Math.min(path.length, moves.length); i++) {
    const options = saved.get(path[i]);
    if (
      options?.size &&
      !options.has(moves[i]) &&
      (!side || path[i].split(" ")[1] === side)
    )
      return { i, played: moves[i], expected: [...options.keys()] };
  }
}
export function branchStats(records, k) {
  const stats = new Map();
  for (const [x, path] of records) {
    if (!playable(x)) continue;
    const i = path.indexOf(k);
    if (i < 0 || !x.moves[i]) continue;
    const san = x.moves[i],
      s = stats.get(san) || { wins: 0, draws: 0, losses: 0, total: 0 };
    s.total++;
    if (x.result === "1/2-1/2") s.draws++;
    else if (x.result === (x.me === "w" ? "1-0" : "0-1")) s.wins++;
    else s.losses++;
    stats.set(san, s);
  }
  return stats;
}
