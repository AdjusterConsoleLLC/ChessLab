import { Chess } from "./chess.js";
// Only the mover can supply an unacknowledged last move. Never rewind or
// replace an acknowledged move, even if the peer has a longer game.
export function reconcile(game, peer) {
  const n = game.moves.length;
  if (
    !peer ||
    peer.session !== game.session ||
    peer.side !== (game.me === "w" ? "b" : "w") ||
    peer.time !== game.time ||
    !Array.isArray(peer.moves) ||
    Math.abs(peer.moves.length - n) > 1
  )
    return null;
  const length = Math.min(n, peer.moves.length);
  for (let i = 0; i < length; i++)
    if (game.moves[i] !== peer.moves[i]) return null;
  const moves = n >= peer.moves.length ? game.moves : peer.moves;
  const p = new Chess(game.start);
  for (let i = 0; i < moves.length; i++) {
    if (i === length && p.turn() !== (n > length ? game.me : peer.side))
      return null;
    const san = moves[i];
    if (typeof san !== "string" || san.length > 14) return null;
    try {
      if (p.move(san, { strict: true }).san !== san) return null;
    } catch {
      return null;
    }
  }
  const clock = {};
  for (const side of ["w", "b"]) {
    const a = game.clock[side],
      b = peer.clock?.[side];
    if (!Number.isFinite(b) || b < 0 || !Number.isFinite(a) || a < 0)
      return null;
    if (n === peer.moves.length) clock[side] = Math.min(a, b);
    else {
      const ahead = n > length ? a : b,
        behind = n > length ? b : a;
      const max = game.time.includes("day")
        ? parseFloat(game.time) * 86400
        : behind + Number(game.time.split("+")[1] || 0);
      if (ahead > max + 1) return null;
      clock[side] = ahead;
    }
  }
  return { moves: [...moves], clock };
}
