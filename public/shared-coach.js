import { Chess } from "./chess.js";
import { idea, engine } from "./engine.js";
import { speak, stopVoice, speaking, unlockVoice } from "./voice.js";
let search;
export function sharedCoach({
  cfg,
  save,
  notice,
  send,
  opponent,
  position,
  marks,
  practice,
}) {
  const box = document.createElement("section");
  box.className = "jointCoach";
  box.innerHTML = `<div class=row><b>Shared coach</b><span class=grow></span><button class=tiny data-audio></button></div>
 <small>Both players can ask. Questions and replies are shared.</small>
 <div class=coachThread role=log aria-label="Coach conversation"></div>
 <form class=row><input id=jointQuestion maxlength=400 placeholder="Ask about this position" aria-label="Ask shared coach"><button class=primary>Ask</button></form>`;
  const log = box.querySelector(".coachThread"),
    input = box.querySelector("input"),
    audio = box.querySelector("[data-audio]");
  const rows = new Map(),
    queue = [],
    abort = new AbortController();
  let busy = false,
    closed = false,
    running = false;
  function update() {
    audio.textContent =
      cfg.sharedMuted || cfg.silent ? "Coach muted" : "Coach audio on";
  }
  update();
  function play() {
    if (closed || cfg.sharedMuted || cfg.silent || !queue.length || speaking)
      return;
    running = true;
    speak(queue.shift(), notice, cfg.voice, cfg.speed);
  }
  function ended() {
    if (!speaking) {
      running = false;
      setTimeout(play, 100);
    }
  }
  window.addEventListener("coachplayback", ended);
  audio.onclick = () => {
    if (cfg.silent) return notice("Enable sound in Settings first.");
    cfg.sharedMuted = !cfg.sharedMuted;
    save();
    update();
    unlockVoice();
    if (cfg.sharedMuted) {
      queue.length = 0;
      stopVoice();
    }
  };
  function add(id, who, q, label) {
    if (rows.has(id)) return;
    const card = document.createElement("article");
    const title = document.createElement("strong"),
      question = document.createElement("div"),
      reply = document.createElement("p");
    title.textContent = who + " · " + label;
    question.textContent = q;
    reply.textContent = "Checking the position…";
    card.append(title, question, reply);
    log.append(card);
    const entry = { card, reply, q };
    rows.set(id, entry);
    if (rows.size > 30) {
      const key = rows.keys().next().value;
      rows.get(key).card.remove();
      rows.delete(key);
    }
    log.scrollTop = log.scrollHeight;
  }
  function complete(id, text, line, fen) {
    const entry = rows.get(id);
    if (!entry || entry.text || closed) return;
    entry.text = text;
    entry.reply.textContent = text;
    const action = (title, fn) => {
      const b = document.createElement("button");
      b.className = "tiny";
      b.textContent = title;
      b.onclick = fn;
      entry.card.append(b);
    };
    action("Replay", () => {
      if (cfg.silent) return notice("Enable sound first.");
      unlockVoice();
      running = true;
      speak(text, notice, cfg.voice, cfg.speed);
    });
    if (line?.length) {
      action("Show line", () => marks(fen, line));
      action("Save drills", () => practice(fen));
    }
    log.scrollTop = log.scrollHeight;
    if (!cfg.sharedMuted && !cfg.silent) {
      queue.push(text);
      play();
    }
  }
  async function ask(raw) {
    const q = raw.trim().slice(0, 400);
    if (!q || closed) return;
    if (busy) return notice("Wait for your previous answer.");
    const { fen, last, ply, branch } = position(),
      id = crypto.randomUUID(),
      label =
        (branch ? "Variation" : "Game") +
        " · " +
        ply +
        (last ? " · " + last.san : "");
    busy = true;
    input.value = "";
    unlockVoice();
    const context = Array.from(rows.values())
      .filter((x) => x.text)
      .slice(-3)
      .map((x) => x.q + " — " + x.text)
      .join("\n");
    add(id, "You", q, label);
    send({ id, q, label });
    let text = "",
      line = [],
      base = fen;
    try {
      search ??= engine();
      const past =
        last &&
        (/last|previous|mistake|blunder|instead|why (was|did)|just play/i.test(
          q,
        ) ||
          q.includes(last.san) ||
          new Chess(fen).isGameOver());
      if (past) base = last.before;
      const board = new Chess(base);
      if (board.isGameOver())
        text =
          "This position is finished. Step back one move to compare alternatives.";
      else {
        const choices = await search(base, 12, 3);
        if (closed) return;
        const chosen =
          choices[
            /another|second|alternative/i.test(q) && choices.length > 1 ? 1 : 0
          ];
        line = chosen.line.slice(0, 5);
        const options = choices.map(
          (x) =>
            x.line[0] +
            " — " +
            idea(base, x.line[0]) +
            " Line: " +
            x.line.slice(0, 5).join(" "),
        );
        const side = board.turn() === "w" ? "White" : "Black";
        const facts =
          (past
            ? last.san +
              " " +
              (last.san === choices[0].line[0]
                ? "was Stockfish’s top choice. "
                : "was played. " + idea(base, last.san) + " ")
            : "") +
          side +
          " can play " +
          line[0] +
          ". " +
          idea(base, line[0]) +
          (line.length > 1
            ? " One continuation is " + line.join(" ") + "."
            : "");
        text = facts;
        if (/three|options|alternatives|compare/i.test(q))
          text = options.join("\n");
        if (cfg.model) {
          const preview = text.slice(0, 1000);
          if (rows.has(id)) rows.get(id).reply.textContent = preview + " …";
          send({ id, preview });
          const prompt =
            "Answer this chess question in two precise sentences. Explain the concrete purpose, threats and consequences. Only use moves from the supplied Stockfish analysis. No markdown. Earlier discussion: " +
            context +
            "\nFEN: " +
            base +
            "\n" +
            facts +
            "\n" +
            options.join("\n") +
            "\nQuestion: " +
            q;
          const r = await fetch("/api/coach", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ model: cfg.model, prompt }),
            signal: AbortSignal.any([abort.signal, AbortSignal.timeout(12000)]),
          });
          if (r.ok) {
            const tip = await r.json();
            if (
              typeof tip === "string" &&
              tip.trim() &&
              !tip.includes("<think>")
            )
              text += " " + tip.trim().slice(0, 550);
          }
        }
      }
    } catch {
    } finally {
      busy = false;
      if (!closed) {
        text = (
          text || "I could not analyze that position. Please try again."
        ).slice(0, 1100);
        complete(id, text, line, base);
        send({ id, text, line, fen: base });
      }
    }
  }
  box.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    ask(input.value);
  };
  return {
    box,
    ask,
    get reading() {
      return running;
    },
    receive(d) {
      if (typeof d.id !== "string" || d.id.length > 50) return;
      const key = "peer:" + d.id;
      if (typeof d.q === "string" && typeof d.label === "string")
        add(key, opponent, d.q.slice(0, 400), d.label.slice(0, 65));
      else if (
        typeof d.preview === "string" &&
        d.preview.length <= 1000 &&
        rows.has(key) &&
        !rows.get(key).text
      )
        rows.get(key).reply.textContent = d.preview + " …";
      else if (
        typeof d.text === "string" &&
        d.text.length <= 1100 &&
        Array.isArray(d.line) &&
        d.line.length <= 5 &&
        d.line.every((m) => typeof m === "string" && m.length < 14) &&
        typeof d.fen === "string" &&
        d.fen.length < 120
      )
        complete(key, d.text, d.line, d.fen);
    },
    close() {
      closed = true;
      abort.abort();
      window.removeEventListener("coachplayback", ended);
      queue.length = 0;
      stopVoice();
    },
  };
}
