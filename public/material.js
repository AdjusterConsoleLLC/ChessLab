const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen" };
const points = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

export function materialRows(game, history) {
  const totals = { w: 0, b: 0 },
    taken = { w: [], b: [] };
  for (const p of game.board().flat()) if (p) totals[p.color] += points[p.type];
  for (const m of history) if (m.captured) taken[m.color].push(m.captured);
  const rows = {};
  for (const side of ["w", "b"]) {
    const opponent = side === "w" ? "black" : "white";
    const lead = totals[side] - totals[side === "w" ? "b" : "w"];
    const captures = taken[side].sort((a, b) => points[a] - points[b]);
    const icons = captures
      .map((p) => '<piece class="' + opponent + " " + names[p] + '"></piece>')
      .join("");
    const label =
      (icons
        ? "Captured " +
          opponent +
          " " +
          captures.map((p) => names[p]).join(", ")
        : "No captures") + (lead > 0 ? ". Ahead by " + lead : "");
    rows[side] =
      !icons && lead <= 0
        ? ""
        : '<div class="captures cg-wrap" role="img" aria-label="' +
          label +
          '" title="' +
          label +
          '">' +
          icons +
          (lead > 0 ? "<strong>+" + lead + "</strong>" : "") +
          "</div>";
  }
  return rows;
}
