// Resolve a whole command against the legal moves, never a substring of a question.
const pieces = {
  pawn: "p",
  knight: "n",
  night: "n",
  bishop: "b",
  rook: "r",
  queen: "q",
  king: "k",
};
const ranks = {
  one: 1,
  won: 1,
  two: 2,
  too: 2,
  three: 3,
  tree: 3,
  four: 4,
  for: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  ate: 8,
};
const files = {
  ay: "a",
  bee: "b",
  be: "b",
  see: "c",
  sea: "c",
  dee: "d",
  ee: "e",
  ef: "f",
  eff: "f",
  gee: "g",
  aitch: "h",
  alpha: "a",
  bravo: "b",
  charlie: "c",
  delta: "d",
  echo: "e",
  foxtrot: "f",
  golf: "g",
  hotel: "h",
};
export function spokenMove(board, phrase) {
  if (phrase.includes("?")) return null;
  let text = phrase
    .toLowerCase()
    .trim()
    .replace(/[.,!]/g, "")
    .replace(/[-\s]+/g, " ")
    .replace(/^please /, "")
    .replace(/ please$/, "")
    .replace(/^(?:play|move)(?: my| the)? /, "")
    .replace(/\b(?:two|too) (?=[a-h]\b|[a-h]\d)/g, "to ")
    .split(" ")
    .map((w) =>
      Object.hasOwn(ranks, w)
        ? ranks[w]
        : Object.hasOwn(files, w)
          ? files[w]
          : w,
    )
    .join(" ")
    .replace(/\b([a-h]) ([1-8])\b/g, "$1$2");
  const castle = text.match(
    /^(?:castle|castles|castling)(?: (?:on )?(?:the )?(king ?side|queen ?side|short|long))?$/,
  );
  const m = text.match(
    /^(?:(pawn|knight|night|bishop|rook|queen|king) )?(?:(?:from )?([a-h][1-8]) )?(?:(to|takes|captures|take|capture)(?: on)? )?([a-h][1-8])(?: (?:and )?(?:promote(?:s)? (?:to )?|to )(?:a )?(queen|rook|bishop|knight|night))?$/,
  );
  if (!castle && !m) return null;
  const legal = board.moves({ verbose: true });
  let options;
  if (castle) {
    options = legal.filter((x) =>
      castle[1]
        ? /queen|long/.test(castle[1])
          ? x.isQueensideCastle()
          : x.isKingsideCastle()
        : x.isKingsideCastle() || x.isQueensideCastle(),
    );
    if (options.length > 1)
      return { error: "Say castle kingside or castle queenside." };
  } else {
    const [, name, from, verb, to, promotion] = m;
    const piece = name ? pieces[name] : from ? null : "p";
    options = legal.filter(
      (x) =>
        x.to === to &&
        (!piece || x.piece === piece) &&
        (!from || x.from === from) &&
        (!verb || verb === "to" || x.captured) &&
        (!promotion || x.promotion === pieces[promotion]),
    );
    if (options.length && !promotion && options.some((x) => x.promotion))
      return {
        error:
          "Include your promotion piece. For example, pawn to " +
          to +
          ", promote to queen.",
      };
  }
  if (!options.length)
    return { error: "That move isn't legal here. Please try again." };
  if (options.length > 1)
    return {
      error:
        "Which piece? Say the starting square, for example " +
        options[0].from +
        " to " +
        options[0].to +
        ".",
    };
  return { move: options[0] };
}
