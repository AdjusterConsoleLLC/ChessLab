export function budget(mode, cores, ram) {
  if (mode === "Eco") return 0.25;
  if (mode === "Balanced") return 0.6;
  if (mode === "Fast") return 1;
  return cores <= 2 || ram <= 4 ? 0.25 : cores <= 6 || ram <= 8 ? 0.6 : 1;
}
export function cached(search, limit = 1024) {
  const map = new Map();
  return async (fen, active = () => true, duty = 1) => {
    if (!active()) return [];
    if (map.has(fen)) return map.get(fen);
    const start = performance.now();
    const rows = await search(fen, 10, 2);
    if (!rows?.length) throw Error("No verified engine result");
    if (map.size >= limit) map.delete(map.keys().next().value);
    map.set(fen, rows);
    const until =
      performance.now() + (performance.now() - start) * (1 / duty - 1);
    while (active() && performance.now() < until)
      await new Promise((r) =>
        setTimeout(r, Math.min(125, until - performance.now())),
      );
    return rows;
  };
}
export function duration(ms) {
  const seconds = Math.ceil(ms / 1000);
  return seconds < 60
    ? seconds + "s"
    : seconds < 3600
      ? Math.ceil(seconds / 60) + " min"
      : (seconds / 3600).toFixed(1) + " h";
}
