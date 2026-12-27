let context, source, request, pending, fallback;
export let speaking = false;
function playback(active) {
  if (speaking === active) return;
  speaking = active;
  window.dispatchEvent(new Event("coachplayback"));
}
export function unlockVoice() {
  context ??= new AudioContext();
  if (context.state === "suspended") context.resume();
}
export function stopVoice() {
  clearTimeout(pending);
  request?.abort();
  request = null;
  source?.stop();
  source = null;
  if (fallback) window.speechSynthesis.cancel();
  fallback = null;
  playback(false);
}
window.addEventListener("pagehide", stopVoice);

const pieces = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight" };
const square = (file, rank) =>
  (file === "a" ? "ay" : file.toUpperCase()) + " " + rank;
export function spokenChess(text) {
  return text
    .replace(
      /\bO-O(-O)?([+#])?/g,
      (_, long, end) =>
        "castles " +
        (long ? "queenside" : "kingside") +
        (end === "#" ? ", checkmate" : end ? ", check" : ""),
    )
    .replace(
      /\b([KQRBN])?([a-h]?[1-8]?)(x?)([a-h])([1-8])(?:=([QRBN]))?([+#])?(?!\w)/g,
      (_, piece, from, capture, file, rank, promotion, end) => {
        const name = pieces[piece] || "";
        const origin = from
          ? " from " + from.toUpperCase().split("").join(" ")
          : "";
        return (
          (name || origin
            ? (name || "pawn") + origin + (capture ? " takes on " : " to ")
            : "") +
          square(file, rank) +
          (promotion ? ", promotes to " + pieces[promotion] : "") +
          (end === "#" ? ", checkmate" : end ? ", check" : "")
        );
      },
    );
}

export function speak(
  text,
  notify,
  voice = "lessac",
  speed = 1,
  preview = false,
) {
  stopVoice();
  const words = spokenChess(text);
  const controller = (request = new AbortController());
  playback(true);
  const ended = () => {
    if (request === controller) playback(false);
  };
  pending = setTimeout(async () => {
    try {
      const res = await fetch("/api/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: words, voice, speed }),
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(20000),
        ]),
      });
      if (!res.ok) throw Error();
      if (controller.signal.aborted) return;
      unlockVoice();
      const audio = await context.decodeAudioData(await res.arrayBuffer());
      if (controller.signal.aborted) return;
      if (context.state !== "running") {
        ended();
        return notify("Click Replay to start coach audio.");
      }
      source = context.createBufferSource();
      source.buffer = audio;
      source.connect(context.destination);
      source.onended = ended;
      source.start();
    } catch {
      if (controller.signal.aborted) return;
      if (preview) {
        ended();
        return notify("Preview unavailable. Check the local voice service.");
      }
      const local = window.speechSynthesis
        ?.getVoices()
        .find((v) => v.localService && v.lang.startsWith("en"));
      if (!local) {
        ended();
        return notify("Coach audio unavailable. Restart the ChessLab server.");
      }
      fallback = new SpeechSynthesisUtterance(words);
      fallback.voice = local;
      fallback.rate = speed;
      fallback.onend = ended;
      fallback.onerror = ended;
      window.speechSynthesis.speak(fallback);
    }
  }, 260);
}
