// Local descriptive heuristics. Never used for rating or enforcement.
export function decisions(
  game,
  scan = game.fairScan?.rows || game.report || [],
) {
  const rows = [];
  for (let i = 0; i < game.moves.length; i++) {
    const side = i % 2 ? "b" : "w";
    if (side === game.me) continue;
    const r = scan[i],
      san = game.moves[i];
    const excluded =
      r?.skip || (/Book|Forced/.test(r?.tag) ? r.tag.split(" ").pop() : null);
    const time = game.elapsed?.[i];
    rows.push({
      i,
      san,
      excluded,
      best: r?.best,
      alt: r?.alt,
      gap: r?.gap,
      hit: !!r?.best && san === r.best,
      phase: r?.phase,
      seconds:
        Number.isFinite(time) &&
        time >= 0 &&
        !game.time.includes("day") &&
        !game.interrupted?.includes(i)
          ? time
          : null,
    });
  }
  return rows;
}
export function summarize(rows) {
  const eligible = rows.filter((r) => r.best && !r.excluded);
  const critical = eligible.filter((r) => r.gap >= 100);
  const times = eligible
    .map((r) => r.seconds)
    .filter((t) => t != null && t >= 0.5)
    .sort((a, b) => a - b);
  const median = times[Math.floor(times.length / 2)];
  const near = times.filter((t) => Math.abs(t - median) <= 0.5).length;
  const hits = (a) => a.filter((r) => r.hit).length;
  let run = 0,
    longest = 0;
  for (const r of eligible) {
    run = r.hit ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  const flags = [];
  if (eligible.length >= 20 && hits(eligible) / eligible.length >= 0.9)
    flags.push("At least 90% first choices over 20 or more decisions");
  if (critical.length >= 8 && hits(critical) === critical.length)
    flags.push("First choice on every measured large-gap decision (8 or more)");
  if (times.length >= 15 && median >= 2 && near / times.length >= 0.85)
    flags.push(
      "At least 85% of measured times within half a second of the median",
    );
  return {
    total: eligible.length,
    hits: hits(eligible),
    critical: critical.length,
    strong: hits(critical),
    timed: times.length,
    median,
    near,
    longest,
    flags,
    excluded: rows.filter((r) => r.excluded).length,
  };
}
