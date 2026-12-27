export const playable = (x) =>
  !!x.id &&
  ["1-0", "0-1", "1/2-1/2"].includes(x.result) &&
  ["w", "b"].includes(x.me) &&
  Number.isFinite(x.date) &&
  x.moves?.length > 0;
export function gameSource(x) {
  return x.bot != null ? "Bots" : x.opponent ? "ChessLab PvP" : "Imports";
}
export function shiftDay(t, n) {
  const d = new Date(t);
  d.setDate(d.getDate() + n);
  return +d;
}
export function monday(t) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return shiftDay(+d, -((d.getDay() + 6) % 7));
}
export const percent = (a, b) => (b ? Math.round((a * 100) / b) : null);
export function pattern(r, next) {
  if (r.best.includes("#")) return "Missed mates";
  if (next?.best?.includes("#")) return "Mate threats allowed";
  if (r.best.includes("+")) return "Missed checks";
  if (r.best.includes("x")) return "Missed captures";
  return ["Opening", "Middlegame", "Endgame"].includes(r.phase)
    ? r.phase + " decisions"
    : "Quiet moves";
}
export const tips = {
  "Missed mates":
    "Look at every check first. For each one, test king escapes, captures and blocks.",
  "Mate threats allowed":
    "Before committing to a move, imagine your opponent has the turn. Check every way they can attack your king.",
  "Missed checks":
    "List your checks and calculate the strongest reply to each before comparing quiet moves.",
  "Missed captures":
    "Scan loose pieces and count attackers and defenders before trading. Calculate the final recapture.",
  "Opening decisions":
    "Compare your first costly deviation with the engine line. Look for development, central control and king safety.",
  "Middlegame decisions":
    "Identify the opponent’s threat, then compare two candidate moves before playing.",
  "Endgame decisions":
    "Calculate both sides’ pawn races and test king activity before pushing a pawn.",
  "Quiet moves":
    "Identify your least active piece and look for a safe improving move.",
};
export function pace(list) {
  const quick = [],
    slower = [];
  for (const x of list) {
    if (!x.time || x.time === "Unlimited" || x.time.includes("day")) continue;
    for (const [i, r] of (x.report || []).entries()) {
      const t = x.elapsed?.[i];
      if (
        i < (x.base || 0) ||
        r?.side !== x.me ||
        !Number.isFinite(t) ||
        t < 0 ||
        !Number.isFinite(r.loss) ||
        /Book|Forced/.test(r.tag)
      )
        continue;
      (t < 2 ? quick : slower).push({ x, i, r });
    }
  }
  const mistakes = (a) =>
    a.filter((z) => z.r.loss >= 5).sort((a, b) => b.r.loss - a.r.loss);
  const cases = mistakes(quick),
    other = mistakes(slower);
  const summary =
    quick.length + slower.length
      ? "Errors on moves under 2 seconds · " +
        cases.length +
        "/" +
        quick.length +
        ". At least 2 seconds · " +
        other.length +
        "/" +
        slower.length +
        "." +
        (quick.length >= 10 &&
        slower.length >= 10 &&
        cases.length * slower.length > other.length * quick.length
          ? " In slower games, pause to check the opponent’s threat before playing a quick reply."
          : "")
      : "";
  return { summary, cases, name: "Quick move errors" };
}
export function summarizeGames(
  games,
  sessions = [],
  from = -Infinity,
  to = Infinity,
) {
  const list = games.filter(
    (x) => playable(x) && x.date >= from && x.date < to,
  );
  const themes = new Map(),
    phases = new Map();
  let wins = 0,
    draws = 0,
    sum = 0,
    positions = 0,
    errors = 0,
    blunders = 0,
    reviewed = 0;
  for (const x of list) {
    if (x.result === "1/2-1/2") draws++;
    else if (x.result === (x.me === "w" ? "1-0" : "0-1")) wins++;
    let analyzed = false;
    for (const [i, r] of (x.report || []).entries()) {
      if (
        i < (x.base || 0) ||
        r?.side !== x.me ||
        !Number.isFinite(r.loss) ||
        !Number.isFinite(r.acc) ||
        typeof r.best !== "string"
      )
        continue;
      analyzed = true;
      positions++;
      sum += r.acc;
      const phase = r.phase || "Other",
        group = phases.get(phase) || { count: 0, losses: 0, acc: 0 };
      group.count++;
      group.acc += r.acc;
      phases.set(phase, group);
      if (r.loss < 5) continue;
      errors++;
      group.losses++;
      if (r.loss >= 21) blunders++;
      const name = pattern(r, x.report[i + 1]);
      const theme = themes.get(name) || {
        name,
        ids: new Set(),
        cases: [],
        cost: 0,
      };
      theme.ids.add(x.id);
      theme.cases.push({ x, i, r });
      theme.cost += r.loss;
      themes.set(name, theme);
    }
    if (analyzed) reviewed++;
  }
  const drills = sessions.filter((d) => d.date >= from && d.date < to);
  const ranked = [...themes.values()]
    .map((t) => {
      t.cases.sort((a, b) => b.r.loss - a.r.loss);
      return { ...t, count: t.ids.size };
    })
    .sort((a, b) => b.count - a.count || b.cost - a.cost);
  return {
    list,
    wins,
    draws,
    losses: list.length - wins - draws,
    total: list.length,
    reviewed,
    positions,
    errors,
    blunders,
    score: percent(wins + draws / 2, list.length),
    accuracy: positions ? Math.round(sum / positions) : null,
    rate: percent(errors, positions),
    ranked,
    phases,
    drills: drills.length,
    clean: drills.filter((s) => s.first).length,
  };
}
export function history(games, range, now = Date.now()) {
  const week = monday(now),
    today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const month = (i) => +new Date(today.getFullYear(), today.getMonth() + i, 1);
  const oldest = games.reduce((t, x) => Math.min(t, x.date), week);
  const size =
    range === "All time"
      ? Math.max(1, Math.ceil(((week - monday(oldest)) / 604800000 + 1) / 12))
      : 1;
  const monthly = range === "12 months";
  const n = range === "4 weeks" ? 4 : 12;
  const edge = (i) =>
    monthly ? month(i) : shiftDay(week, 7 * size * (i + 1) - 7 * (size - 1));
  const buckets = Array.from({ length: n }, (_, j) => {
    const i = j - n + 1,
      from = monthly ? month(i) : shiftDay(week, 7 + 7 * size * (i - 1)),
      to = Math.min(now + 1, monthly ? month(i + 1) : edge(i));
    return { from, to, ...summarizeGames(games, [], from, to) };
  });
  return { buckets, now: summarizeGames(games, [], buckets[0].from, now + 1) };
}
export function weekly(games, sessions, offset = 0, now = Date.now()) {
  const from = shiftDay(monday(now), -7 * offset),
    to = offset ? shiftDay(from, 7) : now + 1;
  const prior = shiftDay(from, -7);
  return {
    from,
    to,
    current: summarizeGames(games, sessions, from, to),
    previous: summarizeGames(games, sessions, prior, shiftDay(to, -7)),
  };
}
export function goal(s) {
  if (!s.total)
    return "Play a game or import your history to get a starting point.";
  if (!s.reviewed)
    return "Review up to five games to see which decisions cost you the most.";
  const t = s.ranked[0];
  if (!t)
    return "No losses of five evaluation points or more in the reviewed moves. Try a calculation drill.";
  return (
    (t.count > 1
      ? t.name +
        " occurred in " +
        t.count +
        " of " +
        s.reviewed +
        " reviewed games. "
      : "One game to revisit · " + t.name + ". ") + tips[t.name]
  );
}
