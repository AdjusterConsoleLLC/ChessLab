export const dayKey = (when = Date.now()) => new Date(when).toDateString();
export function track(sessions = [], now = Date.now()) {
  const days = Array.from({ length: 14 }, (_, i) => {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    return dayKey(d);
  });
  const recent = sessions.filter((s) => days.includes(dayKey(s.date)));
  const stats = (days) => {
    const rows = recent.filter((s) => days.includes(dayKey(s.date)));
    return {
      count: rows.length,
      first: rows.filter((s) => s.first).length,
      days: new Set(rows.map((s) => dayKey(s.date))).size,
    };
  };
  return {
    today: stats(days.slice(0, 1)),
    week: stats(days.slice(0, 7)),
    previous: stats(days.slice(7)),
  };
}
export function chooseStep(mistakes, weakness, history = [], now = Date.now()) {
  const recent = mistakes
    .slice()
    .sort((a, b) => b.x.date - a.x.date)
    .slice(0, 60);
  const counts = new Map();
  for (const m of recent) {
    const key = weakness(m);
    counts.set(key, (counts.get(key) || 0) + 1 / (1 + (m.streak || 0)));
  }
  const focus =
    [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] || "general tactics";
  const due = mistakes.filter((m) => !m.due || m.due <= now);
  const last = history.slice(-5);
  const correct = last.filter((h) => h.first).length;
  const mode =
    last.length >= 3 && correct <= 1
      ? "Mate in one"
      : last.length === 5 && correct >= 4
        ? "Calculation"
        : focus === "checkmate"
          ? "Mate in one"
          : focus.startsWith("endgame")
            ? "Endgame"
            : focus === "captures" || focus === "forcing checks"
              ? "Tactics"
              : "Adaptive mix";
  const retry = due.find((m) => weakness(m) === focus) || due[0];
  return { focus, mode, retry, due: due.length };
}
