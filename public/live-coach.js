import { Chess } from "./chess.js";
// Bot games only. A dedicated Stockfish queue keeps coaching independent of playing strength.
export function createLiveCoach({
  cfg,
  save,
  readNote,
  stopVoice,
  voicePicker,
  arrow,
  estimate,
  esc,
  grade,
  idea,
  engine,
  score,
}) {
  const element = document.createElement("section");
  element.id = "liveCoach";
  element.className = "stack";
  element.innerHTML = `<div class="row"><h3 class="grow">Live coach</h3>
 <button class="tiny" id="liveRead">Read aloud</button>
 <button title="Coach voice" class="flat" id="liveVoice"><i data-lucide="sliders-horizontal"></i></button></div>
 <div id="liveFeedback" aria-live="polite"></div>
 <div id="liveChoices"></div>
 <div class="stack" id="liveChat">
 <div id="liveLog" role="log"></div>
 <form class="row"><input id="liveQuestion" maxlength="500" aria-label="Ask the live coach" placeholder="Ask about this position…"><button type="submit" class="tiny">Ask</button></form>
 <div class="row wrap"><button class="tiny" id="liveWhy">Why my move?</button><button class="tiny" id="livePlan">What's the plan?</button></div>
 <small id="liveStatus"></small></div>`;
  const el = (id) => element.querySelector("#" + id),
    search = engine(),
    cache = new Map();
  let current,
    disposed = false,
    request,
    thread = [],
    lastSpoken = "",
    lastAdvice = "";
  const feedback = el("liveFeedback"),
    choices = el("liveChoices"),
    log = el("liveLog"),
    input = el("liveQuestion");
  function lines(fen) {
    if (!cache.has(fen)) {
      if (cache.size > 32) cache.delete(cache.keys().next().value);
      cache.set(fen, search(fen, 11, 3));
    }
    return cache.get(fen);
  }
  function voiceButton() {
    el("liveRead").classList.toggle("active", !!cfg.botRead);
    el("liveRead").textContent = cfg.botRead ? "Voice on" : "Read aloud";
  }
  voiceButton();
  function say(text) {
    if (cfg.botRead && !cfg.silent && text && !disposed) readNote(text);
  }
  el("liveRead").onclick = () => {
    cfg.botRead = !cfg.botRead;
    save();
    voiceButton();
    if (!cfg.botRead) stopVoice();
    else if (cfg.silent)
      el("liveStatus").textContent = "Unmute sound to hear the coach.";
    else say(lastAdvice);
  };
  el("liveVoice").onclick = voicePicker;
  function showThread() {
    log.innerHTML = thread
      .map(
        ({ q, a, label }) =>
          "<div><small>" +
          esc(label) +
          "</small><b>" +
          esc(q) +
          "</b><p>" +
          esc(a || "Thinking…") +
          "</p></div>",
      )
      .join("");
    log.scrollTop = log.scrollHeight;
  }
  function reasoning(fen, line) {
    const m = line[0],
      reply = line[1];
    let text = idea(fen, m);
    if (reply && !m.endsWith("#")) text += " A likely reply is " + reply + ".";
    return text;
  }
  async function assess(s) {
    if (s.mine) {
      const m = s.mine;
      const [before, after] = await Promise.all([
        lines(m.before),
        lines(m.after),
      ]);
      if (disposed || s !== current) return;
      if (before.length && after.length) {
        const r = grade(
          before,
          after[0].score,
          m,
          s.moves.slice(0, s.index + 1),
        );
        const weak = r.loss >= 5 && r.best !== m.san;
        s.previous = {
          fen: m.before,
          best: r.best,
          line: r.line,
          reply: after[0].line,
        };
        const punish = after[0].line[0],
          played = s.moves[s.index + 1];
        let text = idea(m.before, m.san);
        if (weak) {
          const reply =
            played && played !== punish
              ? "The bot played " +
                played +
                ", but it could have played " +
                punish +
                "."
              : (played ? "The bot replied with " : "This allows ") +
                punish +
                ".";
          const afterMove = new Chess(m.after);
          const response = afterMove.move(punish);
          const hanging =
            response.captured &&
            response.to === m.to &&
            !afterMove
              .moves({ verbose: true })
              .some((move) => move.to === response.to);
          if (hanging)
            s.lesson =
              "Before moving a piece, scan its destination for enemy attacks. Here, after " +
              punish +
              ", you have no immediate recapture on " +
              response.to +
              ".";
          const risk =
            response.captured && response.to === m.to
              ? "Your " +
                { q: "queen", r: "rook", b: "bishop", n: "knight", p: "pawn" }[
                  response.captured
                ] +
                " on " +
                response.to +
                (played === punish ? " was taken." : " can be taken.") +
                (hanging ? " You cannot immediately recapture." : "")
              : idea(m.after, punish);
          text =
            reply +
            " " +
            risk +
            " Instead of " +
            m.san +
            ", try " +
            r.best +
            ". " +
            idea(m.before, r.best);
          if (after[0].line.length >= 3 && !punish.endsWith("#"))
            text +=
              " After " +
              m.san +
              ", one possible line is " +
              after[0].line.slice(0, 4).join(" ") +
              ".";
        }
        s.feedback = m.san + " · " + r.tag + ". " + text;
        feedback.className = weak ? "warning" : "";
        feedback.innerHTML =
          "<b>" + esc(m.san + " · " + r.tag) + "</b><p>" + esc(text) + "</p>";
        if (weak)
          feedback.innerHTML +=
            "<small>Evaluation for you: " +
            score(before[0].score) +
            " → " +
            score(-after[0].score) +
            "</small>";
        if (weak && lastSpoken !== m.after) {
          lastSpoken = m.after;
          say(m.san + ". " + r.tag.split(" ").slice(1).join(" ") + ". " + text);
        }
      }
    }
    if (!s.myTurn) return;
    const results = await lines(s.fen);
    if (disposed || s !== current || !results.length) return;
    s.options = results;
    s.next = results
      .map(
        (x, i) =>
          (i ? "Alternative" : "Best") +
          " " +
          x.line[0] +
          ". " +
          reasoning(s.fen, x.line),
      )
      .join("\n");
    choices.innerHTML =
      '<div class="row end"><b>Suggested moves</b><small>Stockfish · depth 11</small></div>' +
      results
        .map(
          (x, i) =>
            '<div class="candidate"><button class="tiny ' +
            (i ? "" : "active") +
            '" title="Show ' +
            esc(x.line[0]) +
            ' on board">' +
            esc(x.line[0]) +
            "</button><span>" +
            esc(idea(s.fen, x.line[0])) +
            "</span><small>" +
            score(x.score) +
            "</small></div>",
        )
        .join("");
    choices.querySelectorAll("button").forEach(
      (b, i) =>
        (b.onclick = () => {
          if (s === current) arrow(results[i].pv[0]);
        }),
    );
    lastAdvice =
      "Consider " + results[0].line[0] + ". " + idea(s.fen, results[0].line[0]);
    if (!s.mine || s.mine.after !== lastSpoken) say(lastAdvice);
    el("liveWhy").disabled = !s.mine;
  }
  function update(board, game, paused) {
    const fen = board.fen();
    el("liveStatus").textContent =
      (paused
        ? "Clock paused. "
        : game.time === "Unlimited"
          ? ""
          : "Pause to chat without using clock time. ") +
      "Local AI can make mistakes.";
    if (current?.fen === fen && current.moves.length === game.moves.length)
      return;
    const moves = board.history({ verbose: true });
    const index = moves.findLastIndex(
      (m, i) => i >= (game.base || 0) && m.color === game.me,
    );
    if (current && game.moves.length < current.moves.length) {
      request?.abort();
      thread = [];
      showThread();
      lastSpoken = "";
      stopVoice();
    }
    if (board.turn() !== game.me) stopVoice();
    const s = (current = {
      fen,
      moves: game.moves.slice(),
      index,
      mine: moves[index],
      myTurn: board.turn() === game.me,
      me: game.me,
    });
    feedback.hidden = !s.mine;
    feedback.textContent = s.mine ? "Checking " + s.mine.san + "…" : "";
    choices.textContent = s.myTurn
      ? "Finding candidate moves…"
      : "Waiting for the bot’s reply…";
    lastAdvice = "";
    el("liveWhy").disabled = !s.mine;
    s.ready = assess(s).catch(() => {
      if (s === current)
        choices.textContent = "Could not evaluate this position.";
    });
  }
  async function ask(question, mode, speechSignal) {
    const s = current,
      q = question.trim();
    if (!q || request || disposed)
      return "Please wait for the previous answer.";
    const controller = (request = new AbortController());
    const past =
      !!s.mine &&
      (mode === "past" ||
        (!mode &&
          (/\b(last move|just played|was|did|mistake|blunder|wrong|instead|should have|bad move)\b/i.test(
            q,
          ) ||
            (thread.at(-1)?.past &&
              thread.at(-1)?.fen === s.fen &&
              !/\b(now|next|plan|threatening)\b/i.test(q)))));
    const item = {
      q,
      past,
      fen: s.fen,
      label: s.moves.length
        ? "After " + s.moves.at(-1) + " · ply " + s.moves.length
        : "Starting position",
    };
    const prior = thread
      .filter((t) => t.past === past && t.fen === s.fen)
      .slice(-4)
      .map((t) => t.label + " | Player: " + t.q + " | Coach: " + t.a)
      .join("\n");
    thread.push(item);
    showThread();
    input.value = "";
    const submit = element.querySelector("form button");
    submit.disabled = true;
    try {
      await s.ready;
      if (disposed || !thread.includes(item)) return;
      const previous = past && s.previous;
      const fen = previous ? previous.fen : s.fen;
      const board = new Chess(fen);
      const findings = previous
        ? "Evaluate ONLY the player's last move from the position before it was played. " +
          s.feedback +
          " Stockfish preferred " +
          previous.best +
          " at that time. Alternative line: " +
          previous.line.slice(0, 4).join(" ")
        : s.next || "Bot to move. Do not recommend a player move yet.";
      let alternative = "";
      const mentioned =
        q.match(
          /\b(?:[KQRBN]?[a-h]?[1-8]?x?[a-h][1-8](?:=[QRBN])?|O-O(?:-O)?)[+#]?/g,
        ) || [];
      if (mentioned.length === 1 && (previous || s.myTurn)) {
        const san = mentioned[0],
          move = board
            .moves({ verbose: true })
            .find(
              (m) => m.san.replace(/[+#]$/, "") === san.replace(/[+#]$/, ""),
            );
        if (move) {
          const next = new Chess(move.after);
          const replies = next.isGameOver() ? [] : await lines(move.after);
          if (disposed || controller.signal.aborted) return;
          const line = [move.san, ...(replies[0]?.line || [])];
          alternative =
            "For the requested move " +
            move.san +
            ": " +
            idea(fen, move.san) +
            " Engine line: " +
            line.slice(0, 5).join(" ") +
            (replies.length
              ? ". Evaluation for player: " + score(-replies[0].score) + "."
              : "");
        }
      }
      const fact =
        alternative ||
        (previous
          ? prior && /instead|better|alternative/i.test(q)
            ? "Before " +
              s.mine.san +
              ", Stockfish preferred " +
              previous.best +
              ". " +
              idea(fen, previous.best) +
              " Example: " +
              previous.line.slice(0, 4).join(" ") +
              "."
            : s.feedback
          : findings.split("\n")[0]);
      item.a = fact + "\n\nThinking…";
      showThread();
      const prompt = [
        "You are coaching a chess player rated about " +
          estimate() +
          ". Explain the underlying idea in one or two short sentences. The player already sees the exact moves. Give a practical habit or reasoning step in plain English. Do not include notation, square names, move names, numbers, new recommendations or predictions.",
        "Use only the supplied legal moves and engine findings. Do not invent moves or tactics. Distinguish what actually happened from what could have happened. If unsure, say so. Plain text.",
        "Prior conversation: " + prior,
        "Player is " +
          (s.me === "w" ? "White" : "Black") +
          ". " +
          (previous || s.myTurn ? "Player to move." : "Bot to move.") +
          " Position: " +
          fen,
        "Verified explanation already shown: " + fact,
        previous && s.lesson ? "Focus only on this lesson: " + s.lesson : "",
        "Player asks: " + q,
      ].join("\n");
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.any([
          controller.signal,
          ...(speechSignal ? [speechSignal] : []),
          AbortSignal.timeout(90000),
        ]),
        body: JSON.stringify({ model: cfg.model, prompt }),
      });
      if (!res.ok) throw Error();
      const response = await res.json();
      if (typeof response !== "string" || !response.trim()) throw Error();
      const evidence = [fact, q, previous ? s.feedback : ""]
        .join(" ")
        .toLowerCase();
      const tip = response
        .trim()
        .split(/(?<=[.!?])\s+/)
        .filter((sentence) =>
          (
            sentence
              .toLowerCase()
              .match(
                /\b(?:king|queen|rook|pawn|knight|bishop|center|pin|fork|checkmate|castle|check)s?\b/g,
              ) || []
          ).every((word) => evidence.includes(word.replace(/s$/, ""))),
        )
        .filter(
          (sentence) =>
            !/\d|O-O|\b(?:wins?|loses?|captures?|takes?) (?:the |a |your |their )?(?:pawn|rook|queen|bishop|knight)\b/i.test(
              sentence,
            ),
        )
        .slice(0, 2)
        .join(" ");
      const lesson = tip || (previous && s.lesson);
      item.a = fact + (lesson ? "\n\n" + lesson : "");
    } catch {
      item.a =
        "Local AI unavailable. " +
        (s.feedback || "") +
        " " +
        (s.next || "Check that Ollama is running.");
    } finally {
      request = null;
      submit.disabled = false;
      if (!disposed && thread.includes(item)) {
        showThread();
        if (current === s && !speechSignal) say(item.a);
      }
    }
    return thread.includes(item)
      ? item.a
      : "The position changed. Please ask again.";
  }
  element.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    ask(input.value);
  };
  el("liveWhy").onclick = () =>
    ask(
      "Why was my last move good or bad? Explain the consequence and a better idea if available.",
      "past",
    );
  el("livePlan").onclick = () =>
    ask("What is my opponent threatening, and what should my plan be?", "now");
  return {
    element,
    askVoice: (q, signal) => ask(q, undefined, signal),
    update,
    dispose() {
      disposed = true;
      request?.abort();
      stopVoice();
      arrow();
      search.terminate?.();
    },
  };
}
