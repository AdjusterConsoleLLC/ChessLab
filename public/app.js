import { connectArena } from "./arena.js";
import {
  key as positionKey,
  diagnose,
  weeklyPlan,
  impact,
  lessons,
} from "./academy.js";
import { ending, schools, solutions } from "./endings.js";
import {
  tree,
  branchStats,
  customLines,
  makePGN,
  readPGN,
  exportPGN,
  savedTree,
  route,
  departure,
} from "./repertoire.js";
import { budget, cached, duration } from "./workload.js";
import { automatic, claim, canMate } from "./rules.js";
import { choose, teaching, replay } from "./evidence.js";
import { track, chooseStep } from "./training-plan.js";
import { decisions, summarize } from "./fair-play.js";
import { syncLibrary, noteVersions, gameKey } from "./library-sync.js";
import {
  pace,
  playable,
  gameSource,
  monday,
  history as coachHistoryData,
  weekly,
  goal as coachGoal,
  tips as focusTips,
  shiftDay,
  percent,
} from "./coaching.js";
import { reconcile } from "./recovery.js";
import { sharedCoach } from "./shared-coach.js";
import { matchChat } from "./match-chat.js";
import { connect } from "./social.js";
const localStorage = new Proxy(window.desktop.prefs(), {
  set(o, k, v) {
    desktop.save(k, String(v));
    o[k] = String(v);
    return true;
  },
});
import { Chess, DEFAULT_POSITION as start, validateFen } from "./chess.js";
import * as db from "./db.js";
import {
  book,
  lines,
  load,
  opening,
  idea,
  engine,
  grade,
  value,
} from "./engine.js";
import { Chessground } from "./cg/chessground.js";
import { stopVoice, speak, unlockVoice } from "./voice.js";
import { materialRows } from "./material.js";
import { createLiveCoach } from "./live-coach.js";
import { conversation } from "./conversation.js";
import { spokenMove } from "./spoken-move.js";
import { promote } from "./promote.js";
import {
  designs,
  palettes,
  textures,
  roles,
  artwork,
  surface,
} from "./styles.js";

function toggleVoice() {
  cfg.readCoach = !cfg.readCoach;
  if (cfg.readCoach) {
    cfg.silent = false;
    unlockVoice();
    currentReview.spoken = null;
  } else stopVoice();
  save();
  shell();
  panel();
}
function replayNote() {
  if (!currentReview?.speech) return notice("Waiting for the coach…");
  if (cfg.silent) return notice("Unmute sound to hear the coach.");
  unlockVoice();
  readNote(currentReview.speech);
}
function readNote(text) {
  if (mic.enabled) return;
  speak(text, notice, cfg.voice, cfg.speed);
}
const mic = conversation({
  allowed: () =>
    !cfg.silent &&
    ((botMatch() && cfg.liveCoach) ||
      (state === "study" && (cfg.commentary || match?.coach))),
  notify: (t) => notice(t),
  read: (text) => speak(text, notice, cfg.voice, cfg.speed),
  positionKey: () => c.fen(),
  ask: async (question, signal, heardAt) => {
    if (
      canReplay() &&
      match.coach &&
      !/^(?:next|previous|back)(?: move)?[.!?]?$/i.test(question)
    ) {
      await match.coach.ask(question);
      return;
    }
    const command = spokenMove(c, question);
    if (command) {
      if (heardAt !== c.fen())
        return "The position changed. Please repeat your move.";
      if ($("dialog[open]")) return "Close the dialog before playing a move.";
      if (botMatch()) {
        if (paused) return "Resume the game before playing a move.";
        if (c.turn() !== g.me) return "Wait for your turn.";
      } else if (state !== "study") return;
      if (botMatch() ? terminal() : c.isGameOver())
        return "This position is finished.";
      if (command.error) return command.error;
      const m = command.move;
      ground.cancelMove();
      move(m.from, m.to, m.promotion);
      return "Played " + m.san + ".";
    }
    if (botMatch() && liveCoach) return liveCoach.askVoice(question, signal);
    if (state !== "study") return;
    if (/^(?:next|previous|back)(?: move)?[.!?]?$/i.test(question)) {
      if (following()) return "Request control to navigate.";
      const next = ply + (/^next/i.test(question) ? 1 : -1);
      if (branch || next < 0 || next > g.moves.length)
        return "There are no more moves in that direction.";
      jump(next);
      return next
        ? "After " +
            g.moves[next - 1] +
            ". " +
            (currentReview.notes[0]?.text || "")
        : "Starting position.";
    }
    const review = currentReview;
    const moves = review.moves;
    const last = moves.at(-1);
    const past =
      last &&
      /\b(last|previous|why did|why was|mistake|blunder|just played)\b/i.test(
        question,
      );
    const lines = c.isGameOver()
      ? []
      : variations.length
        ? variations
        : await quickLines(review.fen);
    if (review !== currentReview || signal.aborted) return;
    const note = review.notes[0];
    const history = note
      ? last.san +
        " was " +
        note.r.tag.split(" ").slice(1).join(" ") +
        ". " +
        note.text
      : "";
    const options = lines.map(
      (x) => x.line[0] + ". " + idea(review.fen, x.line[0]),
    );
    const alt =
      /\b(another|other|second|alternative|instead|else)\b/i.test(question) &&
      options.length > 1;
    const fact =
      past && history
        ? history
        : options.length
          ? (alt
              ? "Another option is "
              : (c.turn() === "w" ? "White" : "Black") + " can play ") +
            options[alt ? 1 : 0]
          : history || "This game is over.";
    if (/repeat|read (the |that )?note/i.test(question))
      return review.speech || fact;
    const prompt = [
      "You are a chess tutor. Answer the question in two short sentences using the supplied facts. Explain the reasoning in plain English. The app reads the moves separately. Do not give notation, numbers, square names, or invent tactics.",
      "Previous questions and answers: " + chat.slice(-6).join(" "),
      "Last move: " + history,
      past ? "" : "Current options: " + options.join(" "),
      "The app will read this first: " + fact,
      "Student asks: " + question,
    ].join("\n");
    let reply = fact;
    try {
      const res = await fetch("/api/coach", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ model: cfg.model, prompt: choose(prompt) }),
        signal: AbortSignal.any([signal, AbortSignal.timeout(90000)]),
      });
      if (!res.ok) throw Error();
      const tip = teaching(
        await res.json(),
        past && note ? note.m.before : review.fen,
        past && note ? note.r.line : lines[alt ? 1 : 0]?.line,
      );
      if (tip) reply += " " + tip;
    } catch {
      if (signal.aborted) return;
    }
    if (review !== currentReview)
      return "The position changed. Please ask again.";
    chat.push(question, reply);
    return reply;
  },
});
function voicePicker() {
  stopVoice();
  const choices = {
    lessac: "Lessac · US",
    ryan: "Ryan · US",
    alba: "Alba · UK",
    alan: "Alan · UK",
  };
  let speed = cfg.speed ?? 1;
  const preview = (id) => {
    unlockVoice();
    $("#voiceStatus").textContent =
      "Previewing " + choices[id] + " at " + speed + "×";
    speak(
      "Your knight can take the queen on d5. Check for threats before you move.",
      (message) =>
        $("#voiceStatus") && ($("#voiceStatus").textContent = message),
      id,
      speed,
      true,
    );
  };
  modal(
    "Coach voice",
    Object.entries(choices)
      .map(([id, name]) =>
        row(
          '<label class="voiceOption"><input type="radio" name="coachVoice" value="' +
            id +
            '" ' +
            ((cfg.voice ?? "lessac") === id ? "checked" : "") +
            ">" +
            name +
            "</label>" +
            sp +
            btn(
              "Preview",
              () => preview(id),
              "play",
              "tiny",
              "Preview " + name,
            ),
        ),
      )
      .join("") +
      "<div>" +
      row(
        "<b>Speaking speed</b>" +
          sp +
          '<output id="speedLabel">' +
          speed +
          "×</output>",
      ) +
      '<input type="range" aria-label="Speaking speed" min="0.6" max="1.6" step="0.05" value="' +
      speed +
      '" ' +
      act((el) => {
        speed = Number(el.value);
        $("#speedLabel").textContent = speed + "×";
      }, "oninput") +
      ">" +
      row("<small>0.6×</small>" + sp + "<small>1.6×</small>") +
      "</div>" +
      row(
        '<small id="voiceStatus">Preview any voice before saving.</small>' +
          sp +
          mini(
            "square",
            () => {
              stopVoice();
              $("#voiceStatus").textContent = "Preview stopped.";
            },
            "Stop preview",
          ),
      ) +
      btn(
        "Save voice",
        () => {
          cfg.voice = $('input[name="coachVoice"]:checked').value;
          cfg.speed = speed;
          save();
          close();
        },
        "check",
        "primary",
      ),
  );
  dialog.addEventListener("close", stopVoice, { once: true });
}
document.addEventListener("pointerdown", () => {
  if (cfg.readCoach && cfg.commentary && !cfg.silent) unlockVoice();
});
const $ = (s) => document.querySelector(s),
  esc = (s) =>
    String(s ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;");
let uid = () => crypto.randomUUID(),
  profile = localStorage.profile || "Player",
  key = () => "prefs:" + profile;
const defaults = {
  elo: 1200,
  bot: 0,
  side: "w",
  time: "10 + 0",
  theme: "Classic",
  set: "merida",
  mode: "Coach",
  depth: 12,
  model: "gemma3:4b",
  order: ["Review", "Analysis", "Moves", "Notes"],
  size: 780,
};
let privateSync = null;
const saveLocal = () => (localStorage[key()] = JSON.stringify(cfg));
let cfg = { ...defaults, ...JSON.parse(localStorage[key()] || "{}") },
  save = () => {
    privateSync?.localPrefs();
    saveLocal();
  };
if (!cfg.order.includes("Review")) cfg.order.unshift("Review");
let games = (await db.values())
  .filter((x) => x.owner === profile)
  .sort((a, b) => b.date - a.date);
let c = new Chess(),
  g = {},
  view = "Play",
  state = "setup",
  ori = "white",
  friend = false,
  paused = false,
  busy = false,
  token = 0,
  ply = 0,
  branch = false,
  tab = "Game",
  hint = "",
  models = [],
  lesson = null,
  invite = "",
  conn,
  peer,
  host = false,
  stamp = Date.now(),
  lastTick = stamp,
  reviewing = false,
  progress = "",
  question = "",
  answer = "",
  syncText = "",
  selectedId;
const names = [
    "Play",
    "Analysis",
    "Training",
    "Library",
    "Statistics",
    "My coach",
    "Import",
  ],
  icons = [
    "swords",
    "chart-no-axes-combined",
    "graduation-cap",
    "library",
    "chart-pie",
    "brain",
    "download",
  ];
const bots = [
  ["Milo", "Balanced", "A little of everything", 1200, 0],
  ["Pip", "Friendly", "Learns with you", 400, 65],
  ["Blaze", "Aggressive", "Tal-inspired sacrifices", 1700, 260],
  ["Atlas", "Defensive", "Petrosian-inspired restraint", 1950, 125],
  ["Nova", "Positional", "Capablanca-inspired control", 2200, 200],
  ["Stockfish", "Engine", "Pure engine play", 3200, 0],
];
let handlers = new Map(),
  serial = 0;
function act(fn, event = "onclick") {
  handlers.set(++serial, fn);
  return event + '="runAction(' + serial + ',this,event)"';
}
window.runAction = (id, el, e) =>
  Promise.resolve()
    .then(() => handlers.get(id)?.(el, e))
    .catch((err) => notice(err.message));
const icon = (n) => '<i data-lucide="' + n + '"></i>',
  btn = (text, fn, ic = "", cls = "", title = "") =>
    '<button class="' +
    cls +
    '" title="' +
    esc(title || text) +
    '" ' +
    act(fn) +
    ">" +
    (ic ? icon(ic) : "") +
    text +
    "</button>",
  mini = (ic, fn, title) => btn("", fn, ic, "flat", title),
  row = (s, cl = "") => '<div class="row ' + cl + '">' + s + "</div>",
  sp = "<div class=grow></div>",
  label = (t) => "<label>" + t + "</label>",
  block = (t, s) => "<div>" + label(t) + s + "</div>",
  select = (arr, v, fn) =>
    "<select " +
    act((el) => fn(el.value), "onchange") +
    ">" +
    arr
      .map(
        (t) =>
          "<option " + (v == t ? "selected" : "") + ">" + esc(t) + "</option>",
      )
      .join("") +
    "</select>",
  tabs = (arr, v, fn) =>
    "<div class=tabs>" +
    arr.map((t) => btn(t, () => fn(t), "", t === v ? "active" : "")).join("") +
    "</div>",
  field = (id, v = "", ph = "") =>
    '<input id="' +
    id +
    '" value="' +
    esc(v) +
    '" placeholder="' +
    esc(ph) +
    '">',
  paint = () => lucide.createIcons(),
  dialog = $("dialog"),
  close = () => dialog.close();
let timer;
function notice(t) {
  clearTimeout(timer);
  $("#toast").hidden = false;
  $("#toast").textContent = t;
  timer = setTimeout(() => ($("#toast").hidden = true), 4500);
}
function modal(t, s) {
  dialog.innerHTML =
    row("<h2>" + t + "</h2>" + sp + mini("x", close, "Close")) +
    "<hr><div class=stack>" +
    s +
    "</div>";
  dialog.showModal();
  paint();
}
const color = (t) => (t === "w" ? "white" : "black"),
  other = (t) => (t === "w" ? "b" : "w"),
  bot = () => bots[cfg.bot],
  robot = (i = cfg.bot) =>
    '<img src="bot.svg" alt="" style="filter:hue-rotate(' +
    bots[i][4] +
    'deg)">';
function coordinateInk(hex) {
  const rgb = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255)
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > 0.179
    ? "#000"
    : "#fff";
}
function theme() {
  let colors = {
    ...palettes,
    Custom: [cfg.dark || "#779657", cfg.pale || "#eeeed2"],
  }[cfg.theme];
  document.body.className = (cfg.light ? "light " : "") + cfg.set;
  document.body.classList.toggle("customArt", artwork(cfg.set) !== "none");
  for (let [k, v] of Object.entries({
    dark: colors[0],
    pale: colors[1],
    art: artwork(cfg.set),
    texture: surface(cfg.texture),
    darkInk: cfg.theme === "Custom" ? coordinateInk(colors[0]) : "#fff",
    paleInk: coordinateInk(colors[1]),
    size: cfg.size + "px",
  }))
    document.body.style.setProperty("--" + k, v);
  document.body.style.backgroundImage = cfg.bg ? "url(" + cfg.bg + ")" : "";
  $("#layout").style.flexDirection = cfg.reverse ? "row-reverse" : "row";
}
function botMatch() {
  return state === "live" && !friend && g.bot != null;
}
let liveCoach;
function clearLiveCoach() {
  liveCoach?.dispose();
  liveCoach = null;
}
function shell() {
  if (
    mic.enabled &&
    (cfg.silent ||
      !(
        (botMatch() && cfg.liveCoach) ||
        (state === "study" && (cfg.commentary || match?.coach))
      ))
  )
    mic.stop();
  if (!botMatch() || !cfg.liveCoach) clearLiveCoach();
  if (
    (!(botMatch() && cfg.liveCoach) &&
      (state !== "study" || !cfg.commentary)) ||
    cfg.silent
  )
    stopVoice();
  theme();
  $("#side").innerHTML =
    "<div class=brand><img src=logo.svg><div>Chess<b>Lab</b></div></div>" +
    names
      .map((n, i) =>
        btn(
          "<span>" + n + "</span>",
          () => navigate(n),
          icons[i],
          view === n ? "active" : "",
          n,
        ),
      )
      .join("") +
    sp +
    btn("<span>Friends</span>", friends, "users", "", "Friends") +
    btn(
      "<span>Components</span>",
      () => wizard(),
      "download",
      "",
      "Components",
    ) +
    btn("<span>Updates</span>", updateDialog, "refresh-cw", "", "Updates") +
    btn("<span>Settings</span>", settings, "settings", "", "Settings") +
    "<hr>" +
    btn(
      "<span>" + esc(profile) + "</span>",
      profiles,
      "circle-user-round",
      "",
      "Switch profile",
    );
  $("#head").innerHTML =
    "<h1>" +
    (view === "Play" ? (friend ? "Play a Friend" : "Play Bots") : view) +
    "</h1>" +
    sp +
    (botMatch()
      ? btn(
          "Coach",
          () => {
            cfg.liveCoach = !cfg.liveCoach;
            save();
            shell();
            panel();
            $("#panel").scrollTop = 0;
          },
          "messages-square",
          cfg.liveCoach ? "active tiny" : "tiny",
          "Toggle live coach",
        )
      : state === "study"
        ? btn(
            "Coach",
            () => {
              cfg.commentary = !cfg.commentary;
              save();
              shell();
              panel();
              $("#panel").scrollTop = 0;
              refreshReview();
            },
            "messages-square",
            cfg.commentary ? "active tiny" : "tiny",
            "Toggle coach notes",
          )
        : "") +
    mini(
      cfg.silent ? "volume-x" : "volume-2",
      () => {
        cfg.silent = !cfg.silent;
        save();
        shell();
      },
      "Toggle sound",
    ) +
    mini(
      "flip-vertical-2",
      () => {
        ori = ori === "white" ? "black" : "white";
        board();
      },
      "Flip board",
    ) +
    mini("panels-top-left", layout, "Customize layout");
  $("#layout").hidden = !["Play", "Analysis", "Training"].includes(view);
  $("#page").hidden = !$("#layout").hidden;
  paint();
}
function navigate(n) {
  if (match?.recovery) {
    if (!confirm("Save the interrupted game and stop reconnecting?")) return;
    saveInterrupted();
  }
  if (
    state === "live" &&
    !confirm(
      "Leave this game? " +
        (friend
          ? "This resigns the game."
          : "Your position is saved in Library."),
    )
  )
    return;
  pauseAcademy();
  if (state === "live" && match?.arena && !arena?.ready)
    return notice("Reconnect before resigning.");
  if (state === "live" && friend) resign();
  else if (state === "live") persist();
  leaveMatch();
  ground.cancelPremove();
  peer?.destroy();
  peer = null;
  token++;
  busy = paused = branch = false;
  lesson = null;
  hint = answer = "";
  view = n;
  state = "setup";
  g = {};
  c = new Chess();
  ori = "white";
  ply = 0;
  friend = false;
  if (n === "Analysis")
    study({ start, moves: [], white: profile, black: "Analysis" });
  else {
    shell();
    if (n === "Play") render();
    else if (n === "Training") {
      training();
      if (topic === "Openings") explore();
    } else pages();
  }
}
const ground = Chessground($("#board"), {
  // Chessground's third argument is move metadata, not a promotion piece.
  movable: { free: false, events: { after: (from, to) => move(from, to) } },
  drawable: { enabled: true, onChange: syncMarks },
  autoCastle: true,
});
function board() {
  $("#evaluation").hidden = state !== "study";
  $("#moveBadge").hidden = true;
  ground.setAutoShapes([]);
  let redraw = ground.state.coordinates === !!cfg.noCoords;
  let live = state === "live",
    turn = color(c.turn()),
    dests = new Map(),
    enabled =
      !paused &&
      !match?.recovery &&
      !(match?.arena && arenaPending) &&
      !following() &&
      !(live ? terminal() : c.isGameOver()) &&
      (live || state === "study" || state === "drill" || state === "tree");
  if (enabled)
    for (let m of c.moves({ verbose: true })) {
      if (!dests.has(m.from)) dests.set(m.from, []);
      dests.get(m.from).push(m.to);
    }
  const history = c.history({ verbose: true });
  const material = materialRows(c, history);
  let last = history.at(-1);
  ground.set({
    fen: c.fen(),
    drawable: { enabled: !following() },
    orientation: ori,
    turnColor: turn,
    coordinates: !cfg.noCoords,
    check: c.inCheck() ? turn : false,
    lastMove: last ? [last.from, last.to] : undefined,
    highlight: { lastMove: !cfg.noLast, check: !cfg.noCheck },
    animation: { enabled: !cfg.noAnim, duration: 200 },
    movable: {
      color: enabled ? (live ? color(g.me) : turn) : undefined,
      dests,
      showDests: !cfg.noLegal,
      rookCastle: false,
    },
    premovable: { enabled: live && !cfg.noPre },
  });
  if (redraw) ground.redrawAll();
  for (let [el, s] of [
    ["#top", ori === "white" ? "b" : "w"],
    ["#bottom", ori[0]],
  ]) {
    let me = s === (g.me || "w"),
      name = g[color(s)] || (me ? profile : friend ? "Friend" : bot()[0]),
      rating =
        (g.ranked ? (me ? g.ratingBefore : g.opponentRating) : null) ||
        g[color(s) + "Elo"] ||
        (!me && !friend && state === "setup" ? cfg.elo : "");
    $(el).innerHTML =
      "<div class=avatar>" +
      (!me && !friend && (state === "setup" || g.bot != null)
        ? robot(g.bot)
        : icon("user-round")) +
      '</div><div class="playerInfo"><div class="playerName"><b>' +
      esc(name) +
      "</b><small>" +
      esc(rating) +
      "</small></div>" +
      material[s] +
      "</div>" +
      sp +
      '<div id="clock' +
      s +
      '" class="clock ' +
      color(s) +
      '"></div>';
  }
  clocks();
  if (state === "study" && currentReview?.fen === c.fen()) drawReview();
  paint();
}
const controls = [
  "1 + 0",
  "1 + 1",
  "2 + 1",
  "3 + 0",
  "3 + 2",
  "5 + 0",
  "5 + 3",
  "10 + 0",
  "15 + 10",
  "30 + 0",
  "60 + 0",
  "90 + 30",
  "1 day",
  "3 days",
  "7 days",
  "14 days",
  "Unlimited",
  "Custom",
];
function time() {
  return cfg.time === "Custom" ? cfg.custom || "10 + 0" : cfg.time;
}
function seconds(t) {
  return t === "Unlimited"
    ? 0
    : parseFloat(t) * (t.includes("day") ? 86400 : 60);
}
function clocks() {
  for (let s of ["w", "b"]) {
    let v = Math.ceil(g.clock?.[s] ?? seconds(time())),
      el = $("#clock" + s);
    if (el)
      el.textContent =
        !(g.time || state === "setup") || (g.time || time()) === "Unlimited"
          ? "∞"
          : (v >= 86400 ? Math.floor(v / 86400) + "d " : "") +
            String(Math.floor((v % 86400) / 60)).padStart(2, "0") +
            ":" +
            String(v % 60).padStart(2, "0");
  }
}
function render() {
  shell();
  board();
  panel();
  if (view === "Training" && topic === "Openings" && !lesson) explore();
}
function panel() {
  const typing = document.activeElement?.id === "liveQuestion";
  if (
    $("#notes") &&
    state === "study" &&
    $("#notes").dataset.game === (g.id || "")
  )
    g.notes = $("#notes").value;
  let html =
    state === "setup"
      ? setup()
      : state === "live"
        ? livePanel()
        : state === "study"
          ? studyPanel()
          : trainingPanel();
  const focusQuestion = document.activeElement?.id === "jointQuestion";
  const focusChat = document.activeElement?.id === "matchText";
  $("#panel").innerHTML = html;
  if (
    ((state === "live" && friend) || canReplay()) &&
    match?.chat &&
    $("#matchSlot")
  ) {
    $("#matchSlot").replaceWith(match.chat.box);
    if (focusChat) $("#matchText").focus({ preventScroll: true });
  }
  if ($("#jointSlot") && match?.coach) {
    $("#jointSlot").replaceWith(match.coach.box);
    if (focusQuestion) $("#jointQuestion").focus({ preventScroll: true });
  }
  if (following())
    document
      .querySelectorAll('#panel button[title="Navigate"]')
      .forEach((el) => (el.disabled = true));
  if (botMatch() && cfg.liveCoach) {
    liveCoach ??= createLiveCoach({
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
    });
    $("#liveCoachSlot").replaceWith(liveCoach.element);
    liveCoach.update(c, g, paused);
    if (typing) $("#liveQuestion").focus({ preventScroll: true });
  }
  if (state === "study") drawReview();
  const host =
    botMatch() && cfg.liveCoach
      ? $("#liveCoach")
      : state === "study" && (cfg.commentary || match?.coach)
        ? match?.coach?.box || $("#commentary")
        : null;
  if (host) host.firstElementChild.after(mic.box);
  paint();
  let cur = $(".moves .active");
  if (cur)
    cur.closest(".moves").scrollTop =
      cur.offsetTop - cur.closest(".moves").offsetTop - 60;
}
function chooseBot() {
  modal(
    "Choose opponent",
    bots
      .map(([n, s, d, e], i) =>
        btn(
          "<div class=avatar>" +
            robot(i) +
            '</div><div style="text-align:left">' +
            n +
            " · " +
            e +
            "<br><small>" +
            s +
            " · " +
            d +
            "</small></div>" +
            sp,
          () => {
            cfg.bot = i;
            cfg.elo = e;
            save();
            close();
            render();
          },
          "",
          "wide",
        ),
      )
      .join(""),
  );
}
function recoveryPanel() {
  const x = games.find(
    (x) => x.result === "*" && (x.arenaId || x.session || x.bot != null),
  );
  if (!x) return "";
  return row(
    "<small>Saved · " +
      esc(x.opponent || x[color(other(x.me))] || "Bot") +
      " · " +
      x.moves.length +
      " plies</small>" +
      sp +
      (x.session || x.arenaId
        ? resumeButton(x)
        : btn("Resume", () => {
            friend = false;
            begin(x);
          })),
  );
}
function setup() {
  let [n, s, d] = bot();
  return (
    recoveryPanel() +
    reportNotice() +
    tabs(["Bots", "Friend"], friend ? "Friend" : "Bots", (v) => {
      friend = v === "Friend";
      render();
    }) +
    (friend
      ? btn(
          "Arena · rated games and clubs",
          () => arenaMenu("Play"),
          "trophy",
          "primary",
        ) +
        "<h2>Private match</h2><p class=muted>Direct matches are casual. Use Arena for rated play and relay privacy.</p>"
      : "<div class=hero>" +
        robot() +
        "<div><h2>" +
        n +
        "</h2><small>" +
        s +
        " · " +
        (cfg.bot === 5 ? "CPU" : "Human-like") +
        "</small></div>" +
        mini("chevron-down", chooseBot, "Choose bot") +
        "</div>" +
        "<div>" +
        row(
          "<b>Difficulty</b>" +
            sp +
            "<span class=rating id=elo>" +
            cfg.elo +
            " Elo</span>",
        ) +
        '<input aria-label="Bot Elo" type=range min=200 max=3400 step=50 value=' +
        cfg.elo +
        " " +
        act((el) => {
          $("#elo").textContent = el.value + " Elo";
          cfg.elo = +el.value;
          cfg.adapt = false;
          save();
        }, "oninput") +
        ' onchange="this.blur();refresh()">' +
        row("<small>200</small><small>3400</small>", "end") +
        "</div>" +
        row(
          btn(
            cfg.adapt ? "Adaptive on" : "Adaptive",
            () => {
              cfg.adapt = !cfg.adapt;
              if (cfg.adapt) cfg.elo = estimate();
              save();
              render();
            },
            "activity",
            "tiny " + (cfg.adapt ? "active" : ""),
          ) +
            btn(
              cfg.opening || "Any opening",
              pickOpening,
              "book-open",
              "tiny grow",
            ),
        )) +
    block(
      "Time control",
      select(controls, cfg.time, (v) => {
        cfg.time = v;
        save();
        render();
      }),
    ) +
    (cfg.time === "Custom"
      ? field("custom", time(), "Minutes + increment")
      : "") +
    block(
      "Play as",
      row(
        ["White", "Random", "Black"]
          .map((t, i) =>
            btn(
              "<span class=swatch>" + ["♙", "◐", "♟"][i] + "</span>" + t,
              () => {
                cfg.side = t[0].toLowerCase();
                save();
                render();
              },
              "",
              cfg.side === t[0].toLowerCase() ? "active" : "",
            ),
          )
          .join(""),
        "equal",
      ),
    ) +
    btn(
      friend ? "Friends" : "Play " + n,
      () => {
        if ($("#custom")) {
          let v = $("#custom").value;
          if (!/^\d{1,3} *\+ *\d{1,3}$/.test(v) || !parseInt(v))
            throw Error("Enter minutes + seconds, e.g. 5 + 3");
          cfg.custom = v;
          save();
        }
        friend ? friends() : begin();
      },
      friend ? "link" : "swords",
      "primary",
    )
  );
}
window.refresh = render;
function pickOpening() {
  modal(
    "Practice an opening",
    field("search", "", "Search by name or ECO") +
      btn("Any opening", () => {
        cfg.opening = "";
        cfg.line = [];
        save();
        close();
        panel();
      }) +
      '<div class="stack scroll" id=results></div>',
  );
  $("#search").oninput = () => {
    $("#results").innerHTML = lines
      .filter((x) =>
        (x.eco + " " + x.kind + " " + x.name + " " + x.moves.join(" "))
          .toLowerCase()
          .includes($("#search").value.toLowerCase()),
      )
      .slice(0, 60)
      .map((x) =>
        btn(esc(x.eco + " " + x.name), () => {
          cfg.opening = x.name;
          cfg.line = x.moves;
          save();
          close();
          panel();
        }),
      )
      .join("");
  };
  $("#search").oninput();
}

const search = engine(),
  reviewEngine = engine();
function persist(x = g) {
  if (!x.id) return;
  if (!games.includes(x)) games.unshift(x);
  privateSync?.localGame(x);
  return db.set(x.id, x);
}
function game(fen = start, moves = [], side = cfg.side) {
  if (cfg.adapt && !friend) {
    cfg.elo = estimate();
    save();
  }
  let me = side === "r" ? (Math.random() < 0.5 ? "b" : "w") : side,
    t = time();
  return {
    owner: profile,
    id: uid(),
    date: Date.now(),
    me,
    [color(me)]: profile,
    [color(other(me))]: friend ? "Friend" : bot()[0],
    [color(other(me)) + "Elo"]: friend ? null : cfg.elo,
    bot: friend ? null : cfg.bot,
    time: t,
    clock: { w: seconds(t), b: seconds(t) },
    start: fen,
    moves: [...moves],
    base: moves.length,
    result: "*",
  };
}
function position(x, n = x.moves.length) {
  let p = new Chess(x.start);
  for (let m of x.moves.slice(0, n)) p.move(m);
  return p;
}
function begin(x = game(start, cfg.line || [])) {
  fairJob = null;
  if (match && x !== match.game) leaveMatch();
  quitQueue();
  mic.stop();
  clearLiveCoach();
  if (x.report && x.result === "*") x.report = null;
  token++;
  g = x;
  c = position(g);
  view = "Play";
  state = "live";
  ori = color(g.me);
  busy = paused = false;
  hint = answer = "";
  ply = g.moves.length;
  lastTick = Date.now();
  ground.cancelPremove();
  persist();
  render();
  if (!end()) reply();
}
let ac;
function sound() {
  if (cfg.silent) return;
  ac ??= new AudioContext();
  let o = ac.createOscillator(),
    a = ac.createGain();
  o.frequency.value = c.inCheck() ? 640 : 260;
  o.frequency.exponentialRampToValueAtTime(90, ac.currentTime + 0.09);
  a.gain.setValueAtTime(0.2, ac.currentTime);
  a.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + 0.1);
  o.connect(a).connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + 0.11);
}
function move(from, to, promotion) {
  if (following()) {
    board();
    return;
  }
  if (!promotion && c.get(from)?.type === "p" && "18".includes(to[1])) {
    board();
    const fen = c.fen();
    promote($("#board"), color(c.turn()), to, ori, (piece) => {
      if (c.fen() === fen) move(from, to, piece);
    });
    return;
  }
  if (!["live", "drill", "study", "tree"].includes(state)) return;
  if (
    state === "live" &&
    (paused || (friend && match?.lost) || c.turn() !== g.me)
  ) {
    board();
    return;
  }
  try {
    let m = c.move({ from, to, promotion });
    if (state === "tree") {
      board();
      panel();
      return;
    }
    if (state === "drill") {
      if (
        lesson.retryInfo &&
        !lesson.mate &&
        lesson.moves[0] !== m.san &&
        !lesson.accept?.includes(m.san)
      )
        return checkAlternative(m);
      return checkDrill(m);
    }
    if (state === "study") {
      if (!branch) selectedId = ply;
      branch = true;
      ply++;
      sound();
      board();
      analyze();
      return;
    }
    if (state !== "live") return;
    if (match?.arena) {
      c.undo();
      if (arenaPending || !arena?.ready) {
        board();
        return;
      }
      arenaPending = !!arenaAction("move", { san: m.san });
      board();
      return;
    }
    if (friend)
      conn.send({
        move: m.san,
        ply: g.moves.length,
        left: g.clock[g.me],
        round: match?.round,
      });
    played(m);
  } catch (e) {
    board();
    notice(e.message);
  }
}
function played(m) {
  g.offered = false;
  sound();
  let s = m.color;
  if (g.pool) {
    (g.elapsed ??= []).push(Math.max(0, (Date.now() - match.moveStart) / 1000));
    match.moveStart = Date.now();
  } else if (seconds(g.time) && !g.time.includes("day")) {
    (g.elapsed ??= [])[g.moves.length] = g.turnSpent || 0;
    g.turnSpent = 0;
  }
  if (g.time.includes("day")) g.clock[s] = seconds(g.time);
  else g.clock[s] += Number(g.time.split("+")[1] || 0);
  g.moves.push(m.san);
  ply = g.moves.length;
  lastTick = Date.now();
  hint = answer = "";
  persist();
  board();
  if (end()) return;
  panel();
  if (c.turn() === g.me) ground.playPremove();
  else reply();
}
function terminal() {
  return !!automatic(c, g.start);
}
function claimable() {
  return claim(c);
}
function end() {
  let reason =
    automatic(c, g.start) ||
    (!friend && c.turn() !== g.me && claimable() ? "Bot claimed draw" : "");
  if (reason) finish(reason, c.isCheckmate() ? other(c.turn()) : null);
  return !!reason;
}
function finish(reason, winner) {
  $("dialog.promotion")?.close();
  token++;
  g.result = winner ? (winner === "w" ? "1-0" : "0-1") : "1/2-1/2";
  g.reason = reason;
  rateGame(g);
  persist();
  state = "ended";
  ground.cancelPremove();
  close();
  study(g);
  monitorGame(g);
  queueReviews([g], true);
  notice(reason + " · " + g.result);
}
function resign() {
  if (match?.arena) {
    arenaAction("resign");
    return;
  }
  if (friend) conn?.send({ resign: true });
  finish("Resignation", other(g.me));
}
setInterval(() => {
  let now = Date.now(),
    dt = (now - lastTick) / 1000;
  lastTick = now;
  if (state !== "live" || paused || match?.recovery || !seconds(g.time)) return;
  if (match?.arena) {
    const side = c.turn();
    g.clock[side] = Math.max(
      0,
      g.clock[side] - (performance.now() - arenaClock) / 1000,
    );
    arenaClock = performance.now();
    clocks();
    return;
  }
  if (friend && match?.sync && now - match.lastSeen > 8000) {
    if (!match.lost) {
      match.lost = true;
      (g.interrupted ??= []).push(g.moves.length);
      notice("Connection interrupted · clocks paused");
    }
    return;
  }
  if (now - (g.checkpoint || 0) > (g.time.includes("day") ? 60000 : 5000)) {
    g.checkpoint = now;
    persist();
  }
  let s = c.turn();
  if (!g.pool) g.turnSpent = (g.turnSpent || 0) + dt;
  g.clock[s] = Math.max(0, g.clock[s] - dt);
  clocks();
  if (!g.clock[s]) {
    if (match?.sync && friend && s !== g.me) {
      match.expiry ??= now;
      if (now - match.expiry < 1800) return;
    }

    finish("Time expired", canMate(c, other(s)) ? other(s) : null);
  }
}, 150);
async function reply() {
  if (friend || paused || state !== "live" || c.turn() === g.me || busy) return;
  busy = true;
  let id = ++token,
    elo = g[color(c.turn()) + "Elo"],
    fen = c.fen(),
    fast = g.clock[c.turn()] < 20 && seconds(g.time),
    human = g.bot !== 5;
  let [choices] = await Promise.all([
    search(
      fen,
      fast ? 6 : Math.min(17, Math.floor(elo / 210) + 3),
      elo > 2800 ? 1 : 5,
    ),
    new Promise((r) => setTimeout(r, fast ? 70 : human ? 630 : 250)),
  ]);
  if (id !== token) return;
  busy = false;
  let candidate = choices[0].line[0];
  if (
    Math.random() <
    (human ? 0.72 : 0.42) * Math.pow(Math.max(0, 1 - elo / 2400), 2)
  )
    candidate = c.moves()[Math.floor(Math.random() * c.moves().length)];
  else {
    let best = -Infinity;
    for (let {
      score,
      line: [m],
    } of choices) {
      let bonus =
        g.bot === 2
          ? /x|\+/.test(m)
            ? 55
            : 0
          : g.bot === 3
            ? /O-O|^[abgh]/.test(m)
              ? 32
              : 0
            : g.bot === 4
              ? /^[NB]|[de][45]/.test(m)
                ? 24
                : 0
              : 0;
      let weight = score + bonus + Math.random() * Math.max(0, 260 - elo / 10);
      if (weight > best) {
        best = weight;
        candidate = m;
      }
    }
  }
  played(c.move(candidate));
}
function practiceOpening(moves) {
  if (state !== "study") return;
  const name = book.get(moves.join(" "));
  if (!name) return notice("Opening unavailable.");
  const turn = position({ start, moves }).turn();
  modal(
    "Practice opening",
    "<h3>" +
      esc(name) +
      "</h3><p>" +
      esc(moves.join(" ")) +
      "</p><small>" +
      (turn === "w" ? "White" : "Black") +
      " to move</small>" +
      row(
        ["White", "Black"]
          .map((side) =>
            btn("Play as " + side, () => {
              close();
              begin({
                ...game(start, moves, side[0].toLowerCase()),
                practiceName: name,
              });
            }),
          )
          .join(""),
        "equal",
      ),
  );
}
function bookControl(moves, label = "📖 Book") {
  const name = book.get(moves.join(" "));
  if (!name || state !== "study" || g.start !== start) return label;
  return btn(label, () => practiceOpening(moves), "", "bookControl", name);
}
function notation(moves = g.moves) {
  return (
    "<div class=moves>" +
    moves
      .map(
        (m, i) =>
          (i % 2 ? "" : "<small>" + (1 + i / 2) + ".</small>") +
          '<div class="moveCell">' +
          btn(
            esc(m) +
              " " +
              (branch || g.report?.[i]?.tag === "📖 Book"
                ? ""
                : g.report?.[i]?.tag.split(" ")[0] || ""),
            () => {
              if (state === "study") {
                if (following()) return;
                if (branch) {
                  let hist = c.history();
                  c = position({ start: g.start, moves: hist }, i + 1);
                  ply = i + 1;
                  board();
                  analyze();
                } else jump(i + 1);
              }
            },
            "",
            i + 1 === ply ? "active" : "",
          ) +
          (!branch && g.report?.[i]?.tag === "📖 Book"
            ? bookControl(moves.slice(0, i + 1), "📖")
            : "") +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}
function livePanel() {
  if (match?.recovery)
    return (
      '<div class="card stack" role=status><h2>Reconnecting… <span id=recoverySeconds>25s</span></h2><p>Clocks paused. Your position is saved. Voice will stay off until you join again.</p>' +
      btn("Save and disconnect", saveInterrupted, "save") +
      "</div>"
    );
  return (
    row(
      "<h2>" +
        (paused
          ? "Paused"
          : c.turn() === g.me
            ? "Your move"
            : friend
              ? "Waiting for friend"
              : "Thinking…") +
        "</h2>" +
        sp +
        (friend
          ? ""
          : mini(
              "flag",
              () => {
                if (confirm("Resign game?")) resign();
              },
              "Resign",
            )),
    ) +
    "<small>" +
    esc(g.practiceName || opening(g.moves)) +
    (match?.arena
      ? "<br><span id=relayStatus>" +
        esc(arenaInfo) +
        "</span> · " +
        (g.ranked ? "Server rated" : "Casual") +
        (g.arenaOffer && g.arenaOffer !== g.me
          ? btn("Accept draw", () => arenaAction("agree"), "", "tiny")
          : g.arenaOffer
            ? " · Draw offered"
            : "")
      : "") +
    "</small>" +
    (botMatch() && cfg.liveCoach ? "" : notation()) +
    (claimable() && c.turn() === g.me
      ? btn("Claim draw", () => {
          if (match?.arena) return arenaAction("claim");
          if (friend) conn.send({ claim: true });
          finish("Draw claimed");
        })
      : "") +
    (friend
      ? row(
          btn(
            "Offer draw",
            () => {
              if (match?.arena) return arenaAction("offer");
              g.offered = true;
              conn.send({ draw: true });
              notice("Draw offered");
            },
            "handshake",
          ) +
            btn(
              "Resign",
              () => {
                if (confirm("Resign game?")) resign();
              },
              "flag",
              "resignMatch",
            ),
          "equal matchActions",
        ) +
        (match?.shared
          ? "<div id=matchSlot></div>" + btn("Player options", () => safety(g))
          : "<small>Both players need ChessLab 1.1.3 or newer for chat, rematches and shared review.</small>")
      : row(
          btn(
            paused ? "Resume" : "Pause",
            () => {
              paused = !paused;
              token++;
              busy = false;
              lastTick = Date.now();
              render();
              reply();
            },
            paused ? "play" : "pause",
          ) +
            btn(
              "Undo",
              () => {
                token++;
                busy = false;
                do {
                  if (g.moves.length <= g.base) break;
                  c.undo();
                  g.moves.pop();
                  g.elapsed?.pop();
                  g.turnSpent = 0;
                } while (c.turn() !== g.me);
                ply = g.moves.length;
                hint = "";
                persist();
                render();
                reply();
              },
              "undo-2",
            ) +
            btn(
              "Hint",
              async () => {
                if (c.turn() !== g.me) return;
                let fen = c.fen(),
                  [x] = await search(fen);
                if (c.fen() !== fen || state !== "live" || !x) return;
                hint = x.line[0] + " · " + idea(fen, x.line[0]);
                panel();
                arrow(x.pv[0]);
              },
              "lightbulb",
            ),
          "wrap",
        )) +
    (hint ? "<p>" + esc(hint) + "</p>" : "") +
    (botMatch() && cfg.liveCoach
      ? '<div id="liveCoachSlot"></div>' + notation()
      : "")
  );
}
function arrow(m) {
  ground.setAutoShapes(
    m ? [{ orig: m.slice(0, 2), dest: m.slice(2, 4), brush: "green" }] : [],
  );
}
function study(x, n = x.moves.length) {
  if (match && (x !== match.game || !match.shared)) leaveMatch();
  mic.stop();
  clearLiveCoach();
  coachHistory.clear();
  currentReview = null;
  $("#panel").scrollTop = 0;
  ground.cancelPremove();
  token++;
  state = "study";
  view = "Analysis";
  friend = false;
  g = x;
  ori = color(g.me || "w");
  shell();
  if (canReplay() && match.withCoach && !match.coach) {
    match.coach = sharedCoach({
      cfg,
      save,
      notice,
      opponent: match.name,
      send: (data) => share("coach", data),
      position: () => ({
        fen: c.fen(),
        last: c.history({ verbose: true }).at(-1),
        ply,
        branch,
      }),
      practice: saveDrills,
      marks: (fen, line) => {
        if (!canReplay() || following())
          return notice("Request control to demonstrate moves.");
        let startPly = ply;
        if (fen !== c.fen()) {
          const last = c.history({ verbose: true }).at(-1);
          if (!last || last.before !== fen || branch)
            return notice("Return to the question’s position first.");
          startPly--;
        }
        try {
          const next = new Chess(fen);
          for (const san of line) next.move(san, { strict: true });
          if (startPly !== ply) jump(startPly);
          const demo = new Chess(fen),
            arrows = [];
          for (const san of line.slice(0, 3)) {
            const m = demo.move(san);
            arrows.push({
              orig: m.from,
              dest: m.to,
              brush:
                arrows.length === 0
                  ? "green"
                  : arrows.length === 1
                    ? "red"
                    : "blue",
            });
          }
          ground.setShapes(arrows);
          syncMarks(arrows);
          notice("Green first, red reply, blue continuation");
        } catch {
          notice("Line unavailable");
        }
      },
    });
  }
  jump(n, true);
  share("ready");
}
let currentReview = null;
const coachHistory = new Map();
const quickCache = new Map();
let variations = [],
  anId = 0,
  chat = [];
function validMarks(marks) {
  const square = (v) => typeof v === "string" && /^[a-h][1-8]$/.test(v);
  return (marks || [])
    .slice(0, 64)
    .filter(
      (x) =>
        x &&
        square(x.orig) &&
        (x.dest == null || square(x.dest)) &&
        ["annotation", "green", "yellow", "blue", "red"].includes(x.brush),
    )
    .map(({ orig, dest, brush }) => ({ orig, dest: dest ?? undefined, brush }));
}
function saveMarks() {
  if (branch || state !== "study") return;
  const marks = validMarks(ground.state.drawable.shapes);
  if (!marks.length && !g.markings?.[ply]?.length)
    return notice("Draw on the board with right-click first.");
  (g.markings ??= {})[ply] = marks;
  saveStudy();
  panel();
  notice(marks.length ? "Markings saved at ply " + ply : "Markings removed");
}
function jump(n, initial = false) {
  if (!initial && following()) return notice("Request control to navigate");
  if (cfg.commentary) $("#panel").scrollTop = 0;
  ply = Math.min(g.moves.length, Math.max(0, n));
  branch = false;
  c = position(g, ply);
  board();
  if (!canReplay()) ground.setShapes(validMarks(g.markings?.[ply]));
  analyze();
}
async function analyze() {
  syncPosition();
  if (!match?.coach?.reading) stopVoice();
  let id = ++anId;
  currentReview = {
    fen: c.fen(),
    moves: c.history({ verbose: true }),
    notes: [],
    id,
  };
  chat = [];
  question = "";
  variations = [];
  answer = "";
  arrow();
  panel();
  refreshReview();
  if (c.isGameOver()) return;
  let res = await search(c.fen(), cfg.depth);
  if (id === anId && state === "study") {
    variations = res;
    panel();
  }
}
const score = (n) =>
  Math.abs(n) > 9800
    ? (n < 0 ? "-" : "") + "M" + (10000 - Math.abs(n))
    : (n > 0 ? "+" : "") + (n / 100).toFixed(2);
function demonstrate(fen, line, at = ply) {
  if (following()) return notice("Request control to demonstrate moves.");
  const moves = replay(fen, line);
  if (!moves || state !== "study")
    return notice("Return to this position first.");
  if (at !== ply && !branch && position(g, at).fen() === fen) jump(at);
  if (c.fen() !== fen)
    return notice("Position changed. Choose the line again.");
  const arrows = moves.slice(0, 3).map((m, i) => ({
    orig: m.from,
    dest: m.to,
    brush: ["green", "red", "blue"][i],
  }));
  ground.setAutoShapes(arrows);
  syncMarks(arrows);
  notice("Green first · red reply · blue continuation");
}
async function compareChoice(last) {
  const id = anId,
    at = ply - (last ? 1 : 0);
  const m = last ? c.history({ verbose: true }).at(-1) : null;
  const fen = m ? m.before : c.fen();
  if (!last) {
    modal(
      "What happens if?",
      "<small>Choose a legal move to compare with Stockfish.</small>" +
        select(new Chess(fen).moves(), null, () => {}) +
        btn(
          "Compare",
          () => compare(dialog.querySelector("select").value),
          "git-compare",
          "primary",
        ),
    );
  } else await compare(m.san);
  async function compare(san) {
    const move = replay(fen, [san])?.[0];
    if (!move || state !== "study" || id !== anId) return;
    modal("Checking both lines", "Stockfish is analyzing the reply…");
    const gate = dialog.firstElementChild;
    const after = new Chess(move.after);
    const best = (await quickLines(fen))[0];
    const reply = after.isGameOver() ? null : (await quickLines(move.after))[0];
    if (
      state !== "study" ||
      anId !== id ||
      !dialog.open ||
      gate !== dialog.firstElementChild
    )
      return;
    if (!best || (!reply && !after.isGameOver()))
      return modal("Comparison unavailable", "Please retry analysis.");
    const played = [san, ...(reply?.line || [])];
    const result = after.isCheckmate()
      ? 10000
      : after.isGameOver()
        ? 0
        : -reply.score;
    const part = (title, line, points, detail) =>
      '<section class="card stack"><b>' +
      title +
      " · " +
      esc(score(points)) +
      "</b><p>" +
      esc(line.slice(0, 6).join(" ")) +
      "</p><small>" +
      esc(detail) +
      "</small>" +
      (!following()
        ? btn(
            "Show me",
            () => {
              close();
              demonstrate(fen, line, at);
            },
            "arrow-up-right",
            "tiny",
          )
        : "") +
      "</section>";
    modal(
      last ? "Why not my move?" : "What happens if?",
      "<small>Stockfish · depth 10 · scores for " +
        color(move.color) +
        ". Independent searches can differ.</small>" +
        part(
          last ? "Played" : "Candidate",
          played,
          result,
          idea(fen, san) +
            (reply
              ? " After " +
                reply.line[0] +
                ", " +
                idea(move.after, reply.line[0])
              : after.isCheckmate()
                ? ""
                : " Draw."),
        ) +
        (best.line[0] === san
          ? "<b>That matches Stockfish’s first choice.</b>"
          : part(
              "Engine choice",
              best.line,
              best.score,
              idea(fen, best.line[0]),
            )),
    );
  }
}
function analysis() {
  let r = !branch && g.report?.[ply - 1];
  if (
    r &&
    (!replay(position(g, ply - 1).fen(), r.line) || r.best !== r.line[0])
  )
    r = null;
  return (
    "<div class=stack>" +
    (c.board().flat().filter(Boolean).length <= 7
      ? row(
          "<small>Engine only</small>" +
            btn("Check tablebase", tableCheck, "", "tiny"),
        )
      : "") +
    row(
      "<b>Stockfish 19 Lite</b>" +
        sp +
        "<small>Depth " +
        cfg.depth +
        "</small>",
    ) +
    tabs(["Engine", "Coach", "Local AI"], cfg.mode, (v) => {
      cfg.mode = v;
      save();
      panel();
    }) +
    row(
      (variations.length && !following()
        ? btn(
            "Show me",
            () => demonstrate(c.fen(), variations[0].line),
            "",
            "tiny",
          )
        : "") +
        (ply && !branch
          ? btn("Why not my move?", () => compareChoice(true), "", "tiny")
          : "") +
        (!c.isGameOver()
          ? btn("What happens if?", () => compareChoice(false), "", "tiny")
          : ""),
      "wrap",
    ) +
    (r
      ? "<div class=card><b>" +
        esc(g.moves[ply - 1]) +
        " · " +
        (r.tag === "📖 Book" ? bookControl(g.moves.slice(0, ply)) : r.tag) +
        "</b><p>" +
        esc(
          r.best === g.moves[ply - 1]
            ? idea(position(g, ply - 1).fen(), r.best)
            : "Better was " +
                r.best +
                ". " +
                idea(position(g, ply - 1).fen(), r.best),
        ) +
        "</p></div>"
      : "") +
    (r?.motif && lessons[r.motif] && r.loss >= 5
      ? "<small>" + esc(r.motif + " · " + lessons[r.motif]) + "</small>"
      : "") +
    (variations.length
      ? variations
          .map(
            (x, i) =>
              "<div>" +
              row(
                btn(
                  x.line[0],
                  () => {
                    if (following()) return;
                    if (!branch) selectedId = ply;
                    c.move(x.line[0]);
                    ply++;
                    branch = true;
                    board();
                    analyze();
                  },
                  "",
                  "tiny",
                ) +
                  "<b class=green>" +
                  score(x.score * (c.turn() === "w" ? 1 : -1)) +
                  "</b>" +
                  sp +
                  mini("move-up-right", () => arrow(x.pv[0]), "Show arrow"),
              ) +
              "<small>" +
              x.line.slice(1, 6).join(" ") +
              "</small>" +
              (cfg.mode === "Engine"
                ? ""
                : "<p>" + idea(c.fen(), x.line[0]) + "</p>") +
              "</div>",
          )
          .join("")
      : c.isGameOver()
        ? "Game over"
        : "Evaluating…") +
    (cfg.mode === "Local AI" && !match?.coach
      ? select(models, cfg.model, (v) => {
          cfg.model = v;
          save();
        }) +
        field("ask", question, "Why is this the best move?") +
        btn("Ask coach", ask, "messages-square") +
        '<p style="white-space:pre-line">' +
        esc(answer) +
        "</p><small>Local AI can make mistakes. Check the engine lines.</small>"
      : "") +
    "</div>"
  );
}
async function ask() {
  let id = anId;
  question = $("#ask").value;
  answer = "Thinking…";
  panel();
  if (!variations.length) {
    answer = "Wait for the engine or select an earlier position.";
    panel();
    return;
  }
  const facts = variations
    .map(
      ({ line: [san] }, i) =>
        (i ? "Alternative" : "Best") + " " + san + " — " + idea(c.fen(), san),
    )
    .join("\n");
  let prompt =
    "Prior conversation: " +
    chat.slice(-4).join(" ") +
    " Teach chess to a " +
    estimate() +
    " Elo player. " +
    color(c.turn()) +
    " to move. The engine has already chosen these moves.\n" +
    facts +
    "\nStudent: " +
    (question || "How should I think about these options?") +
    "\nGive a single short coaching tip about the strategic concepts in these facts in plain English. No moves, notation, numbers, square names, colors or rankings. Do not recommend a move. Do not mention the engine. Maximum two sentences.";
  try {
    let res = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, prompt: choose(prompt) }),
    });
    if (!res.ok) throw Error();
    let t = await res.json();
    if (id === anId && state === "study") {
      answer =
        facts +
        "\n\n" +
        (teaching(t, c.fen(), variations[0]?.line) ||
          "Compare the squares each piece attacks and look for an immediate reply before committing. Select a candidate above to explore it.");
      chat.push(question, answer);
      currentReview.tip = answer.split("\n\n").at(-1);
      question = "";
    }
  } catch {
    if (id === anId)
      answer = facts + "\n\nStockfish analysis · local model unavailable.";
  }
  if (state === "study") panel();
}

const avg = (a) =>
  a.length ? Math.round(a.reduce((a, b) => a + b, 0) / a.length) : 0;
const accuracy = (a) => avg(a.map((r) => r.acc));
function plot(a, fn) {
  if (!a.length) return "";
  return (
    '<svg class=plot viewBox="0 0 1000 100" preserveAspectRatio="none" ' +
    act((el, e) =>
      fn(
        Math.round(
          (e.offsetX / el.getBoundingClientRect().width) * (a.length - 1),
        ),
      ),
    ) +
    '><polyline points="' +
    a
      .map(
        (v, i) =>
          (1000 * i) / Math.max(1, a.length - 1) +
          "," +
          (50 - 46 * Math.tanh(v / 350)),
      )
      .join(" ") +
    '"/></svg>'
  );
}
function report() {
  let a = g.report;
  if (!a)
    return g.moves.length
      ? btn(
          reviewing ? progress : "Review game",
          review,
          "chart-spline",
          "primary",
        ).replace("<button", "<button id=review")
      : "";
  let worst = a
    .map((r, i) => ({ ...r, i }))
    .sort((a, b) => b.loss - a.loss)
    .filter((r) => r.loss >= 5)
    .slice(0, 4);
  return (
    "<div class=stack>" +
    plot([0, ...a.map((x) => x.score)], jump) +
    row(
      ["w", "b"]
        .map((s) => {
          let acc = accuracy(a.filter((x) => x.side === s));
          return (
            "<div><small>" +
            color(s) +
            "</small><h2>" +
            acc +
            "%</h2><small>~" +
            Math.max(200, acc * 30 - 550) +
            " performance</small></div>"
          );
        })
        .join(""),
      "equal",
    ) +
    "<details><summary>Review breakdown</summary>" +
    ["Opening", "Middlegame", "Endgame"]
      .map((p) => {
        let list = a.filter((r) => r.phase === p);
        return list.length
          ? "<p>" + p + " · " + accuracy(list) + "% accuracy</p>"
          : "";
      })
      .join("") +
    "<small>Performance, classifications and accuracy are heuristic estimates.</small></details>" +
    (worst.length
      ? "<b>Turning points</b>" +
        worst
          .map((r) =>
            row(
              btn(
                r.i + 1 + ". " + g.moves[r.i] + " " + r.tag,
                () => jump(r.i + 1),
                "",
                "tiny grow",
              ) + btn("Retry", () => retry(g, r.i), "", "tiny"),
            ),
          )
          .join("") +
        "<small>Practice " +
        weakness(worst[0]) +
        " before your next game.</small>"
      : "No major swings found.") +
    "</div>"
  );
}
function studyPanel() {
  return (
    sharedPanel() +
    gameDeparture() +
    rematchPanel() +
    (g.confirmed
      ? "<small>Rated · " + esc(g.pool) + " · Result confirmed</small>"
      : g.pendingRating
        ? "<small>Rating pending · Waiting for matching results</small>"
        : "") +
    (g.moves?.length && g.result !== "*" && !branch
      ? btn(
          "Save drills from here",
          () =>
            saveDrills(
              c.isGameOver()
                ? c.history({ verbose: true }).at(-1)?.before
                : c.fen(),
            ),
          "graduation-cap",
          "tiny",
        )
      : "") +
    (g.opponent
      ? row(
          resumeButton(g) +
            (g.result !== "*" ? fairButton(g) : "") +
            btn("Player options", () => safety(g)),
        )
      : "") +
    row(
      "<b>" +
        esc(g.reason || opening(g.moves)) +
        " " +
        esc(g.result || "") +
        "</b>" +
        sp +
        favoriteButton(g, favorite),
    ) +
    row(
      [
        ["chevrons-left", 0],
        ["chevron-left", ply - 1],
        ["chevron-right", ply + 1],
        ["chevrons-right", g.moves.length],
      ]
        .map(([ic, i]) => mini(ic, () => jump(i), "Navigate"))
        .join(""),
      "equal",
    ) +
    (canReplay() && match.coach ? "<div id=jointSlot></div>" : "") +
    (canReplay() ? "<div id=matchSlot></div>" : "") +
    (branch ? btn("Return to game", () => jump(selectedId), "undo") : "") +
    (cfg.commentary
      ? '<section id="commentary">' +
        row(
          "<h3>Coach notes</h3>" +
            sp +
            mini("rotate-ccw", replayNote, "Replay current note") +
            mini("square", stopVoice, "Stop reading"),
        ) +
        row(
          btn(
            cfg.readCoach ? "Read aloud on" : "Read aloud",
            toggleVoice,
            "audio-lines",
            "tiny " + (cfg.readCoach ? "active" : ""),
            "Toggle automatic reading",
          ) +
            btn(
              "Voice",
              voicePicker,
              "sliders-horizontal",
              "tiny",
              "Coach voice",
            ),
          "wrap",
        ) +
        '<div id="spokenNotes" aria-live="polite"></div></section>'
      : "") +
    cfg.order
      .filter((t) => t !== "Review" || g.moves.length)
      .map(
        (t) =>
          "<details " +
          (cfg[t] ? "" : "open") +
          " " +
          act((el) => {
            cfg[t] = !el.open;
            save();
          }, "ontoggle") +
          "><summary>" +
          t +
          "</summary>" +
          (t === "Analysis"
            ? analysis()
            : t === "Review"
              ? report()
              : t === "Moves"
                ? notation(branch ? c.history() : g.moves)
                : '<textarea id=notes data-game="' +
                  (g.id || "") +
                  '" placeholder="Game notes">' +
                  esc(g.notes) +
                  "</textarea>" +
                  btn("Save notes", () => {
                    g.notes = $("#notes").value;
                    saveStudy();
                    panel();
                  }) +
                  (!branch
                    ? btn(
                        "Save markings",
                        saveMarks,
                        "pencil",
                        "tiny",
                        "Save markings",
                      )
                    : "") +
                  (noteVersions(g).length > 1
                    ? btn("Note history", noteHistory, "history", "tiny")
                    : "")) +
          "</details>",
      )
      .join("") +
    btn(
      "Practice from here",
      () => {
        if (c.isGameOver()) return notice("Choose an earlier position");
        const fen = c.fen();
        modal(
          "Choose your side",
          "<p>" +
            (c.turn() === "w" ? "White" : "Black") +
            " to move. If you choose the other side, the bot moves first.</p>" +
            row(
              ["White", "Black"]
                .map((name) =>
                  btn("Play as " + name, () => {
                    close();
                    begin(game(fen, [], name[0].toLowerCase()));
                  }),
                )
                .join(""),
              "equal",
            ),
        );
      },
      "swords",
    ) +
    btn("Save variation", () => {
      study({
        ...g,
        id: uid(),
        owner: profile,
        date: Date.now(),
        moves: c.history(),
        report: null,
        result: "*",
        reason: "Variation",
        bot: null,
      });
      persist();
      notice("Saved");
    })
  );
}
function saveStudy() {
  if (!g.id)
    Object.assign(g, {
      id: uid(),
      owner: profile,
      date: Date.now(),
      moves: c.history(),
    });
  persist();
  notice("Saved");
}
function favorite() {
  g.star = !g.star;
  saveStudy();
  panel();
  notice(g.star ? "Added to favorites" : "Removed from favorites");
}
const reviewSearch = cached(reviewEngine),
  hardwareInfo = desktop.hardware();
const duty = () => budget(cfg.workload, hardwareInfo.cores, hardwareInfo.ram);
async function reviewRows(x, active, update, background = false) {
  const run = (fen) => reviewSearch(fen, active, background ? duty() : 1);
  const p = new Chess(x.start),
    a = [];
  let before = await run(p.fen());
  for (let [i, san] of x.moves.entries()) {
    if (!active()) return null;
    update(i + 1);
    let m = p.move(san),
      after = !p.moves().length ? [] : await run(p.fen());
    if (!active()) return null;
    if (!before.length) throw Error("No engine result");
    a.push({
      ...grade(
        before,
        after[0]?.score ?? (p.isCheckmate() ? -10000 : 0),
        m,
        p.history(),
      ),
      side: m.color,
      motif: diagnose(m.before, before[0].line),
      accepted: before
        .filter((x) => before[0].score - x.score <= 20)
        .map((x) => x.line[0]),
    });
    before = after;
  }
  for (const [i, r] of a.entries()) {
    const old = x.report?.[i];
    if (old?.best === r.best && old.due) {
      r.due = old.due;
      r.streak = old.streak;
    }
  }
  return a;
}
async function review() {
  if (reviewing) return;
  const x = g;
  reviewing = true;
  try {
    const a = await reviewRows(
      x,
      () => state !== "live",
      (i) => {
        progress = "Reviewing " + i + " / " + x.moves.length;
        if (g === x && state === "study" && $("#review"))
          $("#review").textContent = progress;
      },
    );
    if (!a) return;
    x.report = a;
    if (state === "study" && g === x) refreshReview();
    if (view === "My coach") pages();
    await persist(x);
  } finally {
    reviewing = false;
    if (state === "study") panel();
  }
}
function estimate() {
  let arr = games
    .filter((x) => x.me && x.result !== "*")
    .slice(0, 40)
    .flatMap((x) =>
      x.bot == null
        ? [x[color(x.me) + "Elo"]].filter(Boolean)
        : [x[color(other(x.me)) + "Elo"] + outcome(x) * 220],
    );
  return Math.min(
    3400,
    Math.max(200, Math.round((avg(arr) || 1200) / 50) * 50),
  );
}
function outcome(x) {
  return x.result === "1/2-1/2"
    ? 0
    : x.result === (x.me === "w" ? "1-0" : "0-1")
      ? 1
      : -1;
}
function weakness(r) {
  if (r.motif && r.motif !== "General calculation" && !r.best.includes("#"))
    return r.motif;
  return r.best.includes("#")
    ? "checkmate"
    : r.best.includes("+")
      ? "forcing checks"
      : r.best.includes("x")
        ? "captures"
        : r.phase.toLowerCase() + " decisions";
}
function mistakes() {
  return games
    .flatMap((x) =>
      (x.report || [])
        .map((r, i) => ({ ...r, i, x }))
        .filter((r) => r.loss >= 5 && r.side === x.me),
    )
    .sort((a, b) => b.loss - a.loss);
}
function group(arr, fn) {
  let m = new Map();
  for (let x of arr) {
    let k = fn(x);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(x);
  }
  return [...m].sort((a, b) => b[1].length - a[1].length);
}
let batchBusy = false,
  batchProgress = "",
  estimatedMs = 0,
  batchEpoch = 0;
const pendingReviews = () => (cfg.pendingReviews ??= []);
function queueReviews(list, automatic = false) {
  if (automatic && !cfg.autoReview) return;
  const ids = new Set(pendingReviews());
  const n = ids.size;
  for (const x of list) if (playable(x) && !x.report?.length) ids.add(x.id);
  cfg.pendingReviews = [...ids];
  cfg.failedReviews = (cfg.failedReviews || []).filter((k) => !ids.has(k));
  if (!automatic) {
    cfg.queuePaused = false;

    notice(
      ids.size - n === 1 ? "One game added" : ids.size - n + " games added",
    );
  }
  if (ids.size !== n || !automatic) saveLocal();
  if (view === "My coach") pages();
}
function queueMarkup(s) {
  const waiting = pendingReviews().length;
  const missing = s.list.filter((x) => !x.report?.length);
  const queued = new Set(pendingReviews());
  const subset = missing.filter((x) => !queued.has(x.id));
  return (
    '<div class="card stack batchQueue">' +
    row(
      "<h3>Stockfish review queue</h3>" +
        sp +
        btn(
          cfg.autoReview ? "Auto review on" : "Auto review off",
          () => {
            cfg.autoReview = !cfg.autoReview;
            saveLocal();
            pages();
          },
          "",
          "tiny",
        ),
    ) +
    row(
      "<label>Background CPU " +
        select(
          ["Auto", "Eco", "Balanced", "Fast"],
          cfg.workload || "Auto",
          (v) => {
            cfg.workload = v;
            estimatedMs = 0;
            saveLocal();
            pages();
          },
        ) +
        "</label><small>" +
        hardwareInfo.cores +
        " threads · " +
        hardwareInfo.ram +
        " GB RAM · target " +
        Math.round(duty() * 100) +
        "% of one worker</small>",
      "wrap",
    ) +
    (cfg.failedReviews || [])
      .map((id) => games.find((x) => x.id === id))
      .filter((x) => x && !x.report?.length)
      .map((x) =>
        row(
          "<small>" +
            esc(x.white + " vs " + x.black + " · " + dateLabel(x.date)) +
            "</small>" +
            sp +
            btn("Retry game", () => queueReviews([x]), "rotate-cw", "tiny"),
        ),
      )
      .join("") +
    "<small>Auto review adds newly finished and imported games. The queue runs one game at a time outside play, analysis and training. It resumes when ChessLab reopens.</small>" +
    row(
      (subset.length
        ? btn(
            "Review next " + Math.min(5, subset.length),
            () => queueReviews(subset.slice(0, 5)),
            "play",
            "primary",
          ) +
          (subset.length > 5
            ? btn(
                "Queue all " + subset.length,
                () => queueReviews(subset),
                "list-plus",
              )
            : "")
        : "") +
        (waiting
          ? btn(cfg.queuePaused ? "Resume queue" : "Pause queue", () => {
              cfg.queuePaused = !cfg.queuePaused;
              batchEpoch++;
              saveLocal();
              pages();
            }) +
            btn("Clear queue", () => {
              cfg.pendingReviews = [];
              batchEpoch++;
              saveLocal();
              pages();
            })
          : ""),
      "wrap",
    ) +
    "<small id=queueStatus role=status>" +
    esc(queueStatus()) +
    "</small></div>"
  );
}
function queueStatus() {
  const count = pendingReviews().length;
  return (
    (count
      ? count +
        " queued · " +
        (cfg.queuePaused ? "Paused" : batchProgress || "Waiting for Stockfish")
      : "Queue empty") + ""
  );
}
function queuePaint() {
  if ($("#queueStatus")) $("#queueStatus").textContent = queueStatus();
}
async function runQueue() {
  if (
    batchBusy ||
    cfg.queuePaused ||
    !pendingReviews().length ||
    state !== "setup" ||
    reviewing ||
    syncing
  )
    return;
  const epoch = batchEpoch,
    id = pendingReviews()[0],
    x = games.find((g) => g.id === id);
  const active = () =>
    epoch === batchEpoch &&
    pendingReviews()[0] === id &&
    !cfg.queuePaused &&
    state === "setup" &&
    !reviewing &&
    !x?.report?.length;
  batchBusy = true;
  const waiting = new Set(pendingReviews()),
    total = games.reduce(
      (n, z) => n + (waiting.has(z.id) ? z.moves.length : 0),
      0,
    ),
    started = performance.now();
  let remove = false;
  try {
    if (!x || !playable(x) || x.report?.length) {
      remove = true;
      return;
    }
    const rows = await reviewRows(
      x,
      active,
      (i) => {
        batchProgress =
          "Game in progress · " + i + " / " + x.moves.length + " plies";
        if (i >= 3) estimatedMs = (performance.now() - started) / i;
        if (estimatedMs)
          batchProgress +=
            " · about " +
            duration(estimatedMs * Math.max(1, total - i + 1)) +
            " left";
        queuePaint();
      },
      true,
    );
    if (!active() || !rows) return;
    if (!rows.length) throw Error("No engine result");
    x.report = rows;
    try {
      await persist(x);
    } catch (err) {
      delete x.report;
      throw err;
    }
    remove = true;
  } catch {
    if (!active()) return;
    (cfg.failedReviews ??= []).push(id);
    remove = true;
  } finally {
    batchBusy = false;
    batchProgress = "";
    if (remove && pendingReviews()[0] === id) {
      pendingReviews().shift();
      if (pendingReviews().length) setTimeout(runQueue, 30);
      saveLocal();
      if (["My coach", "Statistics"].includes(view)) pages();
      else if (view === "Library") library();
    } else queuePaint();
  }
}
setInterval(runQueue, 850);

let coachRange = "12 weeks",
  coachSource = "All games",
  coachMetric = "Score",
  weekOffset = 0;
const coachDrafts = new Map();
const dateLabel = (t) =>
  new Date(t).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
const percentLabel = (v) => (v == null ? "—" : v + "%");
function reportNotice() {
  const end = monday(Date.now()),
    from = shiftDay(end, -7);
  const relevant = (x) => x.date >= from && x.date < end;
  if (
    cfg.readWeek === end ||
    (!games.some((x) => playable(x) && relevant(x)) &&
      !(cfg.sessions || []).some(relevant))
  )
    return "";
  return row(
    btn(
      "Last week’s report",
      () => {
        weekOffset = 1;
        coachSource = "All games";
        cfg.readWeek = end;
        saveLocal();
        navigate("My coach");
        $(".weeklyCoach")?.scrollIntoView({ block: "nearest" });
      },
      "calendar-days",
      "tiny",
    ) +
      sp +
      mini(
        "x",
        () => {
          cfg.readWeek = end;
          saveLocal();
          panel();
        },
        "Dismiss report reminder",
      ),
  );
}
function trendSummary(h) {
  const describe = (bs) => {
    const n = bs.reduce((a, b) => a + b.total, 0);
    const count = bs.reduce((a, b) => a + b.positions, 0);
    const total = (key) => bs.reduce((a, b) => a + b[key], 0);
    return n
      ? n +
          " games, " +
          percentLabel(percent(total("wins") + total("draws") / 2, n)) +
          " score" +
          (count
            ? ", " +
              percent(total("errors"), count) +
              " errors per 100 moves (" +
              count +
              " moves reviewed)"
            : ", no moves reviewed")
      : "no games";
  };
  const split = h.buckets.length / 2;
  return (
    "Earlier half · " +
    describe(h.buckets.slice(0, split)) +
    "\nLater half · " +
    describe(h.buckets.slice(split))
  );
}
function trendCoach(h) {
  const s = h.now;
  if (!s.total) return "";
  const summary = [
    coachRange,
    coachSource,
    trendSummary(h),
    pace(s.list).summary,
    s.reviewed + " reviewed games out of " + s.total,
    "Accuracy " + percentLabel(s.accuracy),
    ...[...s.phases].map(
      ([k, p]) =>
        k +
        " average accuracy " +
        Math.round(p.acc / p.count) +
        "% on " +
        p.count +
        " moves",
    ),
    ...s.ranked
      .slice(0, 4)
      .map((t) => t.name + " in " + t.count + " distinct games"),
    coachGoal(s),
  ].join("\n");
  const note = coachDrafts.get(summary);
  return (
    (note?.text
      ? '<div class="coachDraft"><b>Local AI assessment</b><p>' +
        esc(note.text) +
        "</p></div>"
      : note?.error
        ? "<small>Model unavailable. Your measured trends are still here.</small>"
        : "") +
    row(
      btn(
        note?.busy ? "Writing…" : "Analyze my trends",
        () =>
          draftCoaching(
            summary,
            "Compare earlier and later performance, name a specific strength supported by the data if possible, and give a focused plan for the next three practice sessions. Mention small samples and avoid drawing conclusions from missing observations.",
          ),
        "sparkles",
        "tiny",
      ) +
        (note?.text
          ? mini(
              "volume-2",
              () => {
                if (cfg.silent) return notice("Enable sound first.");
                unlockVoice();
                readNote(note.text);
              },
              "Read assessment",
            )
          : ""),
    )
  );
}
async function draftCoaching(summary, instruction) {
  if (coachDrafts.get(summary)?.busy) return;
  if (!cfg.model || !models.includes(cfg.model))
    return notice("Choose or install a local coaching model in Components.");
  const item = { busy: true };
  coachDrafts.set(summary, item);
  pages();
  try {
    const prompt =
      "You are a chess coach. Write plain English for the player using only these aggregate statistics. Do not infer ratings, causes or unreported games. Use at most 110 words. " +
      instruction +
      "\n" +
      summary;
    const response = await fetch("/api/coach", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ model: cfg.model, prompt }),
      signal: AbortSignal.timeout(60000),
    });
    if (!response.ok) throw Error();
    const reply = await response.json();
    if (typeof reply !== "string" || !reply.trim()) throw Error();
    item.text = reply.trim().slice(0, 1400);
  } catch {
    item.error = true;
  } finally {
    item.busy = false;
    if (view === "My coach") pages();
  }
}

function personalPrep(s) {
  const p = pace(s.list),
    groups = new Map();
  for (const x of s.list) {
    if (x.start && x.start !== start) continue;
    for (let n = Math.min(x.moves.length, 24); n > 0; n--) {
      const moves = x.moves.slice(0, n),
        name = book.get(moves.join(" "));
      if (!name || (n === 1 && x.me === "b")) continue;
      const key = x.me + " " + name.split(":")[0];
      const group = groups.get(key) || {
        name: name.split(":")[0],
        side: x.me,
        total: 0,
        points: 0,
      };
      group.total++;
      const score =
        x.result === "1/2-1/2"
          ? 0.5
          : Number(x.result === (x.me === "w" ? "1-0" : "0-1"));
      group.points += score;
      if (!group.line || score < group.score) {
        group.line = { moves, name };
        group.score = score;
      }
      groups.set(key, group);
      break;
    }
  }
  const targets = [...groups.values()]
    .filter((a) => a.total >= 2 && a.points / a.total <= 0.5)
    .sort(
      (a, b) => a.points / a.total - b.points / b.total || b.total - a.total,
    )
    .slice(0, 3);
  return (
    '<section class="card stack"><h3>Time management</h3><p>' +
    esc(
      p.summary ||
        "Review timed ChessLab games to compare quick and slower decisions.",
    ) +
    "</p><small>Only recorded timings on reviewed moves. Book and forced moves are excluded.</small>" +
    (p.cases.length
      ? btn("Review quick mistakes", () => showCases(p), "timer", "tiny")
      : "") +
    '</section><section class="card stack"><h3>Opening practice</h3><small>Opening families played at least twice on the same side with a score of 50% or less. Rehearse the book line from a difficult game.</small>' +
    targets
      .map((a) =>
        row(
          "<div><b>" +
            esc(a.name) +
            "</b><br><small>" +
            color(a.side) +
            " · " +
            a.total +
            " games · " +
            percent(a.points, a.total) +
            "% score</small></div>" +
            sp +
            btn(
              "Rehearse",
              () => startLine(a.line, a.side),
              "",
              "tiny",
              a.line.moves.join(" "),
            ),
          "wrap",
        ),
      )
      .join("") +
    (!targets.length
      ? "<small>No repeated opening struggles in this selection.</small>"
      : "") +
    "</section>"
  );
}
function coachPage() {
  const gamesHere = games.filter(
    (x) =>
      playable(x) &&
      (coachSource === "All games" || gameSource(x) === coachSource),
  );
  const h = coachHistoryData(gamesHere, coachRange);
  const s = h.now,
    recurring = s.ranked.filter((t) => t.count >= 2);
  const control = (name, choices, current, apply) =>
    "<label>" +
    name +
    select(choices, current, (v) => {
      apply(v);
      pages();
    }) +
    "</label>";
  const strongest = [...s.phases]
    .filter(([, p]) => p.count >= 10)
    .sort((a, b) => b[1].acc / b[1].count - a[1].acc / a[1].count)[0];
  return (
    '<div class="coachHome stack">' +
    '<div class="row wrap coachFilters"><h2>Coaching dashboard</h2>' +
    sp +
    control(
      "History",
      ["4 weeks", "12 weeks", "12 months", "All time"],
      coachRange,
      (v) => (coachRange = v),
    ) +
    control(
      "Games",
      ["All games", "ChessLab PvP", "Imports", "Bots"],
      coachSource,
      (v) => (coachSource = v),
    ) +
    "</div>" +
    row(
      btn("Training impact", progressReport, "chart-column", "tiny") +
        btn("Tactical diagnosis", diagnosisReport, "scan", "tiny"),
      "wrap",
    ) +
    "<div class=coachTiles>" +
    [
      [
        s.total,
        "Games",
        s.wins + " wins · " + s.draws + " draws · " + s.losses + " losses",
      ],
      [percentLabel(s.score), "Score", "Draws count as half a point"],
      [
        percentLabel(s.accuracy),
        "Move accuracy",
        s.reviewed + " reviewed · " + s.positions + " moves",
      ],
      [
        s.rate ?? "—",
        "Errors per 100 moves",
        s.blunders + " blunders in reviewed games",
      ],
    ]
      .map(
        ([v, k, detail]) =>
          '<div class="card"><small>' +
          k +
          "</small><strong>" +
          v +
          "</strong><small>" +
          detail +
          "</small></div>",
      )
      .join("") +
    "</div>" +
    '<div class="coachGrid"><div class=stack>' +
    '<section class="card stack">' +
    row(
      "<h3>Performance over time</h3>" +
        sp +
        control(
          "Metric",
          ["Score", "Accuracy", "Errors per 100", "Games"],
          coachMetric,
          (v) => (coachMetric = v),
        ),
      "wrap",
    ) +
    timeline(h.buckets) +
    '<small style="white-space:pre-line">' +
    esc(trendSummary(h)) +
    "</small>" +
    "<small>Choose a bar to inspect its games. A dash means no data. The final period is in progress.</small></section>" +
    personalPrep(s) +
    '<section class="card stack"><h3>Recurring weaknesses</h3><small>Each pattern must appear in two or more games. A missed opportunity means losing at least five points on the engine’s 0–100 evaluation scale. Only your moves count.</small>' +
    (recurring.length
      ? recurring
          .map(
            (t) =>
              '<div class="coachPattern">' +
              row(
                "<b>" +
                  esc(t.name) +
                  "</b>" +
                  sp +
                  "<small>" +
                  t.count +
                  " / " +
                  s.reviewed +
                  " reviewed games</small>",
                "wrap",
              ) +
              '<progress value="' +
              t.count +
              '" max="' +
              s.reviewed +
              '"></progress><small>' +
              esc(focusTips[t.name]) +
              "</small>" +
              row(
                btn(
                  "Inspect " + t.cases.length + " moves",
                  () => showCases(t),
                  "search",
                  "tiny",
                ) +
                  btn(
                    "Practice this pattern",
                    () => practiceCases(t),
                    "target",
                    "tiny",
                  ),
                "wrap",
              ) +
              "</div>",
          )
          .join("")
      : "<p>" +
        esc(
          s.reviewed
            ? "No recurring pattern yet. Review more games to build a larger sample."
            : "Review games below to identify patterns.",
        ) +
        "</p>") +
    (s.phases.size
      ? "<h3>Accuracy by phase</h3>" +
        [...s.phases]
          .map(([name, p]) =>
            row(
              esc(name) +
                sp +
                "<small>" +
                p.count +
                " moves</small><b>" +
                Math.round(p.acc / p.count) +
                "%</b>",
            ),
          )
          .join("")
      : "") +
    (strongest
      ? "<small>Highest average among phases with 10+ moves · " +
        esc(strongest[0]) +
        "</small>"
      : "") +
    "</section>" +
    queueMarkup(s) +
    "</div><div class=stack>" +
    weekCard(gamesHere) +
    '<section class="card stack"><h3>Coach’s focus</h3><p>' +
    esc(coachGoal(s)) +
    "</p>" +
    trendCoach(h) +
    (s.ranked.length
      ? btn(
          "Retry an example",
          () => practiceCases(s.ranked[0]),
          "rotate-ccw",
          "primary",
        )
      : btn("Open training", () => navigate("Training"), "graduation-cap")) +
    "<small>Recommendations use your selected history. Imported, bot and ChessLab games can be viewed separately.</small></section></div></div></div>"
  );
}
function timeline(buckets) {
  const key = {
    Score: "score",
    Accuracy: "accuracy",
    "Errors per 100": "rate",
    Games: "total",
  }[coachMetric];
  const max =
    key === "total" || key === "rate"
      ? Math.max(1, ...buckets.map((b) => b[key] || 0))
      : 100;
  return (
    "<div class=coachTimeline>" +
    buckets
      .map((b, i) => {
        const value = b[key],
          label =
            value == null
              ? "—"
              : value + (["accuracy", "score"].includes(key) ? "%" : "");
        const title =
          dateLabel(b.from) +
          " – " +
          dateLabel(b.to - 1) +
          " · " +
          label +
          " · " +
          b.total +
          " games";
        return (
          '<button title="' +
          esc(title) +
          '" aria-label="' +
          esc(title) +
          '" ' +
          act(() => periodGames(b)) +
          "><b>" +
          label +
          '</b><span><i style="height:' +
          (value == null ? 0 : Math.max(1, (value * 100) / max)) +
          '%"></i></span><small>' +
          (buckets.length > 6 && i % 2 && i !== buckets.length - 1
            ? ""
            : new Date(b.from).toLocaleDateString(undefined, {
                month: "short",
                ...(coachRange === "12 months"
                  ? { year: "2-digit" }
                  : { day: "numeric" }),
              })) +
          "</small></button>"
        );
      })
      .join("") +
    "</div>"
  );
}
function periodGames(s) {
  modal(
    dateLabel(s.from) + " – " + dateLabel(s.to - 1),
    "<p>" +
      s.total +
      " games · " +
      s.reviewed +
      " reviewed · " +
      percentLabel(s.score) +
      " score</p>" +
      '<div class="stack scroll" style="max-height:50vh">' +
      s.list
        .slice(0, 60)
        .map((x) =>
          btn(
            esc(
              dateLabel(x.date) +
                " · " +
                x.white +
                " vs " +
                x.black +
                " · " +
                x.result,
            ),
            () => {
              close();
              study(x);
            },
            "",
            "tiny",
          ),
        )
        .join("") +
      "</div>" +
      (s.list.length > 60 ? "<small>Showing the latest 60 games.</small>" : ""),
  );
}
function showCases(t) {
  modal(
    esc(t.name),
    "<small>Most costly moves first. Open the position before the move or try it again.</small>" +
      '<div class="stack scroll" style="max-height:55vh">' +
      t.cases
        .slice(0, 40)
        .map(
          ({ x, i, r }) =>
            '<div class="card stack"><small>' +
            esc(
              dateLabel(x.date) +
                " · " +
                x.white +
                " vs " +
                x.black +
                " · " +
                r.phase,
            ) +
            "</small><b>" +
            esc(x.moves[i] + " → " + r.best) +
            " · " +
            Math.round(r.loss) +
            " points lost</b>" +
            row(
              btn(
                "Open position",
                () => {
                  close();
                  study(x, i);
                },
                "eye",
                "tiny",
              ) +
                btn(
                  "Retry",
                  () => {
                    close();
                    retry(x, i);
                  },
                  "target",
                  "tiny",
                ),
            ) +
            "</div>",
        )
        .join("") +
      "</div>" +
      (t.cases.length > 40
        ? "<small>Showing the 40 largest losses.</small>"
        : ""),
  );
}
function practiceCases(t, index = 0) {
  const { x, i } = t.cases[index];
  retry(x, i);
  lesson.pattern = { t, index };
  panel();
}
function patternTools(l) {
  const { t, index } = l.pattern;
  return (
    '<div class="card stack"><b>' +
    esc(t.name) +
    " · " +
    (index + 1) +
    " / " +
    t.cases.length +
    "</b>" +
    (l.done && index + 1 < t.cases.length
      ? btn(
          "Next example",
          () => practiceCases(t, index + 1),
          "arrow-right",
          "primary",
        )
      : "") +
    btn("Back to dashboard", () => navigate("My coach"), "arrow-left") +
    "</div>"
  );
}
function weekCard(source) {
  const w = weekly(source, cfg.sessions || [], weekOffset);
  const a = w.current,
    b = w.previous;
  const date = dateLabel(w.from) + " – " + dateLabel(w.to - 1);
  const compare = weekOffset
    ? "Previous Monday–Sunday"
    : "Same portion of last week";
  const lines = [
    ["Games", a.total, b.total],
    ["Score", percentLabel(a.score), percentLabel(b.score)],
    ["Accuracy", percentLabel(a.accuracy), percentLabel(b.accuracy)],
    ["Reviewed", a.reviewed, b.reviewed],
    ["Errors / 100", a.rate ?? "—", b.rate ?? "—"],
    ["Blunders", a.blunders, b.blunders],
    ["Drills", a.drills, b.drills],
    ["Unassisted", a.clean, b.clean],
  ];
  const goal = coachGoal(a);
  const plan = a.ranked.length
    ? "Retry " +
      Math.min(3, a.ranked[0].cases.length) +
      (a.ranked[0].cases.length === 1 ? " position on " : " positions on ") +
      a.ranked[0].name.toLowerCase() +
      " and aim for one unassisted solve."
    : a.total && !a.reviewed
      ? "Queue your latest games for review."
      : "Solve three guided drills, then play a game.";
  const summary = [
    "ChessLab · Weekly improvement report",
    date + " · " + coachSource + (weekOffset ? "" : " · in progress"),
    "Comparison · " + compare,
    pace(a.list).summary,
    ...lines.map(([name, x, y]) => name + " · " + x + " (previous " + y + ")"),
    "Drills include all training. Accuracy and errors use reviewed moves only.",
    ...a.ranked
      .filter((t) => t.count >= 2)
      .slice(0, 3)
      .map((t) => t.name + " in " + t.count + " distinct games."),
    goal,
    "Next step · " + plan,
  ].join("\n");
  const draft = coachDrafts.get(summary);
  const text =
    summary + (draft?.text ? "\n\nLocal AI coach\n" + draft.text : "");
  const ai = () =>
    draftCoaching(
      summary,
      "Compare weeks with observations and suggest a specific thinking exercise. Mention limited data.",
    );
  return (
    '<section class="card stack weeklyCoach">' +
    row(
      "<h3>Weekly report</h3>" +
        sp +
        mini(
          "chevron-left",
          () => {
            weekOffset++;
            pages();
          },
          "Earlier week",
        ) +
        (weekOffset
          ? mini(
              "chevron-right",
              () => {
                weekOffset--;
                pages();
              },
              "Later week",
            )
          : ""),
    ) +
    "<b>" +
    esc(date) +
    "</b><small>" +
    esc(coachSource) +
    " · " +
    compare +
    ". Training includes all drills. The history filter applies to the trend chart and focus.</small>" +
    "<table><thead><tr><th>Metric</th><th>" +
    (weekOffset ? "Selected" : "This week") +
    "</th><th>Previous</th></tr></thead><tbody>" +
    lines
      .map(
        ([k, x, y]) =>
          "<tr><td>" + k + "</td><td>" + x + "</td><td>" + y + "</td></tr>",
      )
      .join("") +
    "</tbody></table><p>" +
    esc(goal) +
    "</p><small>" +
    esc(plan) +
    "</small>" +
    (a.ranked.length
      ? btn(
          "Practice weekly focus",
          () => practiceCases(a.ranked[0]),
          "target",
          "tiny",
        )
      : "") +
    (draft?.text
      ? "<div class=coachDraft><b>Local AI coach</b><p>" +
        esc(draft.text) +
        "</p></div>"
      : draft?.error
        ? "<small>Local model unavailable. Your measured report is still here.</small>"
        : "") +
    row(
      (a.total || a.drills
        ? btn(
            draft?.busy
              ? "Writing…"
              : draft?.text
                ? "Regenerate"
                : "AI commentary",
            ai,
            "sparkles",
            "tiny",
          )
        : "") +
        btn(
          "Read aloud",
          () => {
            if (cfg.silent) return notice("Turn on sound in Settings.");
            unlockVoice();
            readNote(draft?.text || goal + " " + plan);
          },
          "volume-2",
          "tiny",
        ) +
        btn(
          "Save report",
          () => {
            const link = document.createElement("a");
            link.href = URL.createObjectURL(
              new Blob([text], { type: "text/plain;charset=utf-8" }),
            );
            link.download =
              "ChessLab-week-" +
              new Date(w.from).toLocaleDateString("sv-SE") +
              ".txt";
            link.click();
            setTimeout(() => URL.revokeObjectURL(link.href), 2000);
          },
          "download",
          "tiny",
        ),
      "wrap",
    ) +
    (weekOffset
      ? btn(
          "Current week",
          () => {
            weekOffset = 0;
            pages();
          },
          "calendar-days",
          "tiny",
        )
      : "") +
    "</section>"
  );
}

function stats() {
  let a = games.filter((x) => x.me && x.result && x.result !== "*"),
    rates = a
      .slice()
      .reverse()
      .map(
        (x) =>
          x[color(x.me) + "Elo"] ||
          x[color(other(x.me)) + "Elo"] + 220 * outcome(x),
      )
      .filter(Boolean),
    r = a.flatMap((x) => (x.report || []).filter((r) => r.side === x.me));
  let record = (b) =>
    [1, 0, -1]
      .map((o, i) => {
        let n = b.filter((x) => outcome(x) === o).length;
        return (
          n +
          [" W", " D", " L"][i] +
          (b.length ? " (" + Math.round((100 * n) / b.length) + "%)" : "")
        );
      })
      .join(" · ");
  let table = (t, arr, f) =>
    '<div class="card stack"><h3>' +
    t +
    "</h3>" +
    group(arr, f)
      .slice(0, 20)
      .map(([k, b]) =>
        row(
          "<div>" +
            esc(k) +
            "</div><small>" +
            (arr === a ? record(b) : b.length) +
            "</small>",
          "end",
        ),
      )
      .join("") +
    "</div>";
  return (
    '<div class=stack><div class="card stack"><h2>' +
    (rates.length
      ? estimate() + " estimated Elo"
      : "Play or import games to build your rating") +
    "</h2>" +
    ratingsPanel() +
    record(a) +
    " · " +
    (r.length ? accuracy(r) + "% accuracy" : "Review games for accuracy") +
    plot(
      rates.map((v) => v - avg(rates)),
      (i) => notice("Rating " + rates[i]),
    ) +
    "<small>Recent playing strength combines public ratings with bot results. Bot estimates are uncalibrated.</small></div><div class=grid>" +
    table("Color", a, (x) => color(x.me)) +
    table("Time control", a, (x) => x.time) +
    table("Recurring mistakes", mistakes(), weakness) +
    table("Openings", a, (x) => opening(x.moves).split(":")[0]) +
    "</div></div>"
  );
}
let filter = "",
  stars = false,
  limit = 40;
function favoriteButton(x, action) {
  return btn(
    "",
    action,
    "heart",
    "flat favorite" + (x.star ? " loved" : ""),
    x.star ? "Unfavorite" : "Favorite",
  );
}
function resultLabel(x) {
  if (x.result === "1/2-1/2") return "Draw · ½–½";
  if (!["w", "b"].includes(x.me) || !["1-0", "0-1"].includes(x.result))
    return esc(x.result);
  const won = outcome(x) === 1;
  return (
    '<strong class="gameResult ' +
    (won ? "won" : "lost") +
    '">' +
    (won ? "Won" : "Lost") +
    " · " +
    esc(x.result) +
    "</strong>"
  );
}
function library() {
  $("#list").innerHTML =
    games
      .filter(
        (x) =>
          (!stars || x.star) &&
          [
            x.white,
            x.black,
            x.notes,
            x.time,
            x.result,
            x.url,
            opening(x.moves),
            new Date(x.date).toLocaleDateString(),
          ]
            .join(" ")
            .toLowerCase()
            .includes(filter),
      )
      .slice(0, limit)
      .map(
        (x) =>
          '<div class="card stack">' +
          row(
            "<b>" +
              esc(x.white + " vs " + x.black) +
              "</b>" +
              sp +
              favoriteButton(x, () => {
                x.star = !x.star;
                persist(x);
                library();
              }),
          ) +
          "<small>" +
          new Date(x.date).toLocaleDateString() +
          " · " +
          esc(x.time) +
          " · " +
          resultLabel(x) +
          "<br>" +
          esc(opening(x.moves)) +
          "</small>" +
          row(
            btn("Analyze", () => study(x), "chart-spline") +
              (x.bot != null && x.result === "*"
                ? btn("Resume", () => {
                    friend = false;
                    begin(x);
                  })
                : "") +
              resumeButton(x) +
              (x.report ? "Reviewed" : ""),
          ) +
          "</div>",
      )
      .join("") +
    (games.length > limit
      ? btn("Load more", () => {
          limit += 40;
          library();
        })
      : "");
  paint();
}
function pages() {
  $("#page").innerHTML =
    view === "My coach"
      ? coachPage()
      : view === "Statistics"
        ? stats()
        : view === "Library"
          ? "<div class=stack>" +
            row(
              field(
                "filter",
                filter,
                "Search players, openings, dates, URLs or notes",
              ) +
                btn(
                  "Favorites",
                  () => {
                    stars = !stars;
                    pages();
                  },
                  "heart",
                  stars ? "active loved" : "",
                ) +
                mini(
                  "brain",
                  () => navigate("My coach"),
                  "Review queue and coaching",
                ) +
                mini("cloud", cloudDialog, "Cloud sync") +
                mini("archive", backups, "Backup or restore"),
            ) +
            "<div class=grid id=list></div></div>"
          : '<div class=grid><div class="stack card"><h2>Chess.com</h2><p>Connect a username to sync public standard games on startup and every hour. Paste a game link after syncing to open it.</p>' +
            field("username", cfg.username, "Chess.com username") +
            btn(
              "Sync games",
              () => sync($("#username").value.trim()),
              "refresh-cw",
              "primary",
            ) +
            btn("Disconnect", () => {
              cfg.username = "";
              save();
              pages();
            }) +
            "<small id=status>" +
            esc(syncText) +
            "</small>" +
            field("url", "", "Chess.com game URL") +
            btn("Open game", openURL) +
            '</div><div class="card stack"><h2>Paste PGN or FEN</h2><textarea id=pgn rows=9></textarea>' +
            btn("Analyze", () => {
              let t = $("#pgn").value.trim();
              if (validateFen(t).ok)
                study({ start: t, moves: [], white: profile, black: "Study" });
              else {
                let x = parsePGN(t);
                persist(x);
                study(x);
              }
            }) +
            "</div></div>";
  if (view === "Library") {
    $("#filter").oninput = (e) => {
      filter = e.target.value.toLowerCase();
      library();
    };
    library();
  }
  paint();
}
function parsePGN(t) {
  let p = new Chess();
  p.loadPgn(t);
  if (!p.history().length) throw Error("No playable moves found");
  let h = p.getHeaders();
  return {
    id: uid(),
    owner: profile,
    date: Date.now(),
    start: h.FEN || start,
    moves: p.history(),
    white: h.White || "White",
    black: h.Black || "Black",
    result: h.Result || "*",
    time: h.TimeControl || "Unlimited",
  };
}
let syncing = false;
async function sync(name) {
  if (syncing || !name) return;
  cfg.username = name.toLowerCase();
  save();
  syncing = true;
  let update = (t) => {
    syncText = t;
    if ($("#status")) $("#status").textContent = t;
  };
  let get = async (month) => {
    let r = await fetch(
      "/api/archive/" + encodeURIComponent(name) + "?month=" + month,
    );
    if (!r.ok)
      throw Error("Archive unavailable. Check the username or retry later.");
    return r.json();
  };
  try {
    checkpoint("Before import");
    update("Fetching months…");
    let months = (await get("archives")).archives.reverse(),
      seen = new Set(games.map((x) => x.url)),
      count = 0,
      skip = 0;
    for (let url of months) {
      if (cfg.username !== name.toLowerCase()) break;
      let month = url.slice(-7);
      if (cfg.synced?.[name + month] && months.indexOf(url) > 1) continue;
      update(month + " · " + count + " new games");
      let batch = [];
      for (let item of (await get(month)).games) {
        if (seen.has(item.url) || item.rules !== "chess") continue;
        try {
          let x = parsePGN(item.pgn);
          Object.assign(x, {
            url: item.url,
            date: item.end_time * 1000,
            me: item.white.username.toLowerCase() === cfg.username ? "w" : "b",
            whiteElo: item.white.rating,
            blackElo: item.black.rating,
            time: item.time_class,
          });
          batch.push(x);
          seen.add(item.url);
        } catch {
          skip++;
        }
      }
      for (const x of batch) privateSync?.localGame(x);
      await db.setMany(batch.map((x) => [x.id, x]));
      games.push(...batch);
      queueReviews(batch, true);
      count += batch.length;
      games.sort((a, b) => b.date - a.date);
      cfg.synced ??= {};
      cfg.synced[name + month] = true;
      save();
    }
    update(
      count +
        " added · " +
        skip +
        " unreadable · " +
        new Date().toLocaleTimeString(),
    );
  } catch (e) {
    update(e.message);
  } finally {
    syncing = false;
    if (view === "Library") library();
  }
}
async function openURL() {
  let url = $("#url").value,
    id = url.match(/(?:live|daily)\/(\d+)/)?.[1];
  if (!id) return notice("Enter a live or daily game link");
  let x = games.find((x) => x.url?.endsWith("/" + id));
  if (x) return study(x);
  notice("Sync a player in this game first, or paste its PGN.");
}

let topic = "Plan",
  query = "",
  rep = false;
let treeGraph,
  treeLoading = false,
  treeStats = [],
  treeError = "",
  treeOnly = false;
const bookmarks = () => lines.filter((x) => cfg.rep?.includes(x.name));
const repertoire = () => [...bookmarks(), ...customLines(cfg.customPGN)];
let lastBookKey, bookMap;
function bookRoutes() {
  const id = JSON.stringify([
    lines.length,
    cfg.rep,
    (cfg.customPGN || []).map((x) => x.id),
  ]);
  if (id !== lastBookKey) {
    bookMap = savedTree(repertoire());
    lastBookKey = id;
  }
  return bookMap;
}
function openTree(moves = []) {
  topic = "Tree";
  view = "Training";
  state = "tree";
  lesson = null;
  g = {};
  ori = color(repertoireSide);
  c = new Chess();
  for (const m of moves) c.move(m);
  render();
  if (!treeLoading) loadTree();
}
async function loadTree() {
  treeLoading = true;
  treeError = "";
  treeStats = [];
  try {
    if (!treeGraph) {
      const data = await (await fetch("positions.json")).json();
      treeGraph = tree(data.positions, data.paths, lines);
    }
    const records = [];
    for (const x of games) {
      if (!playable(x) || (x.start && x.start !== start)) continue;
      try {
        records.push([x, route(x.moves, 40)]);
      } catch {}
      if (records.length % 16 === 0) await new Promise((r) => setTimeout(r, 1));
    }
    treeStats = records;
  } catch (err) {
    treeError = "Could not load the position index.";
  } finally {
    treeLoading = false;
    if (state === "tree") panel();
  }
}
function savePGN(source) {
  const list = readPGN(source);
  cfg.customPGN ??= [];
  for (const e of list)
    if (!cfg.customPGN.some((x) => x.source === e.source))
      cfg.customPGN.push({ ...e, id: uid() });
  save();
  close();
  panel();
  notice(list.length + " PGN records read");
}
function repertoireFiles() {
  const entries = cfg.customPGN || [];
  modal(
    "Repertoire PGN",
    "<small>Paste a standard opening PGN, including comments and variations, or open a file. Export includes bookmarked lines.</small>" +
      '<textarea id=bookPGN rows=4 placeholder="1. e4 e5 (1... c5) 2. Nf3 *"></textarea>' +
      '<input type=file accept=".pgn,.txt" ' +
      act(async (el) => {
        if (el.files[0]) $("#bookPGN").value = await el.files[0].text();
      }, "onchange") +
      ">" +
      row(
        btn(
          "Import PGN",
          () => savePGN($("#bookPGN").value),
          "upload",
          "primary",
        ) +
          btn(
            "Export PGN",
            () => {
              const text = exportPGN(entries, bookmarks());
              if (!text) return notice("Bookmark or save a line first");
              const a = document.createElement("a");
              a.href = URL.createObjectURL(
                new Blob([text], { type: "application/x-chess-pgn" }),
              );
              a.download = "ChessLab-repertoire.pgn";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 5000);
            },
            "download",
          ),
        "wrap",
      ) +
      '<div class="stack scroll" style="max-height:32vh">' +
      entries
        .map(
          (e) =>
            '<div class="card stack"><small>' +
            esc(e.name + " · " + e.moves.join(" ")) +
            "</small>" +
            row(
              btn(
                "View PGN",
                () => ($("#bookPGN").value = e.source),
                "",
                "tiny",
              ) +
                btn(
                  "Open",
                  () => {
                    close();
                    openTree(e.moves);
                  },
                  "",
                  "tiny",
                ) +
                btn(
                  "Remove",
                  () => {
                    if (confirm("Remove this custom PGN and its variations?")) {
                      cfg.customPGN = entries.filter((x) => x.id !== e.id);
                      save();
                      repertoireFiles();
                      panel();
                    }
                  },
                  "",
                  "tiny",
                ),
              "wrap",
            ) +
            "</div>",
        )
        .join("") +
      "</div>",
  );
}
function branchChoices(l) {
  const k = positionKey(c.fen()),
    mine = bookRoutes().get(k) || new Map(),
    catalog = treeGraph?.get(k) || new Map();
  return [...new Set([...mine.keys(), ...(!l.treeOnly ? catalog.keys() : [])])];
}
function prepareBranch(l) {
  const choices = branchChoices(l);
  l.accept = choices;
  l.moves = choices.length ? [choices[0]] : [];
}
function treePanel() {
  const k = positionKey(c.fen()),
    saved = bookRoutes(),
    mine = saved.get(k) || new Map(),
    hist = c.history(),
    dev = departure(route(hist), hist, saved);
  const stats = branchStats(treeStats, k),
    catalog = treeGraph?.get(k) || new Map();
  const choices = [
    ...new Set([...mine.keys(), ...catalog.keys(), ...stats.keys()]),
  ]
    .filter((s) => !treeOnly || mine.has(s))
    .sort(
      (a, b) =>
        Number(mine.has(b)) - Number(mine.has(a)) ||
        (stats.get(b)?.total || 0) - (stats.get(a)?.total || 0) ||
        (catalog.get(b)?.count || 0) - (catalog.get(a)?.count || 0),
    );
  const train = (side) => {
    const options = [
      ...new Set([...mine.keys(), ...(!treeOnly ? catalog.keys() : [])]),
    ].filter((s) => {
      if (c.turn() === side) return true;
      const k = positionKey(new Chess(c.fen()).move(s).after);
      return saved.get(k)?.size || (!treeOnly && treeGraph?.get(k)?.size);
    });
    if (!options.length)
      return notice("Go back one move or include all branches.");
    const moves = [pickOne(options)],
      p = new Chess(c.fen());
    if (side !== p.turn()) p.move(moves[0]);
    const back = c.history();
    drill("Tree practice · " + color(side), p.fen(), moves, true);
    lesson.treePath = back;
    lesson.treeOnly = treeOnly;
    lesson.feedback =
      "Play a " +
      (treeOnly ? "saved" : "catalog or saved") +
      " move. Replies are randomized.";
    prepareBranch(lesson);
    panel();
  };
  return (
    '<div class="stack academy"><h3>Repertoire tree</h3>' +
    row(
      btn("Training menu", training, "arrow-left", "tiny") +
        btn("PGN", repertoireFiles, "file-text", "tiny") +
        btn(
          treeOnly ? "Show all" : "Saved only",
          () => {
            treeOnly = !treeOnly;
            panel();
          },
          "",
          "tiny",
        ),
      "wrap",
    ) +
    row(
      btn(
        "Start",
        () => {
          c.reset();
          board();
          panel();
        },
        "",
        "tiny",
      ) +
        btn(
          "Back",
          () => {
            c.undo();
            board();
            panel();
          },
          "undo",
          "tiny",
        ) +
        (hist.length
          ? btn(
              "Save line",
              () =>
                modal(
                  "Save line",
                  "<p>" +
                    esc(hist.join(" ")) +
                    "</p>" +
                    field("bookNote", "", "Annotation for this position") +
                    btn(
                      "Save to repertoire",
                      () => savePGN(makePGN(hist, $("#bookNote").value)),
                      "bookmark",
                      "primary",
                    ),
                ),
              "bookmark",
              "tiny",
            )
          : ""),
      "wrap",
    ) +
    "<b>" +
    esc(hist.join(" ") || "Starting position") +
    "</b>" +
    (dev
      ? '<div class="card"><b>First departure · ' +
        esc(dev.played) +
        "</b><p>Saved moves · " +
        esc(dev.expected.join(", ")) +
        "</p>" +
        btn(
          "Go to departure",
          () => {
            while (c.history().length > dev.i) c.undo();
            board();
            panel();
          },
          "",
          "tiny",
        ) +
        "</div>"
      : "") +
    row(
      btn("Train White", () => train("w"), "", "tiny") +
        btn("Train Black", () => train("b"), "", "tiny"),
      "wrap",
    ) +
    "<small>Move on the board or choose a branch. ★ saved · Your wins / draws / losses across move orders, first 40 plies. " +
    esc(
      treeError ||
        (treeLoading
          ? "Indexing games…"
          : treeStats.length + " games indexed."),
    ) +
    "</small>" +
    (choices
      .map((s) => {
        const x = stats.get(s);
        return row(
          btn(
            esc((mine.has(s) ? "★ " : "") + s),
            () => {
              c.move(s);
              board();
              panel();
            },
            "",
            mine.has(s) ? "primary tiny" : "tiny",
          ) +
            sp +
            "<small>" +
            (x
              ? [x.wins, x.draws, x.losses].join(" / ") +
                " · " +
                x.total +
                " games"
              : "0 games") +
            "</small>",
        );
      })
      .join("") ||
      "<small>No matching branches. Play a move to extend the tree.</small>") +
    "</div>"
  );
}
function gameDeparture() {
  if (
    branch ||
    g.start !== start ||
    !g.moves?.length ||
    (!cfg.rep?.length && !cfg.customPGN?.length)
  )
    return "";
  const map = bookRoutes();
  if (!map.size) return "";
  const dev = departure(route(g.moves), g.moves, map, g.me);
  return dev
    ? '<div class="card stack"><b>First repertoire departure · ' +
        esc(dev.played) +
        "</b><small>Saved · " +
        esc(dev.expected.join(" ")) +
        "</small>" +
        btn("Compare opening", () => jump(dev.i), "", "tiny") +
        "</div>"
    : "";
}

let schoolColor = "w",
  lastEnding = -1;
function endSchool() {
  modal(
    "Endgame school",
    "<small>First find a move, then play the position out against a bot. Starter positions use offline tablebase results. Practice play uses Stockfish.</small>" +
      select(
        ["White", "Black"],
        schoolColor === "w" ? "White" : "Black",
        (s) => (schoolColor = s === "White" ? "w" : "b"),
      ) +
      '<div class="stack scroll" style="max-height:54vh">' +
      Object.entries(schools)
        .map(
          ([name, [tip]]) =>
            '<div class="card stack"><b>' +
            name +
            "</b><small>" +
            esc(tip) +
            "</small>" +
            btn(
              "Practice " + name,
              () => schoolDrill(name, schoolColor),
              "play",
              "tiny",
            ) +
            "</div>",
        )
        .join("") +
      "</div>" +
      btn(
        "Random exam",
        () =>
          schoolDrill(pickOne(Object.keys(schools)), pickOne(["w", "b"]), true),
        "shuffle",
        "primary",
      ),
  );
}
async function schoolDrill(name, side, exam = false) {
  const data = await (await fetch("ending-answers.json")).json();
  const choices = Array.from({ length: 6 }, (_, i) =>
    ending(name, side, i),
  ).filter((x) => x.fen !== lastEnding);
  const { tip, fen } = pickOne(choices);
  const { moves, category } = data[fen];
  let options = [...moves];
  if (name === "Finish the mate")
    options = options.filter((m) => m.endsWith("#"));
  if (name === "Pawn races") options = options.filter((m) => /^[a-h]/.test(m));
  if (name === "Key squares") {
    const p = new Chess(fen),
      pawn = p.findPiece({ type: "p", color: side })[0];
    options = options.filter(
      (s) =>
        s.startsWith("K") &&
        Math.abs(s.charCodeAt(1) - pawn.charCodeAt(0)) <= 1 &&
        +s[2] === +pawn[1] + (side === "w" ? 2 : -2),
    );
  }
  if (name === "Philidor")
    options.sort(
      (a, b) =>
        Number(b.startsWith("R") && b[2] === (side === "w" ? "3" : "6")) -
        Number(a.startsWith("R") && a[2] === (side === "w" ? "3" : "6")),
    );
  if (!options.length) throw Error("No verified exercise available.");
  lastEnding = fen;
  close();
  drill(name, fen, [options[0]]);
  lesson.accept = options;
  lesson.school = { tip, side, exam, accept: options };
  lesson.feedback =
    (name === "Finish the mate"
      ? "Deliver mate in one."
      : name === "Pawn races"
        ? "Advance a pawn while keeping the win."
        : name === "Key squares"
          ? "Move your king to a winning key square."
          : category === "win"
            ? "Keep the win."
            : "Hold the draw.") + (exam ? "" : " " + tip);
  panel();
}
function schoolTools(l) {
  return (
    '<div class="card stack"><b>Verified · offline tablebase</b>' +
    (l.done
      ? "<p>" +
        esc(l.school.tip) +
        "</p><small>Accepted · " +
        esc(l.accept.join(", ")) +
        "</small>" +
        btn(
          "Next ending",
          () =>
            schoolDrill(
              l.school.exam ? pickOne(Object.keys(schools)) : l.name,
              l.school.exam ? pickOne(["w", "b"]) : l.school.side,
              l.school.exam,
            ),
          "shuffle",
          "primary",
        )
      : "") +
    btn(
      "Play it out",
      () => {
        friend = false;
        lesson = null;
        begin(game(l.start, [], l.school.side));
      },
      "play",
    ) +
    btn("Endgame school", endSchool, "graduation-cap", "tiny") +
    "</div>"
  );
}
function tableCheck() {
  const fen = c.fen();
  modal(
    "Check tablebase",
    "<p>Send only this position to the public Lichess tablebase service? An internet connection is required. Until verified, evaluations are engine estimates.</p>" +
      btn(
        "Check this position",
        async () => {
          modal("Checking tablebase", "Looking up the position…");
          const gate = dialog.firstElementChild;
          let result;
          try {
            const res = await fetch(
              "/api/tablebase?fen=" + encodeURIComponent(fen),
              { signal: AbortSignal.timeout(9000) },
            );
            if (!res.ok) throw Error();
            const answer = await res.json(),
              good = solutions(new Chess(fen), answer);
            if (
              !good.length ||
              !["win", "draw", "loss"].includes(answer.category)
            )
              throw Error();
            result =
              "<b>Tablebase · " +
              esc(answer.category) +
              " for " +
              color(new Chess(fen).turn()) +
              "</b><p>Moves preserving the result · " +
              esc(good.join(", ")) +
              "</p>";
          } catch {
            result =
              "Engine only · tablebase unavailable or position outside coverage.";
          }
          if (
            dialog.open &&
            gate === dialog.firstElementChild &&
            fen === c.fen()
          )
            modal("Endgame result", result);
        },
        "cloud",
        "primary",
      ),
  );
}

async function diagnosisReport() {
  const selected = coachHistoryData(
    games.filter(
      (x) =>
        playable(x) &&
        (coachSource === "All games" || gameSource(x) === coachSource),
    ),
    coachRange,
  ).now.list;
  modal("Tactical diagnosis", "Inspecting your reviewed moves…");
  const gate = dialog.firstElementChild,
    groups = new Map();
  for (const [j, x] of selected.entries()) {
    if (!x.report?.length) continue;
    let p,
      n = 0;
    for (const [i, r] of x.report.entries()) {
      if (
        r?.side !== x.me ||
        !Number.isFinite(r.loss) ||
        r.loss < 5 ||
        i < (x.base || 0)
      )
        continue;
      let name = r.motif;
      if (!name) {
        try {
          p ??= new Chess(x.start);
          while (n < i) p.move(x.moves[n++]);
          name = diagnose(p.fen(), r.line);
        } catch {
          name = "General calculation";
        }
      }
      if (!Object.hasOwn(lessons, name)) name = "General calculation";
      if (!groups.has(name))
        groups.set(name, { name, cases: [], ids: new Set() });
      const group = groups.get(name);
      group.cases.push({ x, i, r });
      group.ids.add(x.id);
    }
    if (j % 8 === 0) {
      await new Promise((r) => setTimeout(r, 1));
      if (!dialog.open || gate !== dialog.firstElementChild) return;
    }
  }
  const cards = [...groups.values()].sort((a, b) => b.ids.size - a.ids.size);
  modal(
    "Tactical diagnosis",
    "<small>Patterns in Stockfish alternatives to your costly moves. A pattern suggests a practice topic, not a proven cause. Unclear lines go to general calculation.</small>" +
      '<div class="stack scroll" style="max-height:55vh">' +
      (cards
        .map(
          (t) =>
            '<section class="card stack"><b>' +
            esc(t.name) +
            " · " +
            t.cases.length +
            " positions across " +
            t.ids.size +
            " games</b><small>" +
            esc(lessons[t.name]) +
            "</small>" +
            row(
              btn("Inspect", () => showCases(t), "search", "tiny") +
                btn(
                  "Train " + t.name,
                  () => {
                    close();
                    practiceCases(t);
                  },
                  "play",
                  "tiny",
                ),
              "wrap",
            ) +
            "</section>",
        )
        .join("") ||
        "<p>No costly moves found in this selection. Review games to populate this list.</p>") +
      "</div>",
  );
}
function schedule() {
  const a = mistakes(),
    step = chooseStep(a, weakness, cfg.sessions);
  const upcoming = dueLines("w").length + dueLines("b").length;
  const days = weeklyPlan(
    cfg.academyMinutes || 10,
    cfg.sessions,
    step.focus,
    step.due,
    upcoming,
    Date.now(),
    cfg.academySince,
  );
  return days;
}
function weeklyMenu() {
  const duration = cfg.academyMinutes || 10;
  const days = schedule(),
    current = cfg.timed;
  const summary = days
    .map(
      (d, i) =>
        '<div class="card stack"><b>' +
        esc(
          i === 0
            ? "Today" + (d.missed ? " · missed work carried forward" : "")
            : new Date(d.date).toLocaleDateString(undefined, {
                weekday: "long",
                day: "numeric",
                month: "short",
              }),
        ) +
        "</b>" +
        d.parts
          .map(
            (b) =>
              "<small><strong>" +
              b.minutes +
              " min · " +
              esc(b.mode) +
              "</strong> — " +
              esc(b.reason) +
              "</small>",
          )
          .join("") +
        "</div>",
    )
    .join("");
  modal(
    "Weekly academy",
    "<small>Unfinished days roll forward. The plan adapts to mistakes, saved openings and new drills. The timer includes thinking time. Finish the current position when time expires.</small>" +
      (current
        ? row(
            btn("Resume session", academyNext, "play", "primary") +
              btn("End session", finishAcademy, "", "tiny"),
            "wrap",
          )
        : row(
            select(["10 min", "20 min", "30 min"], duration + " min", (v) => {
              cfg.academyMinutes = parseInt(v);
              saveLocal();
              weeklyMenu();
            }) +
              btn(
                "Start session",
                () => {
                  cfg.academySince ??= Date.now();
                  cfg.timed = {
                    ...days[0],
                    started: Date.now(),
                    spent: 0,
                    solved: 0,
                  };
                  save();
                  academyNext();
                },
                "play",
                "primary",
              ),
            "wrap",
          )) +
      '<div class="stack scroll" style="max-height:50vh">' +
      summary +
      "</div>",
  );
}
function sessionPart(t) {
  let remaining = t.spent + (t.tick ? Date.now() - t.tick : 0);
  for (const b of t.parts) {
    remaining -= b.minutes * 60000;
    if (remaining < 0) return b;
  }
}
function pauseAcademy() {
  const t = cfg.timed;
  if (t?.tick) {
    t.spent += Math.max(0, Date.now() - t.tick);
    delete t.tick;
    saveLocal();
  }
}
if (cfg.timed) delete cfg.timed.tick;
window.addEventListener("pagehide", pauseAcademy);
function finishAcademy() {
  const t = cfg.timed;
  if (!t) return;
  pauseAcademy();
  delete cfg.timed;
  saveLocal();
  training();
  modal(
    "Session summary",
    "<b>" +
      t.solved +
      " completed · " +
      Math.round(t.spent / 60000) +
      " min</b><p>Check My coach for results on new positions and subsequent games.</p>" +
      btn(
        "View progress",
        () => {
          close();
          progressReport();
        },
        "chart-column",
        "primary",
      ),
  );
}
async function academyNext() {
  pauseAcademy();
  const t = cfg.timed,
    b = sessionPart(t);
  if (!b) return finishAcademy();
  const previous = lesson;
  const list = mistakes().filter((r) => !r.due || r.due <= Date.now());
  const step = chooseStep(list, weakness, cfg.sessions);
  const opening = [
    ...dueLines("w").map((a) => ({ ...a, side: "w" })),
    ...dueLines("b").map((a) => ({ ...a, side: "b" })),
  ];
  close();
  if (b.mode === "Review" && step.retry) retry(step.retry.x, step.retry.i);
  else if (b.mode === "Openings" && opening.length)
    startLine(opening[0].x, opening[0].side);
  else if (b.mode === "Endgame")
    await schoolDrill(pickOne(Object.keys(schools)), pickOne(["w", "b"]));
  else
    await generateLesson(
      ["Review", "Openings"].includes(b.mode) ? step.mode : b.mode,
    );
  if (!lesson || lesson === previous || cfg.timed !== t) return;
  t.tick = Date.now();
  lesson.timed = b;
  saveLocal();
  panel();
}
function academyTime() {
  const t = cfg.timed;
  if (!t) return "";
  const ms =
    t.parts.reduce((sum, p) => sum + p.minutes * 60000, 0) -
    t.spent -
    (t.tick ? Date.now() - t.tick : 0);
  return ms <= 0
    ? "Time reached · finish this position"
    : Math.floor(ms / 60000) +
        ":" +
        String(Math.floor((ms % 60000) / 1000)).padStart(2, "0") +
        " remaining";
}
setInterval(() => {
  if (cfg.timed?.tick && (!lesson?.timed || view !== "Training"))
    pauseAcademy();
  if ($("#academyTime")) $("#academyTime").textContent = academyTime();
}, 1000);
function sessionTools(l) {
  return (
    '<div class="card stack"><b id=academyTime>' +
    academyTime() +
    "</b><small>" +
    esc(l.timed.reason) +
    "</small>" +
    (l.done
      ? btn(
          sessionPart(cfg.timed) ? "Next exercise" : "Finish session",
          academyNext,
          "arrow-right",
          "primary",
        )
      : "") +
    row(
      btn(
        "Pause session",
        () => {
          pauseAcademy();
          training();
        },
        "pause",
        "tiny",
      ) + btn("End session", finishAcademy, "", "tiny"),
      "wrap",
    ) +
    "</div>"
  );
}
function timeGroup(x) {
  const t = String(x.time || "").trim();
  if (x.pool) return x.pool;
  if (/^\d+\+\d+$/.test(t))
    return poolName(+t.split("+")[0] / 60 + " + " + t.split("+")[1]);
  if (/^\d+\//.test(t)) return "Daily";
  return /^(bullet|blitz|rapid|daily|classical|unlimited)$/i.test(t)
    ? t[0].toUpperCase() + t.slice(1).toLowerCase()
    : /^\d/.test(t)
      ? poolName(t)
      : "Unknown";
}
let impactSource = "Human",
  impactPool = "All clocks",
  impactDate = 0;
function progressReport() {
  const sessions = cfg.sessions || [];
  const anchors = [
    ...new Set(
      [
        cfg.academySince,
        ...sessions.filter((x) => x.academy).map((x) => x.academy),
      ].filter(Number.isFinite),
    ),
  ];
  const startAt = impactDate || anchors[0] || sessions[0]?.date;
  const selected = games.filter(
    (x) =>
      (impactSource === "Human" ? x.bot == null : x.bot != null) &&
      (impactPool === "All clocks" || timeGroup(x) === impactPool),
  );
  const [before, after] = impact(selected, sessions, startAt);
  const chart = (name, m) =>
    '<div class="card stack"><b>' +
    name +
    "</b><small>" +
    esc(
      new Date(m.from).toLocaleDateString() +
        " – " +
        new Date(m.to).toLocaleDateString(),
    ) +
    "</small><strong>" +
    (m.rate ?? "—") +
    " errors per 100 moves</strong><small>" +
    m.errors +
    " errors · " +
    m.positions +
    " decisions · " +
    m.reviewed +
    "/" +
    m.total +
    ' games reviewed</small><progress max="100" value="' +
    (m.rate || 0) +
    '"></progress><small>First try · ' +
    m.first +
    "/" +
    m.drills +
    " drills<br>New positions · " +
    m.clean +
    "/" +
    m.fresh +
    " first try</small></div>";
  modal(
    "Training impact",
    row(
      select(["Human", "Bots"], impactSource, (v) => {
        impactSource = v;
        progressReport();
      }) +
        select(
          [
            "All clocks",
            "Bullet",
            "Blitz",
            "Rapid",
            "Classical",
            "Daily",
            "Unlimited",
            "Unknown",
          ],
          impactPool,
          (v) => {
            impactPool = v;
            progressReport();
          },
        ),
      "wrap",
    ) +
      (anchors.length > 1
        ? select(
            anchors.map(
              (d, i) =>
                "Session " + (i + 1) + " · " + new Date(d).toLocaleDateString(),
            ),
            "Session " +
              (anchors.indexOf(startAt) + 1) +
              " · " +
              new Date(startAt).toLocaleDateString(),
            (v) => {
              impactDate = anchors[Number(v.split(" ")[1]) - 1];
              progressReport();
            },
          )
        : "") +
      (before
        ? "<small>Equal periods up to 28 days around " +
          esc(new Date(startAt).toLocaleString()) +
          ". Game filters apply to games only. Drills use up to 365 saved completions.</small>" +
          chart("Before training", before) +
          chart("After training", after) +
          (Math.min(before.positions, after.positions) < 50 ||
          Math.min(before.reviewed, after.reviewed) < 3
            ? "<b>Insufficient game data · review at least three games and 50 moves per period.</b>"
            : "<b>Change · " +
              (after.rate - before.rate).toFixed(1) +
              " errors per 100 moves</b>") +
          (Math.min(before.fresh, after.fresh) < 5
            ? "<small>Insufficient new drills for comparison · five needed per period.</small>"
            : "<small>First-try change on new drills · " +
              Math.round(
                100 * (after.clean / after.fresh - before.clean / before.fresh),
              ) +
              " percentage points</small>")
        : "<p>Complete a drill or start a weekly session to establish a comparison date.</p>") +
      "<small>Results are descriptive. Opponent strength and review coverage can affect them. Human includes imports without a bot label.</small>",
  );
}

function training() {
  pauseAcademy();
  topic = "Plan";
  state = "train";
  lesson = null;
  view = "Training";
  g = {};
  ori = "white";
  c = new Chess();
  render();
}
function trainingPanel() {
  if (state === "tree") return treePanel();
  if (lesson)
    return (
      "<h2>" +
      esc(lesson.name) +
      "</h2><p>" +
      color(c.turn()) +
      " to move</p><p>" +
      esc(lesson.feedback) +
      "</p>" +
      (state === "checking"
        ? ""
        : !lesson.done
          ? btn(
              "Hint",
              () => {
                assist(lesson);
                lesson.feedback = idea(c.fen(), lesson.moves[0]);
                panel();
                arrow(
                  c
                    .moves({ verbose: true })
                    .find((m) => m.san === lesson.moves[0]).lan,
                );
              },
              "lightbulb",
            )
          : btn("Analyze position", () =>
              study({
                start: lesson.start,
                moves: c.history(),
                white: "White",
                black: "Black",
              }),
            )) +
      (lesson.motif && lesson.done
        ? "<small>" +
          esc(lesson.motif + " · " + lessons[lesson.motif]) +
          "</small>"
        : "") +
      (lesson.timed
        ? sessionTools(lesson)
        : lesson.school
          ? schoolTools(lesson)
          : lesson.treePath
            ? btn("Return to tree", () => openTree(lesson.treePath))
            : lesson.pattern
              ? patternTools(lesson)
              : lesson.line
                ? lineActions(lesson)
                : lesson.guided
                  ? guidedTools(lesson)
                  : lesson.generated
                    ? lessonTools(lesson)
                    : "") +
      btn("Training menu", training, "arrow-left")
    );
  return (
    tabs(["Plan", "Openings", "Editor"], topic, (v) => {
      topic = v;
      panel();
      if (v === "Openings") explore();
    }) +
    (topic === "Openings"
      ? btn("Repertoire tree", () => openTree(), "network", "tiny") +
        field("query", query, "Opening, ECO or moves") +
        select(
          ["All lines", "Named", "Transpositions", "Stockfish"],
          lineKind,
          (v) => {
            lineKind = v;
            explore();
          },
        ) +
        practiceHeader() +
        btn(rep ? "All openings" : "My repertoire", () => {
          rep = !rep;
          panel();
          explore();
        }) +
        '<div id=explorer class="stack scroll"></div>'
      : topic === "Editor"
        ? editor()
        : plan())
  );
}
const mates = [
  "6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1",
  "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
  "6k1/5ppp/8/8/2B5/8/8/3Q2K1 w - - 0 1",
];
let savingDrills = false;
async function saveDrills(fen) {
  if (savingDrills) return notice("Preparing drills…");
  const game = g,
    owner = profile;
  try {
    if (
      ![
        game.start,
        ...position(game)
          .history({ verbose: true })
          .map((m) => m.after),
        c.fen(),
        ...c.history({ verbose: true }).map((m) => m.before),
      ].includes(fen)
    )
      return notice("Return to that variation first.");
    savingDrills = true;
    notice("Preparing five positions with Stockfish…");
    generator ||= engine();
    const list = [fen],
      cards = [];
    while (list.length && cards.length < 5) {
      const f = list.shift(),
        b = new Chess(f);
      if (b.isGameOver() || b.moves().length < 2) continue;
      const choices = await generator(f, 11, 3);
      if (profile !== owner) return;
      if (!choices.length) continue;
      cards.push({ fen: f, san: choices[0].line[0] });
      for (const choice of choices) {
        const child = new Chess(f);
        child.move(choice.line[0]);
        if (!list.includes(child.fen())) list.push(child.fen());
      }
    }
    cfg.reviewDrills = [
      ...cards,
      ...(cfg.reviewDrills || []).filter(
        (d) => !cards.some((x) => x.fen === d.fen),
      ),
    ].slice(0, 100);
    save();
    notice(cards.length + " drills saved to Training · Plan");
  } catch {
    notice("Unable to build drills for that position.");
  } finally {
    savingDrills = false;
  }
}
function savedDrills() {
  const cards = cfg.reviewDrills;
  if (!cards?.length) return "";
  return btn(
    "Review drills · " + cards.length,
    () => {
      const { fen, san } = cards[0];
      drill("From game review", fen, [san]);
      lesson.fromReview = true;
      lesson.feedback = "Find Stockfish’s first choice.";
      panel();
    },
    "graduation-cap",
  );
}
function guidedCard() {
  const { week, previous, today } = track(cfg.sessions);
  const goal = cfg.dailyGoal || 5;
  const details = chooseStep(mistakes(), weakness, cfg.sessions);
  const describe = (x) =>
    x.count ? x.first + "/" + x.count + " unassisted" : "No drills";
  return (
    '<section class="card stack" id=guidedPlan>' +
    row(
      "<b>Daily practice</b>" +
        sp +
        label("Goal") +
        select([3, 5, 10], goal, (n) => {
          cfg.dailyGoal = Number(n);
          save();
          panel();
        }),
    ) +
    '<progress style="width:100%;accent-color:var(--green)" value="' +
    Math.min(today.count, goal) +
    '" max="' +
    goal +
    '"></progress>' +
    "<small>Today · " +
    today.count +
    "/" +
    goal +
    " solved · " +
    today.first +
    " unassisted</small>" +
    "<b>Focus · " +
    esc(details.focus) +
    "</b><small>" +
    details.due +
    " due mistakes. Guided practice starts with your games, then generates new positions. Hints and retries count as assisted.</small>" +
    btn(
      cfg.guided
        ? "Resume guided practice"
        : today.count >= goal
          ? "Extra guided practice"
          : "Start guided practice",
      guidedNext,
      "graduation-cap",
      "primary",
    ) +
    "<small>Last 7 days · " +
    week.days +
    " active · " +
    describe(week) +
    "<br>Prior 7 days · " +
    describe(previous) +
    "</small></section>"
  );
}
async function guidedNext() {
  if (view !== "Training") return;
  const saved = cfg.guided;
  if (saved) {
    const x = games.find(
      (x) =>
        x.id === saved.gameId ||
        gameKey(x) === saved.gameId ||
        gameKey(x) === "g-" + saved.gameId,
    );
    if (!saved.gameId || x?.report?.[saved.i]?.best === saved.moves[0]) {
      drill(
        saved.name,
        saved.fen,
        saved.moves,
        saved.auto,
        saved.mate,
        saved.gameId ? { x, i: saved.i } : undefined,
      );
      lesson.failed = saved.assisted;
      lesson.accept = saved.accept;
      lesson.solution = saved.moves;
      lesson.guided = true;
      panel();
      return;
    }
    delete cfg.guided;
    save();
  }
  const step = chooseStep(mistakes(), weakness, cfg.sessions);
  if (step.retry) retry(step.retry.x, step.retry.i);
  else {
    const old = lesson;
    await generateLesson(step.mode);
    if (
      view !== "Training" ||
      state !== "drill" ||
      lesson === old ||
      !lesson?.generated
    )
      return;
  }
  lesson.guided = true;
  lesson.solution ??= [...lesson.moves];
  cfg.guided = {
    name: lesson.name,
    fen: lesson.start,
    moves: [...lesson.solution],
    accept: lesson.accept,
    mate: lesson.mate,
    auto: lesson.auto,
    gameId: lesson.retryInfo ? gameKey(lesson.retryInfo.x) : undefined,
    i: lesson.retryInfo?.i,
  };
  save();
  panel();
}
function assist(l) {
  if (!l || l.done) return;
  l.failed = true;
  if (l.guided && cfg.guided) {
    cfg.guided.assisted = true;
    save();
  }
}
function guidedTools(l) {
  const today = track(cfg.sessions).today,
    goal = cfg.dailyGoal || 5;
  return (
    '<div class="card stack"><b>' +
    (today.count >= goal ? "Daily goal reached" : "Guided practice") +
    " · " +
    today.count +
    "/" +
    goal +
    "</b><small>" +
    today.first +
    " solved without help today</small>" +
    (l.done
      ? btn(
          today.count >= goal ? "Keep practicing" : "Next guided drill",
          guidedNext,
          "arrow-right",
          "primary",
        )
      : "") +
    btn("Explain solution", () => coachLesson(l), "lightbulb") +
    "</div>"
  );
}

function plan() {
  let a = mistakes(),
    due = a.filter(
      (r) => !r.x.report[r.i].due || r.x.report[r.i].due <= Date.now(),
    ),
    focus = group(a, weakness)[0]?.[0] || "piece development";
  const mate = due.find((r) => r.best.endsWith("#"));
  const tactic = due.find((r) => /[x+]/.test(r.best)) || due[0];
  const session = [
    ...new Set(
      [
        mate,
        tactic,
        ...due.filter((r) => weakness(r) === focus),
        ...due,
      ].filter(Boolean),
    ),
  ].slice(0, 5);
  return (
    "<h2>Your training plan</h2>" +
    row(
      btn("Weekly academy", weeklyMenu, "calendar", "primary") +
        btn("Endgame school", endSchool, "graduation-cap", "tiny") +
        btn("Repertoire tree", () => openTree(), "network", "tiny"),
      "wrap",
    ) +
    guidedCard() +
    "<p>" +
    a.filter((r) => r.streak >= 2).length +
    " past mistakes solved twice in a row.</p><p>" +
    (a.length
      ? "Review " +
        Math.min(5, due.length) +
        " due positions, then play at " +
        estimate() +
        " Elo."
      : "Review your games to unlock personalized drills.") +
    "</p>" +
    savedDrills() +
    "<h3>Endless training</h3>" +
    row(
      "<select id=exercise><option>Adaptive mix</option><option>Tactics</option><option>Calculation</option><option>Mate in one</option><option>Endgame</option><option>Practice position</option></select>" +
        btn(
          "Generate",
          () => generateLesson($("#exercise").value),
          "sparkles",
          "primary",
        ),
    ) +
    btn("Daily puzzle", daily, "calendar-days", "primary") +
    btn(
      mate ? "Checkmate drill · From your games" : "Checkmate drill",
      () =>
        mate
          ? retry(mate.x, mate.i)
          : drill(
              "Mate in one",
              mates[Math.floor(Math.random() * 3)],
              [],
              false,
              true,
            ),
      "crown",
    ) +
    btn(
      "Tactical training",
      () =>
        tactic
          ? retry(tactic.x, tactic.i)
          : drill("Knight fork", "3q3k/8/8/4N3/8/8/8/6K1 w - - 0 1", ["Nf7+"]),
      "target",
    ) +
    btn(
      "Endgame practice",
      () => {
        cfg.side = "w";
        begin(game("7k/8/8/8/8/3K4/8/R7 w - - 0 1"));
      },
      "chess-rook",
    ) +
    btn(
      "Play adaptive bot",
      () => {
        cfg.adapt = true;
        cfg.elo = estimate();
        save();
        navigate("Play");
      },
      "bot",
    ) +
    "<b>Practice set · " +
    session.length +
    " positions</b>" +
    session
      .map((r) =>
        btn(weakness(r) + " · " + r.x.moves[r.i], () => retry(r.x, r.i)),
      )
      .join("")
  );
}
async function daily() {
  try {
    let data = await (
        await fetch("https://lichess.org/api/puzzle/daily")
      ).json(),
      p = new Chess();
    for (let m of data.game.pgn.split(" ").slice(0, data.puzzle.initialPly + 1))
      p.move(m);
    let fen = p.fen(),
      moves = data.puzzle.solution.map((m) => p.move(m).san);
    if (view === "Training")
      drill("Lichess daily · " + data.puzzle.id, fen, moves, true);
  } catch {
    drill(
      "Daily mate",
      mates[Math.floor(Date.now() / 86400000) % 3],
      [],
      false,
      true,
    );
  }
}
function retry(x, i) {
  let p = position(x, i);
  const mate = x.report[i].best.endsWith("#");
  drill(
    mate ? "Mate in one" : "Find the improvement",
    p.fen(),
    [x.report[i].best],
    false,
    mate,
    {
      x,
      i,
    },
  );
  lesson.accept = x.report[i].accepted;
  lesson.motif = x.report[i].motif || diagnose(p.fen(), x.report[i].line);
}
function drill(name, fen, moves, auto = false, mate = false, retryInfo) {
  leaveMatch();
  lesson = {
    name,
    start: fen,
    moves: [...moves],
    auto,
    mate,
    retryInfo,
    feedback: mate ? "Deliver checkmate in one move." : "Find the next move.",
  };
  view = "Training";
  state = "drill";
  g = { start: fen, moves: [], white: "White", black: "Black" };
  c = new Chess(fen);
  ori = color(c.turn());
  if (mate) lesson.moves = c.moves().filter((s) => s.endsWith("#"));
  render();
}
async function checkAlternative(m) {
  const l = lesson;
  state = "checking";
  board();
  l.feedback = "Checking the alternative with Stockfish…";
  panel();
  try {
    const best = (await quickLines(m.before))[0];
    if (l !== lesson || state !== "checking") return;
    const after = c.isGameOver() ? null : (await quickLines(m.after))[0];
    if (l !== lesson || state !== "checking") return;
    const value = c.isCheckmate()
      ? 10000
      : c.isGameOver()
        ? 0
        : after?.score == null
          ? null
          : -after.score;
    if (!best || value == null) throw Error();
    if (best.line[0] === m.san || value >= best.score - 20) l.accept = [m.san];
    state = "drill";
    checkDrill(m);
  } catch {
    if (l !== lesson || state !== "checking") return;
    c.undo();
    state = "drill";
    l.feedback = "Could not verify the alternative. Try again.";
    board();
    panel();
  }
}
function checkDrill(m) {
  let l = lesson,
    correct = l.mate
      ? c.isCheckmate()
      : l.moves[0] === m.san || l.accept?.includes(m.san);
  if (!correct) {
    c.undo();
    assist(l);
    l.feedback =
      "Try again. " +
      (l.mate ? "Find a forcing check." : idea(c.fen(), l.moves[0]));
  } else {
    l.accept = undefined;
    if (l.school) l.accept = l.school.accept;
    l.moves.shift();
    l.feedback = idea(m.before, m.san);
    if (l.treePath) {
      const replies = branchChoices(l);
      if (replies.length && !c.isGameOver()) {
        const reply = pickOne(replies);
        c.move(reply);
        l.feedback += " Reply · " + reply;
        if (c.history().length < 24 && !c.isGameOver()) prepareBranch(l);
      }
    } else if (l.auto && l.moves.length) c.move(l.moves.shift());
    if (l.mate || !l.moves.length) {
      l.done = true;
      if (l.fromReview) {
        const card = cfg.reviewDrills.shift();
        if (l.failed) cfg.reviewDrills.push(card);
      }
      if (l.line) completeLine(l);
      if (l.guided) delete cfg.guided;
      if (l.timed && cfg.timed) {
        cfg.timed.solved++;
        pauseAcademy();
        cfg.timed.tick = Date.now();
      }
      const pos = positionKey(l.start);
      cfg.sessions = [
        ...(cfg.sessions || []),
        {
          date: Date.now(),
          first: !l.failed,
          position: pos,
          fresh:
            !l.retryInfo &&
            !l.line &&
            !l.treePath &&
            !l.fromReview &&
            !(cfg.sessions || []).some((x) => x.position === pos),
          academy: l.timed ? cfg.timed.started : undefined,
          day: l.timed ? cfg.timed.day : undefined,
          topic: l.retryInfo
            ? weakness(l.retryInfo.x.report[l.retryInfo.i])
            : l.name,
          guided: !!l.guided,
        },
      ].slice(-365);
      save();
      state = "done";
      l.feedback = "Solved! " + l.feedback;
      if (l.retryInfo) {
        let { x, i } = l.retryInfo,
          r = x.report[i];
        r.streak = l.failed ? 0 : (r.streak || 0) + 1;
        r.due = Date.now() + 86400000 * Math.min(30, 2 ** r.streak);
        persist(x);
      }
    }
  }
  arrow();
  board();
  panel();
}
let repertoireSide = "w";
function openingKey(line, side) {
  return side + " " + line.moves.join(" ");
}
function dueLines(side) {
  return [...lines, ...customLines(cfg.customPGN)]
    .filter(
      (x) =>
        (x.custom || cfg.rep?.includes(x.name)) &&
        (side === "w" || x.moves.length >= 2),
    )
    .map((x) => ({
      x,
      due: cfg.openingScores?.[openingKey(x, side)]?.due || 0,
    }))
    .filter((a) => a.due <= Date.now())
    .sort((a, b) => (a.due || Infinity) - (b.due || Infinity));
}
function practiceHeader() {
  const due = dueLines(repertoireSide);
  return row(
    select(
      ["White", "Black"],
      color(repertoireSide).replace(/^./, (c) => c.toUpperCase()),
      (v) => {
        repertoireSide = v[0].toLowerCase();
        panel();
        explore();
      },
    ) +
      btn(
        "Review due · " + due.length,
        () =>
          due.length
            ? startLine(due[0].x, repertoireSide)
            : notice(
                "No lines due for this side. Bookmark a line or practice any listed opening.",
              ),
        "repeat",
        "tiny",
      ),
  );
}
function startLine(line, side) {
  if (!line.moves[0] || (side === "b" && line.moves.length < 2))
    return notice("This opening ends before Black moves.");
  const p = new Chess();
  const moves = line.moves.map((m) => p.move(m).san);
  const startFen =
    side === "b" ? (p.reset(), p.move(moves.shift()), p.fen()) : start;
  drill(line.name, startFen, moves, true);
  lesson.line = { line, side };
  lesson.feedback =
    "Play " +
    color(side) +
    ". " +
    (side === "b" ? "White opened with " + line.moves[0] + ". " : "") +
    "Find the next repertoire move.";
  panel();
}
function completeLine(l) {
  const { line, side } = l.line;
  const key = openingKey(line, side);
  cfg.openingScores ??= {};
  const old = cfg.openingScores[key];
  const streak = l.failed ? 0 : (old?.streak || 0) + 1;
  const due =
    Date.now() +
    (l.failed ? 600000 : Math.min(30, 2 ** (streak - 1)) * 86400000);
  cfg.openingScores[key] = { streak, due, attempts: (old?.attempts || 0) + 1 };
}
function lineActions(l) {
  const { line, side } = l.line;
  const score = cfg.openingScores?.[openingKey(line, side)];
  const next = dueLines(side)[0];
  return (
    (l.done
      ? "<small>" +
        (l.failed
          ? "Assisted · retry in 10 minutes"
          : "Unassisted · streak " +
            score.streak +
            " · next " +
            new Date(score.due).toLocaleDateString()) +
        "</small>" +
        row(
          btn(
            "Repeat line",
            () => startLine(line, side),
            "rotate-ccw",
            "tiny",
          ) +
            (next
              ? btn(
                  "Next due",
                  () => startLine(next.x, side),
                  "arrow-right",
                  "primary",
                )
              : ""),
        )
      : "") +
    (!cfg.rep?.includes(line.name)
      ? btn(
          "Save to repertoire",
          () => {
            (cfg.rep ??= []).push(line.name);
            save();
            panel();
          },
          "bookmark",
        )
      : "") +
    btn(
      "Back to openings",
      () => {
        training();
        topic = "Openings";
        panel();
        explore();
      },
      "arrow-left",
    )
  );
}

let lineKind = "All lines";
function explore(page = 0) {
  $("#query").oninput = (e) => {
    query = e.target.value;
    explore();
  };
  cfg.rep ??= [];
  const matches = lines.filter(
    (x) =>
      (!rep || cfg.rep.includes(x.name)) &&
      (repertoireSide === "w" || x.moves.length > 1) &&
      (lineKind === "All lines" || x.kind === lineKind) &&
      (x.name + " " + x.eco + " " + x.moves.join(" ")).toLowerCase().includes(
        query
          .trim()
          .toLowerCase()
          .replace(/\d+\.+\s*/g, ""),
      ),
  );
  const size = 25,
    total = Math.ceil(matches.length / size);
  const nav = () =>
    row(
      (page ? btn("Previous", () => explore(page - 1), "", "tiny") : "") +
        "<small>" +
        matches.length +
        " lines" +
        (total ? " · " + (page + 1) + " / " + total : "") +
        "</small>" +
        sp +
        (page + 1 < total
          ? btn("Next", () => explore(page + 1), "", "tiny")
          : ""),
      "wrap",
    );
  const el = $("#explorer");
  el.innerHTML =
    nav() +
    (!total ? "<small>Try another search or line type.</small>" : "") +
    matches
      .slice(page * size, (page + 1) * size)
      .map(
        (x) =>
          "<div><small>" +
          x.eco +
          " · " +
          x.kind +
          "</small><br><b>" +
          esc(x.name) +
          "</b><br><small>" +
          esc(x.moves.join(" ")) +
          (cfg.openingScores?.[openingKey(x, repertoireSide)]
            ? " · Next review " +
              new Date(
                cfg.openingScores[openingKey(x, repertoireSide)].due,
              ).toLocaleString()
            : "") +
          "</small>" +
          row(
            btn("Practice", () => startLine(x, repertoireSide), "", "tiny") +
              btn("Learn", () => drill(x.name, start, x.moves), "", "tiny") +
              btn(
                "Explore",
                () =>
                  study({
                    white: "White",
                    black: "Black",
                    start,
                    moves: x.moves,
                  }),
                "",
                "tiny",
              ) +
              mini(
                cfg.rep.includes(x.name) ? "bookmark-check" : "bookmark",
                () => {
                  cfg.rep = cfg.rep.includes(x.name)
                    ? cfg.rep.filter((n) => n !== x.name)
                    : [...cfg.rep, x.name];
                  save();
                  panel();
                  explore();
                },
                "Toggle repertoire",
              ),
            "wrap",
          ) +
          "</div>",
      )
      .join("") +
    (total > 1 ? nav() : "");
  el.scrollTop = 0;
  paint();
}
let pieces = "KQRBNPkqrbnp.",
  symbols = "♔♕♖♗♘♙♚♛♜♝♞♟·",
  brush = "K",
  edit = start
    .split(" ")[0]
    .replaceAll("/", "")
    .replace(/\d/g, (n) => ".".repeat(n))
    .split("");
function editor() {
  return (
    "<h3>Position editor</h3>" +
    row(
      [...pieces]
        .map((p, i) => btn(symbols[i], () => (brush = p), "", "tiny"))
        .join(""),
      "wrap",
    ) +
    "<div class=edit>" +
    edit
      .map((p, i) =>
        btn(symbols[pieces.indexOf(p)], (el) => {
          edit[i] = brush;
          el.textContent = symbols[pieces.indexOf(brush)];
          $("#fen").value =
            edit
              .join("")
              .match(/.{8}/g)
              .map((s) => s.replace(/\.+/g, (m) => m.length))
              .join("/") + " w - - 0 1";
        }),
      )
      .join("") +
    "</div>" +
    field("fen", start) +
    btn("Analyze FEN", () => {
      let fen = $("#fen").value.trim(),
        p = new Chess(fen);
      if (
        p.isAttacked(
          p
            .board()
            .flat()
            .find((t) => t && t.type === "k" && t.color !== p.turn()).square,
          p.turn(),
        )
      )
        throw Error("Opponent cannot already be in check");
      study({ start: fen, moves: [], white: "White", black: "Black" });
    })
  );
}
function layout() {
  modal(
    "Layout",
    block(
      "Board width",
      "<input type=range min=320 max=1000 value=" +
        cfg.size +
        " " +
        act((el) => {
          cfg.size = el.value;
          save();
          theme();
        }, "oninput") +
        ">",
    ) +
      btn("Swap board and panel", () => {
        cfg.reverse = !cfg.reverse;
        save();
        theme();
      }) +
      "<b>Analysis panel order</b>" +
      cfg.order
        .map((k, i) =>
          row(
            k +
              sp +
              mini("arrow-up", () => reorder(i, -1), "Move up") +
              mini("arrow-down", () => reorder(i, 1), "Move down"),
          ),
        )
        .join("") +
      btn("Reset layout", () => {
        Object.assign(cfg, {
          order: ["Review", "Analysis", "Moves", "Notes"],
          size: 780,
          reverse: false,
        });
        save();
        render();
        layout();
      }),
  );
}
function reorder(i, d) {
  let a = cfg.order;
  a.splice((i + d + 3) % 3, 0, a.splice(i, 1)[0]);
  save();
  if (state === "study") panel();
  layout();
}
function settings() {
  let tab = "General",
    page = 0;
  const tabsList = ["General", "Pieces", "Boards", "Texture", "Coach"];
  const change = (k, v) => {
    cfg[k] = v;
    if (k === "silent" && v) {
      mic.stop();
      stopVoice();
    }
    save();
    theme();
    board();
  };
  const pick = (key, item) => {
    change(key, item);
    draw();
  };
  const general = () =>
    '<div class="prefGrid">' +
    Object.entries({
      light: "Light theme",
      silent: "Mute sounds",
      noLegal: "Hide legal moves",
      noCoords: "Hide coordinates",
      noAnim: "Disable animations",
      noPre: "Disable premoves",
      noLast: "Hide last move",
      noCheck: "Hide check",
    })
      .map(
        ([key, title]) =>
          "<label>" +
          title +
          "<input type=checkbox " +
          (cfg[key] ? "checked" : "") +
          " " +
          act((el) => change(key, el.checked), "onchange") +
          "></label>",
      )
      .join("") +
    "</div>" +
    row(
      '<label class="bgButton">Background image<input type=file accept="image/*" ' +
        act((el) => {
          const f = el.files[0];
          if (!f) return;
          if (f.size > 1500000) return notice("Choose an image under 1.5 MB");
          let reader = new FileReader();
          reader.onload = () => change("bg", reader.result);
          reader.readAsDataURL(f);
        }, "onchange") +
        "></label>" +
        btn("Clear", () => change("bg", ""), "x", "tiny") +
        btn("Coach voice and speed", voicePicker, "audio-lines", "tiny"),
      "wrap",
    );
  const coach = () =>
    block(
      "Stockfish depth",
      select([8, 10, 12, 14, 16, 18], cfg.depth, (v) => {
        change("depth", +v);
        if (state === "study") analyze();
      }),
    ) +
    block(
      "Ollama model",
      select(models, cfg.model, (v) => change("model", v)),
    ) +
    btn("Coach voice and speed", voicePicker, "audio-lines");
  function gallery() {
    const pieces = tab === "Pieces",
      texture = tab === "Texture";
    const key = pieces ? "set" : texture ? "texture" : "theme";
    const list = pieces
      ? Object.keys(designs)
      : texture
        ? textures
        : Object.keys(palettes);
    const current = cfg[key] ?? "Smooth";
    const compact = innerHeight < 510;
    const cols = innerWidth < 620 ? 2 : 3;
    const rows = compact ? 1 : innerHeight < 675 ? 2 : 3;
    const size = cols * rows,
      pages = Math.ceil(list.length / size);
    if (page < 0) page = Math.max(0, Math.floor(list.indexOf(current) / size));
    page = Math.min(page, pages - 1);
    const cards = list
      .slice(page * size, (page + 1) * size)
      .map((item) => {
        const label = pieces ? designs[item] : item;
        let preview;
        if (pieces) {
          const kind = artwork(item) === "none" ? item : "sprite";
          preview =
            '<span class="piecePreview cg-wrap ' +
            kind +
            '" style="--art:' +
            artwork(item) +
            '">' +
            ["white", "black"]
              .flatMap((col) =>
                roles.map(
                  (role) => '<piece class="' + col + " " + role + '"></piece>',
                ),
              )
              .join("") +
            "</span>";
        } else {
          const colors = palettes[texture ? cfg.theme : item] || [
            cfg.dark || "#779657",
            cfg.pale || "#eeeed2",
          ];
          preview =
            '<span class="boardPreview" style="--dark:' +
            colors[0] +
            ";--pale:" +
            colors[1] +
            ";--texture:" +
            surface(texture ? item : cfg.texture) +
            '"></span>';
        }
        return btn(
          preview +
            "<span>" +
            esc(label) +
            (item === current ? " ✓" : "") +
            "</span>",
          () => pick(key, item),
          "",
          "sample" + (item === current ? " active" : ""),
          label,
        );
      })
      .join("");
    const pager =
      pages > 1
        ? mini(
            "chevron-left",
            () => {
              page = (page + pages - 1) % pages;
              draw();
            },
            "Previous page",
          ) +
          "<small>" +
          (page + 1) +
          " / " +
          pages +
          "</small>" +
          mini(
            "chevron-right",
            () => {
              page = (page + 1) % pages;
              draw();
            },
            "Next page",
          )
        : "";
    const custom =
      tab === "Boards"
        ? btn(
            "Custom",
            () => pick("theme", "Custom"),
            "palette",
            "tiny" + (cfg.theme === "Custom" ? " active" : ""),
          ) +
          (cfg.theme === "Custom"
            ? ["dark", "pale"]
                .map(
                  (k, i) =>
                    '<input type=color title="' +
                    k +
                    '" value="' +
                    (cfg[k] || ["#779657", "#eeeed2"][i]) +
                    '" ' +
                    act((el) => change(k, el.value), "oninput") +
                    ">",
                )
                .join("")
            : "")
        : "";
    return (
      '<div class="gallery" style="--cols:' +
      cols +
      ";--rows:" +
      rows +
      '">' +
      cards +
      "</div>" +
      row(custom + sp + pager, "pageControls")
    );
  }
  function draw() {
    modal(
      "Settings",
      '<div class="settingsTabs">' +
        tabsList
          .map((t) =>
            btn(
              t,
              () => {
                tab = t;
                page = -1;
                draw();
              },
              "",
              t === tab ? "active" : "",
            ),
          )
          .join("") +
        "</div>" +
        (tab === "General" ? general() : tab === "Coach" ? coach() : gallery()),
    );
  }
  const resize = () => {
    if (dialog.open && dialog.querySelector(".settingsTabs")) draw();
  };
  window.addEventListener("resize", resize);
  dialog.addEventListener(
    "close",
    () => window.removeEventListener("resize", resize),
    { once: true },
  );
  draw();
}
function profiles() {
  let switchTo = (n) => {
    if (!n || state === "live")
      return notice("Finish or leave your game first");
    localStorage.profile = n;
    location.reload();
  };
  modal(
    "Local profiles",
    [
      ...new Set([
        profile,
        "Player",
        ...Object.keys(localStorage)
          .filter((x) => x.startsWith("prefs:"))
          .map((x) => x.slice(6)),
      ]),
    ]
      .map((n) => btn(esc(n), () => switchTo(n)))
      .join("") +
      field("newname", "", "Name") +
      btn("Create profile", () => switchTo($("#newname").value.trim())),
  );
}
function snapshotForResume() {
  return {
    session: g.session,
    time: g.time,
    side: g.me,
    moves: g.moves,
    clock: g.clock,
  };
}
function cancelRecovery() {
  const r = match?.recovery;
  if (!r) return;
  clearInterval(r.timer);
  match.recovery = null;
  r.link?.close();
}
function saveInterrupted() {
  if (!match?.recovery) return;
  cancelRecovery();
  g.reason = "Disconnected";
  persist();
  leaveMatch();
  study(g);
  notice("Game saved. Use Rejoin when both players are online.");
}
function restored(r, link, agreed) {
  if (match?.recovery !== r || r.link !== link || !link.open) return;
  r.link = null;
  cancelRecovery();
  if (agreed.moves.length > g.moves.length) {
    (g.elapsed ??= []).push(null);
    match.moveStart = r.start;
  }
  (g.interrupted ??= []).push(agreed.moves.length);
  g.moves = agreed.moves;
  g.clock = agreed.clock;
  g.offered = false;
  c = position(g);
  ply = g.moves.length;
  match.moveStart += Date.now() - r.start;
  match.lastSeen = lastTick = Date.now();
  match.expiry = null;
  match.lost = false;
  wire(link);
  match.chat?.resume(link);
  persist();
  board();
  if (!end()) panel();
  notice("Reconnected · Game resumed");
}
function reconnecting(link) {
  if (
    !match?.recoverable ||
    !g.session ||
    state !== "live" ||
    !friend ||
    match.recovery ||
    blocked.includes(match.name)
  )
    return false;
  const r = (match.recovery = { peer: link.peer, start: Date.now(), next: 0 });
  conn = null;
  match.lost = true;
  match.chat?.suspend();
  mic.stop();
  ground.cancelPremove();
  close();
  persist();
  board();
  panel();
  function retry() {
    if (match?.recovery !== r) return;
    const now = Date.now(),
      left = Math.ceil((r.start + 25000 - now) / 1000);
    if (left <= 0 || handle !== g.player || blocked.includes(match.name))
      return saveInterrupted();
    const el = $("#recoverySeconds");
    if (el) el.textContent = left + "s";
    if (!social || social.destroyed) return;
    if (social.disconnected) {
      if (now >= r.next) {
        r.next = now + 2500;
        try {
          social.reconnect();
        } catch {}
      }
      return;
    }
    if (g.me !== "w" || !social.open || now < r.next) return;
    r.next = now + 4500;
    r.link?.close();
    const next = (r.link = social.connect(r.peer, { reliable: true }));
    if (!next) return;
    next.on("error", () => next.close());
    next.on("open", () => {
      if (match?.recovery === r && r.link === next)
        next.send({ kind: "reconnect", ...snapshotForResume() });
    });
    next.once("data", (data) => {
      if (match?.recovery !== r || r.link !== next) return next.close();
      if (data?.kind !== "resume-ready") return next.close();
      const agreed = reconcile(g, data);
      if (!agreed) return saveInterrupted();
      next.send({ kind: "resume-ack", session: g.session });
      restored(r, next, agreed);
    });
  }
  r.timer = setInterval(retry, 500);
  return true;
}
function acceptRecovery(link, d) {
  if (
    !match?.recoverable ||
    g.me !== "b" ||
    state !== "live" ||
    d.session !== g.session ||
    blocked.includes(match.name) ||
    link.peer !== (match.recovery?.peer || conn?.peer)
  )
    return link.close();
  const agreed = reconcile(g, d);
  if (!agreed) return link.close();
  if (!match.recovery) {
    const old = conn;
    if (!reconnecting(old)) return link.close();
    old.close();
  }
  const r = match.recovery;
  r.link?.close();
  r.link = link;
  link.on("error", () => link.close());
  link.once("data", (ack) => {
    if (ack?.kind === "resume-ack" && ack.session === g.session)
      restored(r, link, agreed);
    else link.close();
  });
  link.send({ kind: "resume-ready", ...snapshotForResume() });
}

function wire(link) {
  if (conn) {
    link.close();
    return;
  }
  conn = link;
  link.on("open", () => {
    if (host && friend && state === "setup") {
      let x = game();
      link.send({ start: true, side: other(x.me), time: x.time });
      close();
      begin(x);
    }
  });
  link.on("data", (d) => {
    try {
      if (link !== conn || !d || typeof d !== "object") return;
      if (d.review) {
        receiveReview(d);
        return;
      }
      if (d.rematch) {
        receiveRematch(d);
        return;
      }
      if (d.message !== undefined || d.voice !== undefined) {
        if ((state === "live" && friend) || canReplay())
          match?.chat?.receive(d);
        return;
      }
      if (
        d.start &&
        !host &&
        state === "setup" &&
        ["w", "b"].includes(d.side) &&
        ([...controls].includes(d.time) ||
          /^\d{1,3} *\+ *\d{1,3}$/.test(d.time))
      ) {
        close();
        let x = game();
        x.me = d.side;
        x.white = x.me === "w" ? profile : "Friend";
        x.black = x.me === "b" ? profile : "Friend";
        x.time = d.time;
        x.clock = { w: seconds(x.time), b: seconds(x.time) };
        begin(x);
        return;
      }
      if (state !== "live" || !friend) return;
      if (match?.sync) {
        if (match.lost) {
          match.lost = false;
          notice("Connection restored");
        }
        match.lastSeen = Date.now();
        if (d.heartbeat || d.move) {
          if (
            d.round !== match.round ||
            d.ply !== g.moves.length ||
            c.turn() === g.me
          )
            return;
          const s = c.turn();
          if (Number.isFinite(d.left) && d.left >= 0)
            g.clock[s] = Math.min(g.clock[s] + 1, d.left);
          if (d.heartbeat) return;
          match.expiry = null;
        }
      }
      if (d.claim && claimable()) finish("Draw claimed");
      else if (d.resign) finish("Resignation", g.me);
      else if (d.draw && confirm("Accept draw?")) {
        link.send({ accept: true });
        finish("Draw agreed");
      } else if (d.accept && g.offered) finish("Draw agreed");
      else if (typeof d.move === "string" && c.turn() !== g.me)
        played(c.move(d.move));
    } catch {
      notice("Invalid message ignored");
    }
  });
  link.on("close", () => {
    if (conn !== link) return;
    if (reconnecting(link)) return;
    closeChat();
    match = null;
    conn = null;
    if (friend && state === "live") {
      g.reason = "Disconnected";
      persist();
      study(g);
      notice("Peer disconnected");
    } else if (state === "study") {
      board();
      panel();
      notice("Shared review ended. You can continue privately.");
    }
  });
}
dialog.addEventListener("close", () => {
  if (state === "setup" && peer && !dialog.open) {
    peer.destroy();
    peer = null;
  }
});
window.addEventListener("keydown", (e) => {
  if (
    state === "study" &&
    !$("dialog[open]") &&
    !["INPUT", "TEXTAREA", "SELECT"].includes(e.target.tagName) &&
    ["ArrowLeft", "ArrowRight"].includes(e.key)
  )
    jump(ply + (e.key === "ArrowLeft" ? -1 : 1));
});
const postJSON = async (url, data) => {
  const r = await fetch("/api/" + url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!r.ok) throw Error("Request failed");
  return r.json();
};
function updateDialog() {
  const info = desktop.updateInfo();
  modal(
    "ChessLab " + desktop.hardware().version,
    "<p>ChessLab checks GitHub Releases for new versions. Only releases signed by ChessLab are accepted.</p>" +
      block("GitHub repository", field("repo", info.repo, "owner/repository")) +
      "<label><input id=automatic type=checkbox " +
      (desktop.prefs().updates === "no" ? "" : "checked") +
      "> Download automatically and install on exit</label><p>Checks at launch and every six hours. Active games stay open.</p><p id=updateStatus role=status>" +
      esc(info.status) +
      "</p>" +
      row(
        btn(
          "Save",
          () => {
            $("#updateStatus").textContent = desktop.configureUpdates(
              $("#repo").value.trim(),
              $("#automatic").checked,
            );
          },
          "save",
          "primary",
        ) +
          btn(
            "Check now",
            () => {
              $("#updateStatus").textContent = desktop.checkUpdates().status;
            },
            "refresh-cw",
          ),
      ),
  );
  let previous = info.status;
  const poll = setInterval(() => {
    if (!$("#updateStatus") || !dialog.open) return clearInterval(poll);
    const status = desktop.updateInfo().status;
    if (previous !== status) $("#updateStatus").textContent = previous = status;
  }, 1200);
}
function wizard(first = false) {
  const h = desktop.hardware(),
    tier =
      h.ram >= 32 && h.cores >= 12
        ? "expert"
        : h.ram >= 16
          ? "advanced"
          : h.ram >= 8
            ? "balanced"
            : "light";
  modal(
    first ? "Welcome to ChessLab" : "Optional components",
    (first
      ? block("Local player", field("playerName", profile)) +
        block("Chess.com sync · optional", field("syncName"))
      : "") +
      "<p>" +
      h.ram +
      " GB RAM · " +
      h.cores +
      " threads · " +
      h.free +
      " GB free</p>" +
      label("Local AI coach · " + tier + " recommended") +
      '<select id=tier><option value="">Stockfish only / existing Ollama</option><option value=light>Light · 0.4 GB</option><option value=balanced>Balanced · 1.1 GB</option><option value=advanced>Advanced · 2.5 GB</option><option value=expert>Expert · 5 GB</option></select>' +
      "<label><input type=checkbox id=voices> Spoken coaching · Piper</label><label><input type=checkbox id=listen> Voice commands · Whisper</label><p id=progress></p>" +
      btn(
        first ? "Start ChessLab" : "Install selected",
        async () => {
          const items = [
            $("#tier").value,
            $("#voices").checked ? "voice" : "",
            $("#listen").checked ? "microphone" : "",
          ].filter(Boolean);
          if (items.length) {
            if (
              h.free <
              ({ light: 2, balanced: 3, advanced: 5, expert: 8 }[
                $("#tier").value
              ] || 2)
            )
              throw Error("Free more disk space before downloading");
            await postJSON("components", { items });
          }
          if (first) {
            const name = $("#playerName").value.trim().slice(0, 32) || profile;
            localStorage.profile = name;
            localStorage["prefs:" + name] = JSON.stringify({
              ...JSON.parse(localStorage["prefs:" + name] || "{}"),
              username: $("#syncName").value.trim(),
            });
            localStorage.setup = "yes";
            location.reload();
          } else checkComponents();
        },
        "download",
        "primary",
      ),
  );
  checkComponents();
}
let pending = false;
async function checkComponents() {
  const x = await fetch("/api/components").then((r) => r.json());
  const msg =
    x.error ||
    (x.finished
      ? "Components ready"
      : x.label
        ? x.label +
          " · " +
          Math.round((100 * (x.done || 0)) / (x.total || 1)) +
          "%"
        : "");
  if ($("#progress"))
    $("#progress").textContent =
      "Installed · " + (x.installed.join(", ") || "Core") + "  " + msg;
  if (x.label && !x.finished && !x.error) pending = true;
  if ((pending || x.error) && (x.finished || x.error)) {
    pending = false;
    notice(msg);
    if (!x.error) {
      models = await fetch("/api/models").then((r) => r.json());
      cfg.model = models[0];
      save();
    }
  }
}
checkComponents();
setInterval(() => {
  if (pending || $("#progress")) checkComponents();
}, 2000);

let social,
  challenge,
  account,
  handle = "",
  people = [],
  lastPulse = "",
  lastNotice = "",
  cloud;
function socialMessage(msg) {
  if ($("#socialMsg") && dialog.open) $("#socialMsg").textContent = msg;
  else notice(msg);
}
function attempt(fn) {
  return async (el) => {
    el.disabled = true;
    try {
      await fn();
    } catch (e) {
      socialMessage(e.message);
    } finally {
      el.disabled = false;
    }
  };
}
function updatePeople(id, name, users) {
  const changed = account !== id || handle !== name;
  account = id;
  handle = name;
  people = users;
  const received = users
    .filter((x) => x.relation === "received")
    .map((x) => x.name)
    .sort()
    .join(", ");
  if (received !== lastNotice && received)
    notice("Friend requests from " + received);
  lastNotice = received;
  if (changed) {
    stopArena();
    if (handle && cfg.arenaEnabled)
      startArena().catch((e) => notice(e.message));
    social?.destroy();
    social = null;
    challenge = null;
    syncRatings();
    attachLibrary();
    unwatchBlocks?.();
    blocked = [];
    if (handle) {
      unwatchBlocks = cloud.blocks((list) => {
        blocked = list;
        if (arena?.ready) action("blocks", { names: blocked });
        renderPeople();
      });
      online();
    }
    if (dialog.open && $("#socialMsg")) friends();
  }
  renderPeople();
}
const activeFriend = (x) =>
  x.relation === "friend" && x.peer && x.seen?.toMillis() > Date.now() - 120000;
function pulse(force = false) {
  if (!social?.open || !handle) return;
  const key = social.id + state;
  if (force || key !== lastPulse) {
    lastPulse = key;
    cloud
      .pulse(social.id, state === "live")
      .catch((e) => socialMessage(e.message));
  }
}
function online() {
  if (cfg.relayOnly) return;
  if (social && !social.destroyed) {
    if (social.disconnected) social.reconnect();
    return;
  }
  social = new Peer("chesslab-" + uid());
  social.on("open", () => {
    pulse(true);
    renderPeople();
  });
  social.on("error", () => {
    if (match?.recovery) return;
    challenge = null;
    if (handle && state !== "live")
      socialMessage(
        "Direct connection unavailable. Open Arena to play through the relay.",
      );
  });
  social.on("connection", (link) => {
    link.once("data", (d) => {
      if (d?.kind === "reconnect") return acceptRecovery(link, d);
      const contact = d?.public
        ? pool.find(
            (x) => eligible(x) && x.peer === link.peer && x.clock === d.time,
          )
        : people.find((x) => activeFriend(x) && x.peer === link.peer);
      const restore =
        d?.resume && contact ? restoreGame(d, contact.name) : null;
      if (
        cfg.relayOnly ||
        !contact ||
        blocked.includes(contact.name) ||
        (d?.resume && !restore) ||
        d?.kind !== "challenge" ||
        !["w", "b"].includes(d.side) ||
        typeof d.time !== "string" ||
        !(
          controls.slice(0, -1).includes(d.time) ||
          /^\d{1,3} *\+ *\d{1,3}$/.test(d.time)
        )
      )
        return link.close();
      if (
        state === "live" ||
        challenge ||
        !confirm(
          contact.name +
            (restore
              ? " wants to resume at ply " + restore.moves.length + " · "
              : " challenges you · ") +
            d.time +
            " · You play " +
            color(d.side) +
            (desktop.emulator && d.ranked && (!restore || restore.ranked)
              ? ". Rated game. Your username, rating and games count appear on the global leaderboard. Accept?"
              : ". Accept?"),
        )
      )
        return link.send({ kind: "declined" });
      const session = restore?.session || uid();
      link.send({
        kind: "accepted",
        withCoach: true,
        shared: true,
        sync: true,
        ranked: desktop.emulator,
        recoverable: true,
        session,
        rating: rating(d.time),
      });
      matchFriend(
        link,
        contact.name,
        d.side,
        d.time,
        d.shared === true,
        d.withCoach === true,
        { ...d, session },
        restore,
      );
    });
  });
}
function matchFriend(link, name, side, t, shared, withCoach, info, restore) {
  quitQueue();
  close();
  navigate("Play");
  friend = true;
  host = true;
  conn = null;
  wire(link);
  match = {
    name,
    time: t,
    round: 0,
    shared,
    withCoach,
    sync:
      info.sync === true &&
      typeof info.session === "string" &&
      info.session.length <= 128,
    session: info.session,
    ranked: desktop.emulator && info.ranked === true,
    recoverable: info.recoverable === true,
    opp:
      Number.isInteger(info.rating) && info.rating >= 100 && info.rating <= 4000
        ? info.rating
        : 1200,
  };
  newRound(side, restore);
}
let match = null;
function closeChat() {
  match?.coach?.close();
  mic.stop();
  match?.chat?.close();
  if (match) match.chat = null;
}
function leaveMatch() {
  cancelRecovery();
  if (!match) return;
  closeChat();
  const old = conn;
  match = null;
  conn = null;
  old?.close();
  ground.setShapes([]);
}
function canReplay() {
  return (
    match?.shared &&
    conn?.open &&
    match.game === g &&
    state === "study" &&
    g.result !== "*"
  );
}
function following() {
  return canReplay() && !match.inControl;
}
function sharedPanel() {
  if (!canReplay()) return "";
  const m = match;
  const controls = m.inControl
    ? (m.asked ? "<small>" + esc(m.name) + " requested control</small>" : "") +
      row(
        btn("Pass control", passControl, "arrow-right-left", "tiny") +
          (m.asked
            ? btn(
                "Decline request",
                () => {
                  m.asked = false;
                  share("deny");
                  panel();
                },
                "",
                "tiny",
              )
            : ""),
        "wrap",
      )
    : m.requested
      ? "<small>Control requested</small>"
      : btn(
          "Request control",
          () => {
            m.requested = true;
            share("ask");
            panel();
          },
          "hand",
          "tiny",
        );
  return (
    '<section class="sharedReview" data-ply="' +
    ply +
    '" data-branch="' +
    (branch ? "yes" : "no") +
    '">' +
    row(
      "<b>Shared review</b>" +
        sp +
        btn(
          "Leave review",
          () => {
            leaveMatch();
            board();
            panel();
            notice("Now reviewing privately");
          },
          "",
          "tiny",
        ),
    ) +
    "<div>In control · <strong>" +
    esc(m.inControl ? "You" : m.name) +
    "</strong> · " +
    (branch ? "Variation" : "Game") +
    " · " +
    ply +
    " / " +
    g.moves.length +
    "</div>" +
    controls +
    "</section>"
  );
}
function share(review, extra = {}) {
  if (canReplay()) conn.send({ review, round: match.round, ...extra });
}
function syncPosition() {
  if (!canReplay() || !match.inControl) return;
  const base = branch ? Math.min(ply, selectedId) : ply;
  share("position", { base, line: branch ? c.history().slice(base) : [] });
}
function passControl() {
  if (!canReplay() || !match.inControl) return;
  syncPosition();
  share("pass");
  match.inControl = false;
  match.asked = false;
  ground.cancelMove();
  board();
  panel();
}
function syncMarks(shapes) {
  if (canReplay() && match.inControl)
    share("marks", {
      shapes: shapes.slice(0, 64).map(({ orig, dest, brush }) => ({
        orig,
        dest: dest ?? undefined,
        brush,
      })),
    });
}
function receiveReview(d) {
  if (!canReplay() || d.round !== match.round) return;
  if (d.review === "coach") {
    match.coach?.receive(d);
    return;
  }
  if (d.review === "ready") {
    syncPosition();
    return;
  }
  if (match.inControl) {
    if (d.review === "ask") {
      match.asked = true;
      panel();
      notice(match.name + " requested control");
    }
    return;
  }
  if (d.review === "pass") {
    match.inControl = true;
    match.requested = false;
    board();
    panel();
    notice("You control the review");
  } else if (d.review === "deny") {
    match.requested = false;
    panel();
    notice("Control request declined");
  } else if (d.review === "position") {
    const { base, line } = d;
    if (
      !Number.isInteger(base) ||
      base < 0 ||
      base > g.moves.length ||
      !Array.isArray(line) ||
      line.length > 300
    )
      return;
    const next = position(g, base);
    for (const san of line) {
      if (typeof san !== "string" || san.length > 12) return;
      next.move(san, { strict: true });
    }
    selectedId = base;
    branch = line.length > 0;
    ply = base + line.length;
    c = next;
    board();
    analyze();
  } else if (
    d.review === "marks" &&
    Array.isArray(d.shapes) &&
    d.shapes.length <= 64
  ) {
    const square = (s) => typeof s === "string" && /^[a-h][1-8]$/.test(s);
    ground.setShapes(
      d.shapes
        .filter(
          (x) =>
            x &&
            square(x.orig) &&
            (x.dest == null || square(x.dest)) &&
            ["annotation", "green", "yellow", "blue", "red"].includes(x.brush),
        )
        .map(({ orig, dest, brush }) => ({
          orig,
          dest: dest ?? undefined,
          brush,
        })),
    );
  }
}

function rematchPanel() {
  if (match?.arena && canReplay())
    return row(
      btn(
        "Rematch",
        () => {
          arenaChallenge(match.name, g.ranked, g.arenaId);
          arenaMenu("Play");
        },
        "repeat",
        "tiny",
      ) + btn("Arena", () => arenaMenu("Play"), "trophy", "tiny"),
    );
  if (!canReplay()) return "";
  if (match.sent)
    return (
      "<small>Rematch requested · Waiting for " + esc(match.name) + "</small>"
    );
  if (match.received)
    return (
      "<b>" +
      esc(match.name) +
      " wants a rematch</b>" +
      row(
        btn("Accept rematch", requestRematch, "repeat", "primary") +
          btn("Decline", () => {
            if (!canReplay()) return;
            conn.send({ rematch: "decline", round: match.round });
            match.received = false;
            panel();
          }),
      )
    );
  return btn(
    "Rematch",
    requestRematch,
    "repeat",
    "primary",
    "Rematch · Switch sides and keep the same clock",
  );
}
function requestRematch() {
  if (!canReplay() || match.sent) return;
  match.sent = true;
  conn.send({ rematch: "offer", round: match.round });
  if (match.received) newRound(other(g.me));
  else panel();
}
function receiveRematch(d) {
  if (!canReplay() || d.round !== match.round) return;
  if (d.rematch === "decline") {
    match.sent = false;
    notice("Rematch declined");
    panel();
    return;
  }
  if (d.rematch !== "offer") return;
  match.received = true;
  if (match.sent) newRound(other(g.me));
  else {
    panel();
    $("#panel").scrollTop = 0;
    notice(match.name + " wants a rematch");
  }
}
function newRound(side, restore) {
  match.lost = false;
  match.moveStart = match.lastSeen = Date.now();
  match.expiry = null;
  match.coach?.close();
  match.coach = null;
  const { name, time: t } = match;
  friend = true;
  branch = false;
  ground.setShapes([]);
  match.round++;
  match.sent = match.received = false;
  match.inControl = side === "w";
  match.asked = match.requested = false;
  if (
    match.shared &&
    cfg.chatPolicy !== "Off" &&
    (cfg.chatPolicy !== "Friends only" ||
      people.some((p) => p.name === name && p.relation === "friend")) &&
    !blocked.includes(name)
  )
    match.chat ??= matchChat(social, conn, name, match.round);
  if (restore) {
    match.game = restore;
    restore.reason = "";
    (restore.interrupted ??= []).push(restore.moves.length);
    begin(restore);
    return;
  }

  const x = (match.game = game(start, [], side));
  Object.assign(x, {
    player: handle,
    opponent: name,
    pool: poolName(t),
    ranked: match.ranked,
    ratingBefore: rating(t),
    opponentRating: match.opp,
    session: match.sync
      ? match.round === 1
        ? match.session
        : match.session + "-" + match.round
      : null,
  });
  x[color(other(side))] = name;
  x.time = t;
  x.clock = { w: seconds(t), b: seconds(t) };
  begin(x);
}
function inviteFriend(x, restore) {
  if (cfg.relayOnly) {
    arenaMenu("Play");
    return;
  }
  if (
    !social?.open ||
    challenge ||
    state === "live" ||
    blocked.includes(x.name) ||
    (x.public ? !eligible(x) : !activeFriend(x)) ||
    x.busy
  )
    return socialMessage("Both players must be online and free.");
  const link = (challenge = social.connect(x.peer, { reliable: true })),
    side = restore?.me || (cfg.side === "r" ? pickOne(["w", "b"]) : cfg.side),
    t = restore?.time || time();
  socialMessage("Waiting for " + x.name);
  link.on("open", () =>
    link.send({
      kind: "challenge",
      sync: true,
      ranked: desktop.emulator,
      recoverable: true,
      rating: rating(t),
      public: !!x.public,
      resume: restore?.session,
      moves: restore?.moves,
      withCoach: true,
      shared: true,
      side: other(side),
      time: t,
    }),
  );
  link.once("data", (d) => {
    if (challenge !== link) return;
    challenge = null;
    if (
      d?.kind === "accepted" &&
      state !== "live" &&
      (x.public
        ? eligible(x)
        : people.some((y) => y.id === x.id && y.peer === x.peer)) &&
      (!restore || d.session === restore.session)
    )
      matchFriend(
        link,
        x.name,
        side,
        t,
        d.shared === true,
        d.withCoach === true,
        d,
        restore,
      );
    else {
      socialMessage("Challenge declined");
      link.close();
    }
  });
  setTimeout(() => {
    if (challenge === link) {
      challenge = null;
      link.close();
      if (
        !restore &&
        confirm(
          "Direct connection unavailable. Challenge through the Arena relay instead?",
        )
      ) {
        arenaMenu("Play");
        const input = $("#arenaOpponent");
        if (input) input.value = x.name;
      } else socialMessage("Challenge expired");
    }
  }, 60000);
}
function renderPeople() {
  const box = $("#socialList");
  if (!box || !dialog.open) return;
  $("#presence").textContent = cfg.relayOnly
    ? "Relay only · use Arena"
    : social?.open
      ? "Online"
      : "Connecting…";
  const key = JSON.stringify(
    people.map((x) => [
      blocked.includes(x.name),
      x.name,
      x.relation,
      x.peer,
      !!activeFriend(x),
      x.busy,
    ]),
  );
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.innerHTML =
    ["received", "sent", "friend"]
      .map((kind, i) => {
        const list = people.filter(
          (x) => x.relation === kind && !blocked.includes(x.name),
        );
        if (!list.length) return "";
        return (
          "<h3>" +
          ["Requests", "Sent", "Friends"][i] +
          "</h3>" +
          list
            .map((x) =>
              row(
                "<b>" +
                  esc(x.name) +
                  "</b>" +
                  sp +
                  (i === 0
                    ? btn(
                        "Accept",
                        attempt(() => cloud.accept(x.id)),
                        "check",
                        "primary",
                      )
                    : i === 1
                      ? "Pending"
                      : !activeFriend(x)
                        ? "Offline"
                        : x.busy
                          ? "In game"
                          : "Online" +
                            btn(
                              "Challenge",
                              () => inviteFriend(x),
                              "swords",
                              "primary",
                            )) +
                  btn(
                    "Block",
                    attempt(() => blockPlayer(x.name)),
                  ) +
                  btn(
                    ["Decline", "Cancel", "Remove"][i],
                    attempt(() => {
                      if (i !== 2 || confirm("Remove " + x.name + "?"))
                        return cloud.remove(x.id);
                    }),
                  ),
              ),
            )
            .join("")
        );
      })
      .join("") || "<p>Search for a username to send your first request.</p>";
  paint();
}
let syncStatus = "Off";
function libraryStatus(message) {
  syncStatus = message;
  if ($("#syncStatus")) $("#syncStatus").textContent = message;
}
function attachLibrary() {
  privateSync?.close();
  privateSync = null;
  libraryStatus("Off");
  if (
    !account ||
    !handle ||
    cfg.libraryAccount !== account ||
    !cfg.libraryEnabled
  )
    return;
  privateSync = syncLibrary({
    cfg,
    profile,
    games,
    cloud,
    uid: account,
    savePrefs: saveLocal,
    checkpoint: () => checkpoint("Before merge"),
    write: (batch) => db.setMany(batch.map((x) => [x.id, x])),
    validate: (x) => {
      if (
        !Number.isFinite(x.date) ||
        typeof x.start !== "string" ||
        !Array.isArray(x.moves) ||
        x.moves.some((s) => typeof s !== "string" || s.length > 18)
      )
        throw Error("Invalid library record");
      new Chess(x.start);
    },
    canApply: () =>
      state !== "live" &&
      state !== "drill" &&
      state !== "checking" &&
      !reviewing &&
      !syncing &&
      !(
        $("#notes") &&
        state === "study" &&
        (document.activeElement === $("#notes") ||
          $("#notes").value !== (g.notes || ""))
      ),
    status: libraryStatus,
    render: () => {
      if (view === "Library") library();
      else if (view === "Statistics" || view === "My coach") pages();
      else if (state === "study") {
        if ($("#notes")) $("#notes").value = g.notes || "";
        panel();
      } else if (view === "Training" && !lesson) {
        panel();
        if (topic === "Openings") explore();
      }
    },
  });
}
function cloudDialog() {
  if (!handle || !account) return friends();
  const locked = cfg.libraryAccount && cfg.libraryAccount !== account;
  modal(
    "Cloud sync",
    (privateSync
      ? btn(
          "Sync details",
          () =>
            modal(
              "Sync details",
              privateSync
                .details()
                .map((k) => "<p>" + esc(k) + "</p>")
                .join("") + btn("Back", cloudDialog),
            ),
          "list",
          "tiny",
        )
      : "") +
      row(
        "<b>" +
          esc(profile) +
          " → " +
          esc(handle) +
          "</b>" +
          sp +
          "<small role=status id=syncStatus>" +
          esc(syncStatus) +
          "</small>",
      ) +
      (locked
        ? "<p>This local profile is linked to a different account. Use a separate local profile or sign in to the original account.</p>" +
          btn("Local profiles", profiles)
        : "<p>Merge completed games, saved studies, notes, favorites, game reviews, repertoire and training progress with this account’s private Firebase library.</p><small>Enable on each device. Downloads stay on this computer after sign-out. Live games, credentials, chat and fair-play scans stay local. Automatic sync waits during a game, drill or note edit.</small>" +
          (privateSync
            ? row(
                btn(
                  "Sync now",
                  () => privateSync.connect(),
                  "refresh-cw",
                  "primary",
                ) +
                  btn("Pause sync", () => {
                    cfg.libraryEnabled = false;
                    saveLocal();
                    attachLibrary();
                    cloudDialog();
                  }),
              ) +
              "<small>Pausing keeps both copies. Newer edits win for the same field. The last 12 saved note versions are available from review.</small>"
            : btn(
                "Enable cloud sync",
                () => {
                  cfg.libraryAccount = account;
                  cfg.libraryEnabled = true;
                  saveLocal();
                  attachLibrary();
                  cloudDialog();
                },
                "cloud",
                "primary",
              )) +
          btn("Back to friends", friends)),
  );
}
function noteHistory() {
  const x = g;
  modal(
    "Saved note versions",
    '<div class="stack scroll" style="max-height:55vh">' +
      noteVersions(x)
        .map(
          (v, i) =>
            '<div class="card stack"><small style="white-space:pre-wrap;overflow-wrap:anywhere">' +
            esc(v || "(blank)") +
            "</small>" +
            (i
              ? btn("Restore this note", () => {
                  if (g !== x) return;
                  close();
                  x.notes = v;
                  if ($("#notes")) $("#notes").value = v;
                  persist(x);
                  panel();
                })
              : "<b>Current</b>") +
            "</div>",
        )
        .join("") +
      "</div>",
  );
}

let arena,
  arenaData,
  arenaHandle,
  arenaTab = "Play",
  arenaSelected,
  arenaPending = false,
  arenaInfo = "Connecting…",
  arenaJoin = false,
  arenaClock = 0,
  arenaTraffic,
  arenaRank = [];
const arenaVersion = () => (desktop.emulator ? "ws://127.0.0.1:18787" : null);
async function startArena() {
  if (!account || !handle) return;
  const who = handle;
  if (arena && arenaHandle === who) return;
  const url =
    arenaVersion() || (await (await fetch("arena-config.json")).json()).url;
  if (who !== handle || (arena && arenaHandle === who)) return;
  if (!url) {
    arenaInfo = "Competitive service not configured";
    return;
  }
  arenaHandle = who;
  arena = connectArena({
    url,
    credentials: () => cloud.arenaCredentials(),
    blocks: () => blocked,
    notice,
    status: (msg, usage) => {
      arenaInfo = msg;
      if (usage) arenaTraffic = usage;
      if ($("#arenaInfo")) $("#arenaInfo").textContent = msg;
      if ($("#relayStatus")) $("#relayStatus").textContent = msg;
    },
    ladder: (d) => {
      arenaRank = d.rows;
      arenaRank.pool = d.pool;
      if (dialog.open && $("#arenaDesk")) arenaMenu();
    },
    offline: (name) => {
      if (!match?.arena || (name && name !== match.name)) return;
      match.chat?.suspend();
      if (!name) {
        arenaPending = true;
        board();
      }
      notice(
        "Relay interrupted. Clock continues. Rejoin voice after reconnecting.",
      );
    },
    relay: (id, d) => {
      if (match?.arena !== id) return;
      if (d.review) receiveReview(d);
      else match.chat?.receive(d);
    },
    state: (d, first) => {
      if (handle !== who) return;
      if (first && arenaTab === "Ratings")
        action("ladder", { pool: poolName(time()) });
      const prev = arenaData;
      arenaData = d;
      arenaTraffic = d.traffic;
      const live = d.games.find((x) => x.state === "live");
      if (
        live &&
        match?.arena !== live.id &&
        (arenaJoin || cfg.arenaCurrent === live.id) &&
        state !== "live"
      ) {
        arenaJoin = false;
        enterArena(live);
      } else if (match?.arena) {
        const x = d.games.find((x) => x.id === match.arena);
        if (x && state === "live") {
          if (first) match.chat?.resume(conn);
          applyArena(x);
        }
      } else if (
        live &&
        !prev?.games.some((x) => x.id === live.id && x.state === "live")
      )
        notice("Arena game in progress · open Friends → Arena to rejoin");
      if (
        d.games.some(
          (x) =>
            x.inviter !== who &&
            x.state === "waiting" &&
            !prev?.games.some((y) => y.id === x.id),
        )
      )
        notice("New challenge · Friends → Arena");
      for (const x of d.games.filter((x) => x.state === "done")) {
        const stored = games.find(
          (y) => y.arenaId === x.id && y.player === who && y.result === "*",
        );
        if (!stored || (stored === g && state === "live")) continue;
        Object.assign(stored, {
          result: ["0-1", "1/2-1/2", "1-0"][x.score],
          reason: x.reason,
          moves: x.moves,
          elapsed: x.elapsed,
          clock: x.clock,
          finished: true,
          confirmed: !!x.after,
          ratingAfter: x.after?.[stored.me === "w" ? 0 : 1],
        });
        persist(stored);
        queueReviews([stored], true);
        if (cfg.arenaCurrent === x.id) {
          delete cfg.arenaCurrent;
          saveLocal();
        }
      }
      if (
        dialog.open &&
        $("#arenaDesk") &&
        !["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)
      )
        arenaMenu();
    },
  });
}
function stopArena() {
  arena?.close();
  arena = null;
  arenaData = null;
  arenaHandle = null;
  arenaRank = [];
  arenaJoin = false;
  arenaPending = false;
}
function action(op, data = {}) {
  if (!arena?.ready) {
    stopArena();
    startArena();
    return notice("Reconnect first, then try again.");
  }
  if (["accept", "queue", "ready"].includes(op)) arenaJoin = true;
  if (["leaveQueue", "decline"].includes(op)) arenaJoin = false;
  return arena.send(op, data);
}
function arenaAction(op, extra = {}) {
  return action(op, { id: g.arenaId, ply: g.moves.length, ...extra });
}
function enterArena(x) {
  if (state === "live" || !handle) return;
  close();
  navigate("Play");
  quitQueue();
  const side = x.w === handle ? "w" : "b",
    opponent = side === "w" ? x.b : x.w;
  const prior = games.find((y) => y.arenaId === x.id && y.player === handle);
  const play = prior || game(start, [], side);
  Object.assign(play, {
    white: x.w,
    black: x.b,
    me: side,
    player: handle,
    opponent,
    arenaId: x.id,
    bot: null,
    base: 0,
    pool: x.pool,
    time: x.time,
    ranked: x.rated,
    ratingBefore: x.ratings[side === "w" ? 0 : 1],
    opponentRating: x.ratings[side === "w" ? 1 : 0],
    date: x.started,
    moves: [...x.moves],
    elapsed: x.elapsed,
    clock: { ...x.clock },
    result: "*",
    reason: "",
  });
  cfg.arenaCurrent = x.id;
  saveLocal();
  friend = true;
  branch = false;
  paused = false;
  arenaPending = false;
  const link = (conn = {
    relay: true,
    get open() {
      return !!arena?.ready;
    },
    send: (payload) =>
      arena?.send("relay", { id: x.id, payload: { round: 1, ...payload } }),
    close: () => {},
  });
  match = {
    arena: x.id,
    shared: true,
    withCoach: true,
    round: 1,
    game: play,
    time: x.time,
    name: opponent,
    inControl: side === "w",
  };
  if (
    cfg.chatPolicy !== "Off" &&
    (cfg.chatPolicy !== "Friends only" ||
      people.some((p) => p.name === opponent && p.relation === "friend")) &&
    !blocked.includes(opponent)
  )
    match.chat = matchChat({ on() {}, off() {} }, link, opponent, 1);
  g = play;
  state = "live";
  view = "Play";
  ori = color(side);
  c = position(g);
  ply = x.moves.length;
  lastTick = Date.now();
  render();
  applyArena(x, true);
}
function applyArena(x, initial = false) {
  const changed =
    initial ||
    g.moves.length !== x.moves.length ||
    arenaPending ||
    g.arenaOffer !== x.offer;
  arenaPending = false;
  g.clock = { ...x.clock };
  arenaClock = performance.now();
  if (x.state === "live" && seconds(x.time)) {
    const turn = x.moves.length % 2 ? "b" : "w";
    g.clock[turn] = Math.max(
      0,
      g.clock[turn] - Math.max(0, arenaData.now - x.at) / 1000,
    );
  }
  if (!changed && x.state !== "done") return;
  const newer = x.moves.length > g.moves.length;
  g.moves = [...x.moves];
  g.elapsed = [...x.elapsed];
  g.arenaOffer = x.offer;
  c = position(g);
  ply = g.moves.length;
  lastTick = Date.now();
  if (newer) sound();
  if (x.state === "done") {
    delete cfg.arenaCurrent;
    saveLocal();
    g.confirmed = !!x.after;
    g.finished = true;
    g.ratingAfter = x.after?.[g.me === "w" ? 0 : 1];
    finish(x.reason, x.score === 1 ? null : x.score === 2 ? "w" : "b");
    return;
  }
  persist();
  board();
  panel();
  if (c.turn() === g.me) ground.playPremove();
}
function arenaChallenge(target, rated = true, rematch) {
  if (blocked.includes(target)) return notice("This player is blocked.");
  if (
    action("invite", {
      target,
      time: rematch ? g.time : time(),
      rated,
      rematch,
    })
  ) {
    arenaJoin = true;
    notice("Invitation sent to " + target);
  }
}
function arenaButton(label, fn) {
  return btn(label, fn, "", "tiny");
}
function arenaReport(id) {
  modal(
    "Private report",
    "<p>Attach the server move list, timings, players, clock and result for human review. No chat or audio is attached. Evidence expires 30 days after the last case action.</p><textarea maxlength=400 id=caseNote placeholder='What happened?'></textarea>" +
      btn(
        "Submit report",
        () => {
          const note = $("#caseNote").value.trim();
          if (!note) return notice("Enter a reason first.");
          if (action("report", { id, note })) close();
        },
        "flag",
        "primary",
      ),
  );
}
function casesUI(d) {
  return (
    "<small>Cases and attached evidence expire 30 days after the last case action. Only a human reviewer can restrict rated play. One appeal is available per decision.</small>" +
    (d.cases
      .map((t) => {
        const appeal = t.canAppeal && !t.appeal && t.state === "Decided";
        const inspect = t.evidence
          ? "<p>" +
            esc(t.by + " reported " + t.target + " · " + t.note) +
            "</p><details><summary>Server evidence</summary><p>" +
            esc(
              t.evidence.time +
                " · " +
                t.evidence.reason +
                " · " +
                t.evidence.w +
                " vs " +
                t.evidence.b,
            ) +
            "</p><small>" +
            esc(
              t.evidence.moves
                .map(
                  (s, i) => s + " (" + t.evidence.elapsed[i].toFixed(1) + "s)",
                )
                .join(" "),
            ) +
            "</small></details>" +
            (t.appeal ? "<p>Appeal · " + esc(t.appeal) + "</p>" : "")
          : "";
        return (
          '<section class="card stack"><b>' +
          esc(t.state + " · " + t.game.slice(0, 8)) +
          "</b>" +
          inspect +
          (t.decision
            ? "<small>" +
              esc(t.decision) +
              " · " +
              t.days +
              " days restricted</small>"
            : "") +
          (appeal
            ? arenaButton("Appeal", () => {
                const note = windowPrompt("Explain your appeal", (value) =>
                  action("appeal", { id: t.id, note: value }),
                );
              })
            : "") +
          (d.reviewer &&
          ["Open", "Appealed"].includes(t.state) &&
          ![t.by, t.target].includes(handle)
            ? row(
                [0, 1, 7]
                  .map((days) =>
                    arenaButton(days ? "Restrict " + days + "d" : "Clear", () =>
                      windowPrompt("Decision and reason", (note) =>
                        action("decide", { id: t.id, days, note }),
                      ),
                    ),
                  )
                  .join(""),
                "wrap",
              )
            : "") +
          "</section>"
        );
      })
      .join("") || "<p>No active cases.</p>")
  );
}
function windowPrompt(title, ok) {
  modal(
    title,
    field("arenaValue", "", "Enter details") +
      btn(
        "Confirm",
        () => {
          const value = $("#arenaValue").value.trim();
          if (!value) return notice("Enter details first.");
          ok(value);
          arenaMenu();
        },
        "check",
        "primary",
      ),
  );
}
function clubsUI(d) {
  return (
    arenaButton("Create club", () =>
      windowPrompt("Club name", (name) => action("club", { name })),
    ) +
    d.clubs
      .map(
        (c) =>
          '<section class="card stack"><b>' +
          esc(c.name) +
          "</b><small>Organizer · " +
          esc(c.owner) +
          "</small>" +
          (!c.members
            ? row(
                arenaButton("Join club", () => action("join", { id: c.id })) +
                  arenaButton("Decline", () =>
                    action("declineClub", { id: c.id }),
                  ),
              )
            : "<small>" +
              esc(c.members.join(", ")) +
              "</small>" +
              (c.owner === handle
                ? row(
                    arenaButton("Invite member", () =>
                      windowPrompt("Invite by username", (name) =>
                        action("clubInvite", {
                          id: c.id,
                          target: name.toLowerCase(),
                        }),
                      ),
                    ) +
                      (c.members.length > 1
                        ? ["Round robin", "Swiss"]
                            .map((label) =>
                              arenaButton(label, () =>
                                windowPrompt(
                                  "Tournament name · " + esc(time()),
                                  (name) =>
                                    action("event", {
                                      id: c.id,
                                      time: time(),
                                      name,
                                      swiss: label === "Swiss",
                                    }),
                                ),
                              ),
                            )
                            .join("")
                        : ""),
                    "wrap",
                  )
                : "") +
              d.events
                .filter((e) => e.club === c.id)
                .map((e) =>
                  btn(
                    esc(e.name),
                    () => {
                      arenaSelected = e.id;
                      arenaTab = "Event";
                      arenaMenu();
                    },
                    "trophy",
                    "tiny",
                  ),
                )
                .join("")) +
          "</section>",
      )
      .join("")
  );
}
function eventUI(e) {
  if (!e) return "Choose a tournament in Clubs.";
  return (
    "<h3>" +
    esc(e.name) +
    " · " +
    esc(e.time) +
    "</h3><small>Unrated · points, Sonneborn–Berger, then wins. " +
    (e.swiss
      ? "Swiss · one point for a bye · " + e.maxRounds + " rounds."
      : "Round robin · zero points for byes.") +
    " Both players must ready within two minutes.</small>" +
    e.standings
      .map((r, i) =>
        row(
          "<b>" +
            (i + 1) +
            ". " +
            esc(r.name) +
            (e.withdrawn.includes(r.name) ? " · out" : "") +
            "</b>" +
            sp +
            "<small>" +
            r.points +
            " pts · SB " +
            r.tie +
            " · " +
            r.wins +
            " wins</small>",
        ),
      )
      .join("") +
    (e.swiss && e.owner === handle && e.pairs.at(-1).round < e.maxRounds
      ? arenaButton("Pair next round", () => action("next", { id: e.id }))
      : "") +
    (e.withdrawn.includes(handle)
      ? ""
      : arenaButton("Withdraw", () => {
          if (confirm("Forfeit all remaining games?"))
            action("withdraw", { id: e.id });
        })) +
    e.pairs
      .map((p, index) => {
        const mine = [p.w, p.b].includes(handle);
        const data = { id: e.id, index };
        return (
          '<div class="card stack"><b>' +
          esc("R" + p.round + " · " + (p.w || "Bye") + " – " + (p.b || "Bye")) +
          "</b>" +
          (p.dispute
            ? "<small>Disputed · " +
              esc(p.dispute) +
              "</small>" +
              (handle === e.owner
                ? row(
                    ["Black wins", "Draw", "White wins"]
                      .map((label, score) =>
                        arenaButton(label, () =>
                          action("resolve", { ...data, score }),
                        ),
                      )
                      .join(""),
                    "wrap",
                  )
                : "")
            : p.result === "bye"
              ? "Bye"
              : p.result === ""
                ? p.game
                  ? "Playing"
                  : mine
                    ? arenaButton(
                        p.ready === handle ? "Ready · renew" : "Ready to play",
                        () => action("ready", data),
                      )
                    : "Scheduled"
                : "<small>" +
                  ["0–1", "½–½", "1–0"][p.result] +
                  "</small>" +
                  (mine
                    ? arenaButton("Dispute", () =>
                        windowPrompt("Reason for dispute", (note) =>
                          action("dispute", { ...data, note }),
                        ),
                      )
                    : "")) +
          "</div>"
        );
      })
      .join("")
  );
}
function arenaMenu(tab) {
  if (!handle) return friends();
  if (tab) arenaTab = tab;
  if (tab === "Ratings" && arena?.ready)
    action("ladder", { pool: poolName(time()) });
  if (!arena) {
    cfg.arenaEnabled = true;
    saveLocal();
    startArena().catch((e) => notice(e.message));
  }
  const d = arenaData,
    t = arenaTraffic;
  let body = "";
  if (!arena?.ready || !d)
    body = arenaButton("Reconnect", () => {
      stopArena();
      arenaMenu();
    });
  else if (arenaTab === "Cases") body = casesUI(d);
  else if (arenaTab === "Clubs") body = clubsUI(d);
  else if (arenaTab === "Event")
    body = eventUI(d.events.find((e) => e.id === arenaSelected));
  else if (arenaTab === "Ratings") {
    body =
      "<b>Your Arena rating · " +
      d.me.ratings[arenaRank.pool || poolName(time())].rating +
      "</b>" +
      row(
        select(
          ["Bullet", "Blitz", "Rapid", "Classical", "Daily", "Unlimited"],
          arenaRank.pool || poolName(time()),
          (p) => {
            arenaRank.pool = p;
            action("ladder", { pool: p });
          },
        ) +
          arenaButton("Refresh", () =>
            action("ladder", { pool: arenaRank.pool || poolName(time()) }),
          ),
      ) +
      "<small>Server standings · top 100 activated accounts. Starting ratings come from your Firebase standings on first connection.</small>" +
      arenaRank
        .map((r, i) =>
          row(
            "<b>" +
              (i + 1) +
              ". " +
              esc(r.name) +
              "</b>" +
              sp +
              r.rating +
              " · " +
              r.games +
              " games",
          ),
        )
        .join("");
  } else {
    const matches = d.games.filter(
      (x) => !blocked.includes(x.w) && !blocked.includes(x.b),
    );
    const live = d.games.find((x) => x.state === "live");
    body =
      "<small>All Arena games use the relay. Server clocks keep running across disconnects. Ratings count after two plies. Games are kept for 30 days.</small>" +
      (d.me.until > Date.now()
        ? "<b>Rated play restricted until " +
          esc(new Date(d.me.until).toLocaleString()) +
          "</b>"
        : "") +
      (live
        ? btn("Rejoin game", () => enterArena(live), "play", "primary")
        : field("arenaOpponent", "", "Exact username") +
          row(
            btn(
              "Rated challenge",
              () =>
                arenaChallenge($("#arenaOpponent").value.trim().toLowerCase()),
              "swords",
              "primary",
            ) +
              arenaButton("Casual challenge", () =>
                arenaChallenge(
                  $("#arenaOpponent").value.trim().toLowerCase(),
                  false,
                ),
              ),
            "wrap",
          ) +
          btn(
            d.queue ? "Leave rated queue" : "Find rated game · " + esc(time()),
            () =>
              d.queue
                ? action("leaveQueue")
                : action("queue", { time: time() }),
            "search",
            "tiny",
          )) +
      matches
        .filter((x) => x.state !== "live")
        .map(
          (x) =>
            '<section class="card stack"><b>' +
            esc(x.w + " vs " + x.b + " · " + x.time) +
            "</b><small>" +
            esc(
              (x.rated ? "Rated" : "Casual") + " · " + (x.reason || "Pending"),
            ) +
            "</small>" +
            (x.state === "waiting"
              ? row(
                  (x.inviter !== handle
                    ? arenaButton("Accept game", () =>
                        action("accept", { id: x.id }),
                      )
                    : "") +
                    arenaButton(
                      x.inviter !== handle ? "Decline" : "Cancel invite",
                      () => action("decline", { id: x.id }),
                    ),
                )
              : row(
                  arenaButton("Review game", () => enterArena(x)) +
                    arenaButton("Report game", () => arenaReport(x.id)),
                )) +
            "</section>",
        )
        .join("");
  }
  const alert = t && (t.packets >= 240000 || t.bytes >= 400000000);
  modal(
    "Arena · " + esc(handle),
    '<div id=arenaDesk class="stack">' +
      row(
        "<small id=arenaInfo>" +
          esc(arenaInfo) +
          "</small>" +
          sp +
          arenaButton(
            cfg.relayOnly ? "Relay only on" : "Relay only off",
            () => {
              if (state === "live") return notice("Finish the game first.");
              cfg.relayOnly = !cfg.relayOnly;
              saveLocal();
              if (cfg.relayOnly) {
                quitQueue();
                challenge?.close();
                challenge = null;
                social?.destroy();
                social = null;
              } else online();
              arenaMenu();
            },
          ),
      ) +
      (t
        ? "<small>" +
          (alert ? "Relay budget alert · " : "") +
          "Daily chat relay · " +
          (t.bytes / 1000000).toFixed(2) +
          " / 500 MB · " +
          t.packets +
          " / 300,000 packets</small>"
        : "") +
      tabs(["Play", "Clubs", "Ratings", "Cases"], arenaTab, (v) => {
        arenaTab = v;
        if (v === "Ratings") {
          arenaRank = [];
          action("ladder", { pool: poolName(time()) });
        }
        arenaMenu();
      }) +
      '<div class="stack scroll" style="max-height:54vh">' +
      body +
      "</div></div>",
  );
}

function friends() {
  const msg = "<small id=socialMsg role=status></small>";
  if (!cloud)
    return modal(
      "Friends",
      "<p>Online accounts are waiting for the publisher to connect Firebase. Local games and training are available.</p>",
    );
  if (!account)
    return modal(
      "Friends",
      btn(
        "Continue with Google",
        attempt(async () => {
          socialMessage("Finish signing in with your browser.");
          await cloud.google();
        }),
        "external-link",
        "primary",
      ) +
        '<p>Or sign in with email. Friends see only your username.</p><input id=email type=email placeholder="Email"><input id=password type=password placeholder="Password">' +
        row(
          [false, true]
            .map((create) =>
              btn(
                create ? "Create account" : "Sign in",
                attempt(() =>
                  cloud.login($("#email").value, $("#password").value, create),
                ),
                "",
                create ? "" : "primary",
              ),
            )
            .join(""),
        ) +
        btn(
          "Reset password",
          attempt(async () => {
            await cloud.reset($("#email").value);
            socialMessage("Check your email for a reset link.");
          }),
        ) +
        msg,
    );
  const logout = btn(
    "Sign out",
    attempt(async () => {
      if (state === "live") throw Error("Finish the game first.");
      await cloud.logout();
    }),
  );
  if (!handle)
    return modal(
      "Choose a unique username",
      "<p>3–24 characters. Your permanent public name starts with a letter and can include digits and underscores.</p>" +
        field("handle", "", "Username") +
        btn(
          "Claim username",
          attempt(() => cloud.claim($("#handle").value)),
          "check",
          "primary",
        ) +
        msg +
        logout,
    );
  online();
  modal(
    "Friends · " + esc(handle),
    btn("Arena", () => arenaMenu("Play"), "trophy", "primary") +
      row(
        "<small id=presence></small>" +
          sp +
          btn(
            "Leaderboard",
            () => (desktop.emulator ? leaderboard() : arenaMenu("Ratings")),
            "trophy",
            "tiny",
          ) +
          logout,
      ) +
      row(
        btn("Cloud sync", cloudDialog, "cloud") +
          btn("Public matchmaking", lobby, "swords") +
          btn("Communication", privacy),
      ) +
      row(
        field("findUser", "", "Exact username") +
          btn(
            "Search",
            attempt(async () => {
              $("#found").innerHTML = "";
              const n = await cloud.find($("#findUser").value);
              $("#found").innerHTML = row(
                esc(n) +
                  sp +
                  (people.some((x) => x.name === n)
                    ? "Already listed"
                    : btn(
                        "Send request",
                        attempt(async () => {
                          await cloud.send(n);
                          $("#found").innerHTML = "";
                          socialMessage("Request sent");
                        }),
                        "user-plus",
                        "primary",
                      )),
              );
              paint();
            }),
            "search",
          ),
      ) +
      "<div id=found></div>" +
      msg +
      "<small>Rated PvP shows your username, rating and game count to signed-in players.</small><small>Play settings · " +
      esc(time()) +
      " · " +
      (cfg.side === "r" ? "Random" : color(cfg.side)) +
      '</small><div class="stack scroll" style="max-height:40vh" id=socialList></div>',
  );
  renderPeople();
}
setInterval(() => {
  pulse(true);
  renderPeople();
}, 55000);
setInterval(() => {
  pulse();
  renderPeople();
}, 2000);

const pickOne = (a) => a[Math.floor(Math.random() * a.length)];
const seenPositions = new Set();
let generator;
function candidate(mode) {
  const p = new Chess();
  if (mode === "Mate in one" || mode === "Endgame") {
    p.clear();
    const squares = Array.from(
      { length: 64 },
      (_, i) => "abcdefgh"[i % 8] + (1 + Math.floor(i / 8)),
    );
    const place = (type, color, choices = squares) => {
      const sq = pickOne(choices.filter((s) => !p.get(s)));
      p.put({ type, color }, sq);
    };
    place(
      "k",
      "b",
      squares.filter((s) => /[ah18]/.test(s)),
    );
    place("k", "w");
    if (mode === "Mate in one") {
      place("q", "w");
      place(pickOne(["q", "r", "b", "n"]), "w");
    } else {
      for (const side of ["w", "b"]) {
        place(pickOne(["n", "r", "b"]), side);
        for (let i = 0; i < 3; i++)
          place(
            "p",
            side,
            squares.filter((s) => !/[18]/.test(s)),
          );
      }
    }
    if (
      p.inCheck() ||
      p.isAttacked(p.findPiece({ type: "k", color: "b" })[0], "w")
    )
      return;
  } else {
    const opening = pickOne(lines);
    for (const san of opening?.moves.slice(0, 12) || []) p.move(san);
    const count = 3 + Math.floor(Math.random() * 14);
    for (let i = 0; i < count; i++) {
      const list = p.moves();
      if (!list.length) return;
      p.move(pickOne(list));
    }
  }
  if (!p.isGameOver() && !seenPositions.has(p.fen())) return p;
}
async function chooseExercise() {
  const focus = group(mistakes(), weakness)[0]?.[0] || "general";
  const modes = [
    "Mate in one",
    "Tactics",
    "Calculation",
    "Endgame",
    "Practice position",
  ];
  const fallback =
    focus === "checkmate"
      ? modes[0]
      : focus.startsWith("endgame")
        ? modes[3]
        : pickOne(modes);
  if (!cfg.model) return fallback;
  const prompt =
    "Select a fresh chess exercise for " +
    estimate() +
    " Elo. Most frequent weakness is " +
    focus +
    ". Previous drill was " +
    (lesson?.name || "none") +
    ". Rotate topics. Respond with one exact label only from " +
    modes.join(", ");
  try {
    const choice = await Promise.race([
      postJSON("coach", { model: cfg.model, prompt }),
      new Promise((r) => setTimeout(() => r(""), 8000)),
    ]);
    return (
      modes.find((m) => choice.toLowerCase().includes(m.toLowerCase())) ||
      fallback
    );
  } catch {
    return fallback;
  }
}
async function generateLesson(request) {
  const id = ++token;
  modal(
    "Building a position",
    "<p>Stockfish is checking candidate moves…</p>" + btn("Cancel", close),
  );
  const mode = request === "Adaptive mix" ? await chooseExercise() : request;
  generator ||= engine();
  try {
    while (
      dialog.open &&
      token === id &&
      view === "Training" &&
      dialog.textContent.includes("Building a position")
    ) {
      await new Promise((r) => setTimeout(r, 10));
      const p = candidate(mode);
      if (
        !p ||
        (mode === "Mate in one" && !p.moves().some((m) => m.endsWith("#")))
      )
        continue;
      const fen = p.fen(),
        [best, next] = await generator(fen, 10, 2);
      if (
        !best ||
        !next ||
        !dialog.open ||
        token !== id ||
        !dialog.textContent.includes("Building a position")
      )
        continue;
      if (
        mode === "Tactics" &&
        (!/[x+#]/.test(best.line[0]) ||
          best.score - next.score < 130 ||
          best.score < 0)
      )
        continue;
      if (mode === "Calculation") {
        if (best.line.length < 3 || best.score - next.score < 60) continue;
        p.move(best.line[0]);
        p.move(best.line[1]);
        const [follow, alt] = await generator(p.fen(), 10, 2);
        if (!follow || (alt && follow.score - alt.score < 50)) continue;
        best.line[2] = follow.line[0];
        if (
          !dialog.open ||
          token !== id ||
          !dialog.textContent.includes("Building a position")
        )
          return;
      }
      if (mode !== "Mate in one" && best.score - next.score < 35) continue;
      if ((cfg.sessions || []).some((s) => s.position === positionKey(fen)))
        continue;
      seenPositions.add(fen);
      if (seenPositions.size > 2000)
        seenPositions.delete(seenPositions.values().next().value);
      close();
      const moves = best.line.slice(0, mode === "Calculation" ? 3 : 1);
      drill(mode, fen, moves, true, mode === "Mate in one");
      lesson.generated = request;
      lesson.motif = diagnose(fen, best.line);
      lesson.solution = moves;
      if (!lesson.mate)
        lesson.feedback =
          mode === "Calculation"
            ? "Find the engine line through your next two moves."
            : "Find Stockfish’s top move.";
      panel();
      return;
    }
  } catch (e) {
    close();
    notice(e.message);
  }
}
async function coachLesson(l) {
  assist(l);
  if (!replay(l.start, l.solution))
    return notice("This line needs fresh analysis.");
  const line = l.solution.join(" ");
  l.feedback = "Engine line · " + line + " — " + idea(l.start, l.solution[0]);
  panel();
  if (!cfg.model) return;
  try {
    const tip = await postJSON("coach", {
      model: cfg.model,
      prompt: choose(
        "Give one short chess practice tip for a " +
          estimate() +
          " Elo player. Exercise " +
          l.name +
          ". FEN " +
          l.start +
          ". Verified line " +
          line +
          ". Explain the idea without additional variations.",
      ),
    });
    if (lesson === l && teaching(tip)) {
      l.feedback += " Coach · " + teaching(tip, l.start, l.solution);
      panel();
    }
  } catch {}
}
function lessonTools(l) {
  return (
    btn(
      "Next position",
      () => generateLesson(l.generated),
      "refresh-cw",
      "primary",
    ) +
    btn("Explain solution", () => coachLesson(l), "lightbulb") +
    btn(
      "Practice against bot",
      () =>
        modal(
          "Choose your side",
          ["w", "b"]
            .map((side) =>
              btn(color(side), () => {
                close();
                friend = false;
                lesson = null;
                begin(game(l.start, [], side));
              }),
            )
            .join(""),
        ),
      "swords",
    )
  );
}

let blocked = [],
  unwatchBlocks,
  queueStop,
  pool = [],
  queueTimer,
  queueClock;
const poolName = (t) => {
  const n = seconds(t) + 40 * Number(t.split("+")[1] || 0);
  return !n
    ? "Unlimited"
    : t.includes("day")
      ? "Daily"
      : n < 180
        ? "Bullet"
        : n < 600
          ? "Blitz"
          : n < 1800
            ? "Rapid"
            : "Classical";
};
let records = {},
  stopRatings,
  boardRequest = 0;
const waiting = new Map();
function rating(t) {
  return records[poolName(t)]?.rating ?? 1200;
}
function syncRatings() {
  stopRatings?.();
  records = {};
  for (const stop of waiting.values()) stop();
  waiting.clear();
  if (view === "Statistics") pages();
  if (!handle) return;
  const owner = handle;
  stopRatings = cloud.watchRatings(
    (pool, value) => {
      if (handle !== owner) return;
      records[pool] = value;
      if (view === "Statistics") pages();
      if (queueStop && poolName(queueClock) === pool) postCard();
      if ($("#myStanding")?.dataset.pool === pool)
        $("#myStanding").textContent = myStanding(pool);
    },
    () => notice("Account ratings are unavailable."),
  );
  for (const x of games)
    if (x.player === owner && x.pendingRating) submitGame(x);
}
function rateGame(x) {
  if (!x.pool || !x.session || !x.ranked || x.moves.length < 2 || x.finished)
    return;
  x.finished = Date.now();
  x.pendingRating = true;
  submitGame(x);
}
async function submitGame(x) {
  if (!handle || x.player !== handle || waiting.has(x.id)) return;
  const owner = handle;
  const fail = () => {
    waiting.delete(x.id);
    if (handle === owner)
      notice("Rating pending. ChessLab will retry on reconnect.");
  };
  try {
    const id = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(x.session),
        ),
      ),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
    if (handle !== owner) return;
    const r = {
      pool: x.pool,
      white: x.me === "w" ? owner : x.opponent,
      black: x.me === "b" ? owner : x.opponent,
      score: x.result === "1-0" ? 2 : x.result === "0-1" ? 0 : 1,
      plies: x.moves.length,
    };
    waiting.set(x.id, () => {});
    const stop = await cloud.settle(
      id,
      r,
      () => {
        waiting.delete(x.id);
        if (handle !== owner) return;
        x.pendingRating = false;
        x.confirmed = true;
        persist(x);
        if (g === x && state === "study") panel();
      },
      fail,
    );
    if (handle !== owner || !x.pendingRating) stop();
    else waiting.set(x.id, stop);
  } catch (e) {
    fail();
  }
}
window.addEventListener("online", () => {
  for (const x of games) if (x.pendingRating) submitGame(x);
});
function myStanding(p) {
  const s = records[p];
  return (
    handle +
    " · " +
    (s ? s.rating + " · " + s.games + " rated games" : "Loading…")
  );
}
async function leaderboard(p = poolName(time()), history = [null]) {
  if (!handle) return friends();
  const seq = ++boardRequest,
    owner = handle;
  const names = ["Bullet", "Blitz", "Rapid", "Classical", "Daily", "Unlimited"];
  const index = history.length - 1;
  modal(
    "Legacy standings",
    row(
      select(names, p, (n) => leaderboard(n)) +
        sp +
        btn("Refresh", () => leaderboard(p), "refresh-cw", "tiny"),
    ) +
      '<b id=myStanding data-pool="' +
      p +
      '">' +
      esc(myStanding(p)) +
      '</b><small>Confirmed PvP results · 1200 starting rating · ties ordered by username</small><div id=standings class="scroll" style="max-height:44vh">Loading…</div><div id=rankPages></div>',
  );
  const box = $("#standings");
  try {
    const { rows, cursor } = await cloud.leaders(p, history[index]);
    if (seq !== boardRequest || !box.isConnected || owner !== handle) return;
    box.innerHTML = rows.length
      ? '<table style="width:100%;text-align:left;border-spacing:0 .6em;font-variant-numeric:tabular-nums"><thead><tr><th>#</th><th>Player</th><th>Rating</th><th>Games</th></tr></thead><tbody>' +
        rows
          .map(
            (x, i) =>
              "<tr " +
              (x.name === handle
                ? 'style="font-weight:800;background:#72b67633"'
                : "") +
              "><td>" +
              (index * 50 + i + 1) +
              "</td><td>" +
              esc(x.name) +
              (x.name === handle ? " · You" : "") +
              "</td><td>" +
              x.rating +
              "</td><td>" +
              x.games +
              "</td></tr>",
          )
          .join("") +
        "</tbody></table>"
      : index
        ? "End of standings."
        : "No rated " + p + " games yet.";
    $("#rankPages").innerHTML = row(
      (index
        ? btn("Previous", () => leaderboard(p, history.slice(0, -1)))
        : "") +
        sp +
        (rows.length === 50
          ? btn("Next", () => leaderboard(p, [...history, cursor]))
          : ""),
    );
    paint();
  } catch {
    box.textContent =
      "Could not load standings. Check your connection and refresh.";
  }
}
function ratingsPanel() {
  const recent = (cfg.sessions || []).slice(-20);
  return (
    '<div class="card stack"><h3>Account ratings</h3>' +
    (handle
      ? btn(
          "Arena standings",
          () => {
            arenaMenu("Ratings");
            if (arena?.ready) action("ladder", { pool: poolName(time()) });
          },
          "trophy",
          "primary",
        )
      : "") +
    (handle
      ? "<small>" +
        esc(handle) +
        " · Legacy standings. Rated play now uses Arena.</small>" +
        ["Bullet", "Blitz", "Rapid", "Classical", "Daily", "Unlimited"]
          .map((p) =>
            row(
              btn(p, () => leaderboard(p), "trophy", "tiny") +
                sp +
                (records[p]
                  ? records[p].rating + " · " + records[p].games + " games"
                  : "Loading…"),
            ),
          )
          .join("")
      : "<small>Sign in to sync your ratings across devices.</small>") +
    btn(
      handle ? "Legacy standings" : "Sign in for standings",
      () => leaderboard(),
      "trophy",
      "primary",
    ) +
    "<small>Training · " +
    recent.filter((x) => x.first).length +
    " first tries solved in " +
    recent.length +
    " recent drills</small></div>"
  );
}

function quitQueue() {
  if (!queueStop) return;
  queueStop();
  queueStop = null;
  clearInterval(queueTimer);
  pool = [];
  cloud.queue(null).catch(() => {});
}
function postCard() {
  if (!queueStop || state === "live" || !dialog.open || !$("#queueList"))
    return quitQueue();
  cloud
    .queue({
      peer: social.id,
      rating: rating(queueClock),
      clock: queueClock,
      gap: cfg.range || 200,
    })
    .catch((e) => {
      quitQueue();
      socialMessage(e.message);
    });
}
function lobby() {
  if (cfg.relayOnly) return arenaMenu("Play");
  if (!social?.open || state === "live")
    return notice("Connect and finish your game first.");
  quitQueue();
  queueClock = time();
  modal(
    "Public matchmaking",
    "<p>" +
      esc(queueClock) +
      " · " +
      poolName(queueClock) +
      " · " +
      rating(queueClock) +
      " account rating</p><small>Join to share your username, range, rating, time control and connection ID with signed-in players. Direct games are casual. Use Arena for rated games. Both players must accept a direct peer connection. Closing this window leaves the pool. Stale listings expire from view after 75 seconds.</small>" +
      block(
        "Rating range ±",
        select([100, 200, 400, 4000], cfg.range || 200, (v) => {
          cfg.range = Number(v);
          save();
          if (queueStop) postCard();
        }),
      ) +
      row(
        btn(
          "Join pool",
          () => {
            if (queueStop) return;
            queueStop = cloud.lobby((list) => {
              pool = list.filter(
                (x) =>
                  x.name !== handle &&
                  x.clock === queueClock &&
                  !blocked.includes(x.name) &&
                  Math.abs(x.rating - rating(queueClock)) <=
                    Math.min(x.gap, cfg.range || 200),
              );
              drawQueue();
            });
            queueTimer = setInterval(postCard, 30000);
            postCard();
          },
          "swords",
          "primary",
        ) +
          btn("Leave", () => {
            quitQueue();
            friends();
          }),
      ) +
      '<small id=socialMsg></small><div class="stack scroll" id=queueList></div>',
  );
}
function eligible(x) {
  return (
    !!queueStop &&
    x.seen?.toMillis() > Date.now() - 75000 &&
    !blocked.includes(x.name)
  );
}
function drawQueue() {
  const el = $("#queueList");
  if (!el || !queueStop) return;
  const rows = pool.filter(eligible);
  const key = JSON.stringify(rows.map((x) => [x.name, x.rating, x.peer]));
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML =
    rows
      .map((x) =>
        row(
          esc(x.name) +
            " · " +
            x.rating +
            sp +
            btn("Challenge", () => inviteFriend({ ...x, public: true })) +
            (() => {
              const game = games.find(
                (g) =>
                  g.session &&
                  g.result === "*" &&
                  g.opponent === x.name &&
                  g.player === handle &&
                  g.time === queueClock,
              );
              return game
                ? btn("Rejoin", () =>
                    inviteFriend({ ...x, public: true }, game),
                  )
                : "";
            })(),
        ),
      )
      .join("") || "<p>Waiting for a compatible player…</p>";
}
dialog.addEventListener("close", () => {
  if (!dialog.open || !$("#queueList")) quitQueue();
});
function privacy() {
  modal(
    "Communication",
    block(
      "Match chat and calls",
      select(
        ["Everyone", "Friends only", "Off"],
        cfg.chatPolicy || "Everyone",
        (v) => {
          cfg.chatPolicy = v;
          save();
        },
      ),
    ) +
      "<small>Applies to new matches. Voice calls always require joining. Blocking removes the friendship and prevents new requests.</small>" +
      blocked
        .map((n) =>
          row(
            esc(n) +
              sp +
              btn(
                "Unblock",
                attempt(async () => {
                  await cloud.block(n, false);
                  friends();
                }),
              ),
          ),
        )
        .join("") +
      btn("Back", friends),
  );
}
async function blockPlayer(n) {
  if (!confirm("Block " + n + " and remove their friendship or request?"))
    return;
  await cloud.block(n, true);
  const contact = people.find((x) => x.name === n);
  if (contact) await cloud.remove(contact.id);
  if (match?.name === n) {
    closeChat();
    match.shared = false;
    match.withCoach = false;
    match.coach = null;
    panel();
  }
  close();
  notice("Blocked " + n);
}
let fairWorker, fairJob;
function monitorGame(x) {
  if (
    !x.opponent ||
    x.result === "*" ||
    x.fairScan ||
    x.moves.length < 24 ||
    cfg.autoFair === false
  )
    return;
  setTimeout(() => {
    if (g === x && state === "study" && !fairJob) scanFair(x);
  }, 600);
}
async function scanFair(x) {
  if (
    !x.opponent ||
    x.result === "*" ||
    g !== x ||
    state !== "study" ||
    fairJob
  )
    return;
  const job = (fairJob = { game: x, percent: 0 });
  const valid = () => fairJob === job && state === "study" && g === x;
  const rows = [],
    p = new Chess(x.start);
  try {
    for (const [i, san] of x.moves.entries()) {
      if (!valid()) return;
      if (p.turn() !== x.me) {
        const moves = p.moves();
        const skip =
          moves.length === 1
            ? "Forced"
            : book.has([...p.history(), san].join(" "))
              ? "Book"
              : null;
        if (skip) rows[i] = { skip };
        else {
          fairWorker ??= engine();
          const [first, second] = await fairWorker(p.fen(), 13, 2);
          if (!valid()) return;
          if (!first || !second) throw Error();
          rows[i] = {
            best: first.line[0],
            alt: second.line[0],
            gap: Math.max(0, first.score - second.score),
            phase: x.report?.[i]?.phase,
          };
        }
      }
      p.move(san);
      job.percent = Math.round(((i + 1) * 100) / x.moves.length);
      if ($("#scanProgress"))
        $("#scanProgress").textContent = job.percent + "%";
    }
    if (!valid()) return;
    x.fairScan = { rows, depth: 13 };
    await persist(x);
  } catch {
    if (valid())
      notice("Could not finish the fair-play scan. Retry from review.");
  } finally {
    if (fairJob === job) {
      fairJob = null;
      if (g === x && state === "study") {
        if (dialog.open && $("#fairDetails")) fairDetails(x);
        panel();
      }
    }
  }
}
function fairButton(x) {
  const s = summarize(decisions(x));
  const title =
    fairJob?.game === x
      ? "Scanning…"
      : x.fairScan && s.flags.length
        ? "Fair play · " + s.flags.length + " signals"
        : "Fair play";
  return btn(title, () => fairDetails(x), "shield-check", "tiny");
}
function fairChart(rows) {
  const timed = rows.filter((r) => r.seconds != null);
  if (!timed.length) return "";
  const max = Math.max(1, ...timed.map((r) => r.seconds));
  return (
    "<details class=fairChart><summary>Move time chart · peak " +
    max.toFixed(1) +
    " s</summary><small>Bar height shows observed time. Green marks a first choice, blue another move and gray an excluded or unscored move.</small><div>" +
    rows
      .map((r) => {
        const label =
          Math.floor(r.i / 2) +
          1 +
          (r.i % 2 ? "… " : ". ") +
          r.san +
          " · " +
          (r.seconds == null ? "No time" : r.seconds.toFixed(1) + " s") +
          " · " +
          (r.excluded ||
            (!r.best ? "Unscored" : r.hit ? "First choice" : "Other move"));
        return (
          '<button title="' +
          esc(label) +
          '" aria-label="' +
          esc(label) +
          '" ' +
          act(() => {
            if (following())
              return notice("Request board control to navigate.");
            close();
            jump(r.i);
          }) +
          '><span style="height:' +
          Math.max(4, (100 * (r.seconds || 0)) / max) +
          "%;background:" +
          (!r.best || r.excluded
            ? "#9298a3"
            : r.hit
              ? "var(--green)"
              : "#5896cb") +
          '"></span></button>'
        );
      })
      .join("") +
    "</div></details>"
  );
}
function fairDetails(x, filter = "All moves") {
  if (state !== "study" || x !== g || x.result === "*") return;
  const rows = decisions(x),
    s = summarize(rows),
    active = fairJob?.game === x;
  const earlier = games
    .filter(
      (y) =>
        y !== x &&
        y.opponent === x.opponent &&
        y.player === x.player &&
        y.pool === x.pool &&
        y.fairScan &&
        y.date < x.date,
    )
    .slice(0, 10);
  const baseline = summarize(earlier.flatMap((y) => decisions(y)));
  const shown = rows.filter(
    (r) =>
      filter === "All moves" ||
      (filter === "Large gap"
        ? r.gap >= 100
        : filter === "Excluded"
          ? r.excluded
          : r.hit && !r.excluded),
  );
  const status = x.fairScan
    ? "Stockfish · depth 13"
    : x.report
      ? "Game review · depth 10"
      : "Timing only";
  modal(
    "Fair play · " + esc(x.opponent),
    "<div class=stack id=fairDetails>" +
      row(
        "<small>" +
          status +
          "</small>" +
          sp +
          (active
            ? "<b id=scanProgress>" +
              fairJob.percent +
              "%</b>" +
              btn("Stop", () => {
                fairJob = null;
                fairDetails(x);
                panel();
              })
            : btn(
                x.fairScan ? "Rescan" : "Run scan",
                () => {
                  if (fairJob) return notice("Another scan is finishing.");
                  scanFair(x);
                  fairDetails(x);
                },
                "scan",
                "primary",
              )),
      ) +
      "<small>Local analysis only. These patterns cannot establish cheating. Openings, tactics, connection delays and engine depth affect the results.</small>" +
      (x.fairScan || x.report
        ? '<div class="fairMetrics">' +
          [
            [s.hits + "/" + s.total, "First choices"],
            [s.strong + "/" + s.critical, "Large gaps matched"],
            [s.longest, "Longest matching run"],
            [
              s.timed ? s.median.toFixed(1) + " s" : "—",
              "Median · " + s.timed + " timed",
            ],
          ]
            .map(
              ([v, k]) => "<div><b>" + v + "</b><small>" + k + "</small></div>",
            )
            .join("") +
          "</div>" +
          "<small>Excluded " +
          s.excluded +
          " book or forced moves. Large gap means at least 100 centipawns between the top two lines. Timing excludes sub-half-second moves, recorded interruptions and daily games.</small>" +
          (baseline.total && x.fairScan
            ? "<small>Previous " +
              earlier.length +
              " scanned games here against this player in " +
              esc(x.pool) +
              " · " +
              baseline.hits +
              "/" +
              baseline.total +
              " first choices.</small>"
            : "") +
          (s.flags.length
            ? s.flags.map((f) => "<b>• " + esc(f) + "</b>").join("")
            : "<small>" +
              (s.total < 20
                ? "Small sample · fewer than 20 eligible moves."
                : "No review thresholds reached.") +
              "</small>")
        : "<small>Run a scan for engine comparisons.</small>") +
      fairChart(rows) +
      row(
        select(
          ["All moves", "Large gap", "First choices", "Excluded"],
          filter,
          (v) => fairDetails(x, v),
        ) +
          btn(
            cfg.autoFair === false ? "Auto scan off" : "Auto scan on",
            () => {
              cfg.autoFair = cfg.autoFair === false;
              save();
              fairDetails(x, filter);
            },
            "",
            "tiny",
          ),
      ) +
      "<small>Automatic scans start after 24 plies in completed PvP games. Select a move to inspect its starting position.</small>" +
      '<div class="stack scroll" style="max-height:26vh">' +
      (shown
        .map((r) =>
          row(
            btn(
              Math.floor(r.i / 2) + 1 + (r.i % 2 ? "… " : ". ") + esc(r.san),
              () => {
                if (following())
                  return notice("Request board control to navigate.");
                close();
                jump(r.i);
              },
              "",
              "tiny",
            ) +
              "<small>" +
              esc(
                r.excluded ||
                  (r.best
                    ? (r.hit ? "✓ " : "Best ") +
                      r.best +
                      (r.alt
                        ? " vs " +
                          r.alt +
                          " · " +
                          (r.gap >= 8000 ? "mate line" : r.gap + " cp")
                        : "")
                    : "Pending"),
              ) +
              "</small>" +
              sp +
              "<small>" +
              (r.seconds == null ? "—" : r.seconds.toFixed(1) + "s") +
              "</small>",
          ),
        )
        .join("") || "<small>No moves in this filter.</small>") +
      "</div></div>" +
      btn("Player options", () => safety(x), "user-round"),
  );
}

function safety(x) {
  const n = x.opponent;
  modal(
    "Player options · " + esc(n),
    (x.result === "*" ? "" : fairButton(x)) +
      (x.arenaId && x.result !== "*"
        ? btn("Attach game to report", () => arenaReport(x.arenaId))
        : "") +
      (match?.chat
        ? btn("Disconnect chat and voice", () => {
            match.chat.close();
            match.chat = null;
            close();
            panel();
          })
        : "") +
      (handle && handle === x.player
        ? btn(
            "Block player",
            attempt(() => blockPlayer(n)),
          ) +
          "<p>Send the publisher both usernames, time of report and category only. No automatic penalties.</p>" +
          row(
            ["Conduct", "Fair play", "Stalling"]
              .map((reason) =>
                btn(
                  reason,
                  attempt(async () => {
                    if (confirm("Send " + reason + " report?")) {
                      await cloud.report(n, reason);
                      close();
                      notice("Report submitted");
                    }
                  }),
                ),
              )
              .join(""),
          )
        : ""),
  );
}
function resumeGame(x) {
  if (state === "live") return notice("Finish the current game first.");
  const contact = people.find((y) => y.name === x.opponent && activeFriend(y));
  if (!contact || handle !== x.player)
    return notice(
      "Sign in as " +
        x.player +
        ". Connect as friends or both join the same public pool and choose Rejoin there.",
    );
  inviteFriend(contact, x);
}
function restoreGame(d, name) {
  const x = games.find(
    (y) =>
      y.session === d.resume &&
      y.opponent === name &&
      y.player === handle &&
      y.result === "*",
  );
  return x &&
    x.me === d.side &&
    x.time === d.time &&
    JSON.stringify(x.moves) === JSON.stringify(d.moves)
    ? x
    : null;
}
function resumeButton(x) {
  if (x.arenaId && x.result === "*")
    return btn("Rejoin", () => arenaMenu("Play"));
  return x.session && x.result === "*"
    ? btn("Rejoin", () => resumeGame(x), "rotate-ccw")
    : "";
}
setInterval(() => {
  drawQueue();
  if (!match?.sync || state !== "live" || !friend || !conn?.open) return;
  if (Date.now() - match.lastSeen > 18000) {
    const old = conn;
    reconnecting(old);
    old.close();
    return;
  }
  conn.send({
    heartbeat: true,
    ply: g.moves.length,
    left: g.clock[g.me],
    round: match.round,
  });
}, 3000);

save();
render();
if (!localStorage.setup) wizard(true);
try {
  cloud = connect(
    await fetch("/firebase-config.json").then((r) => r.json()),
    desktop.emulator,
    updatePeople,
    (e) => socialMessage(e.message),
  );
} catch {
  notice("Online services unavailable");
}
load().catch(() => notice("Opening database unavailable"));
fetch("/api/models")
  .then((r) => r.json())
  .then((a) => {
    models = a;
    if (!models.includes(cfg.model)) cfg.model = models[0];
  })
  .catch(() => {});
if (cfg.username) sync(cfg.username);
setInterval(() => sync(cfg.username), 3600000);

setInterval(() => {
  let refs = new Set(
    [
      ...document.querySelectorAll("[onclick],[onchange],[oninput],[ontoggle]"),
    ].flatMap((el) =>
      el
        .getAttributeNames()
        .filter((a) => a.startsWith("on"))
        .map((k) => Number(el.getAttribute(k).match(/runAction\((\d+)/)?.[1])),
    ),
  );
  for (let id of handlers.keys()) if (!refs.has(id)) handlers.delete(id);
}, 30000);

function checkpoint(reason, id) {
  const r = window.desktop.snapshots(reason, id);
  if (r?.error || !r) throw Error(r?.error || "Recovery unavailable");
  return r;
}
function dailyCopy() {
  if (!localStorage.setup || state === "live") return;
  try {
    checkpoint("Daily");
  } catch (e) {
    notice("Backup failed · " + e.message);
  }
}
setTimeout(dailyCopy, 2500);
setInterval(dailyCopy, 3600000);
function recoveryList() {
  const rows = checkpoint("list");
  modal(
    "Recovery points",
    "<small>Last 20 copies for " +
      esc(profile) +
      ". Stored on this computer. Keep an external backup too.</small>" +
      btn(
        "Create recovery point",
        () => {
          checkpoint("Manual");
          recoveryList();
        },
        "archive",
        "primary",
      ) +
      '<div class="stack scroll" style="max-height:46vh">' +
      rows
        .map((r) =>
          row(
            "<div>" +
              esc(new Date(r.created).toLocaleString()) +
              "<br><small>" +
              esc(r.reason + " · " + r.version) +
              "</small></div>" +
              sp +
              btn("Preview", () => previewCopy(r)),
          ),
        )
        .join("") +
      "</div>" +
      btn("Back", backups),
  );
}
function previewCopy(r) {
  const x = checkpoint("preview", r.id);
  function restore(mode) {
    if (syncing || batchBusy || reviewing || state !== "setup")
      return notice("Pause reviews and finish any import or game first.");
    if (
      mode === "restore" &&
      !confirm(
        "Replace this profile’s library and training? A recovery point will be kept.",
      )
    )
      return;
    privateSync?.close();
    try {
      checkpoint(mode, r.id);
      location.reload();
    } catch (err) {
      attachLibrary();
      throw err;
    }
  }
  modal(
    "Restore preview",
    "<p>" +
      esc(profile) +
      " · " +
      esc(new Date(r.created).toLocaleString()) +
      "</p><b>" +
      x.games +
      " games · " +
      x.notes +
      " with notes · " +
      x.marked +
      " with drawings</b><p>" +
      x.openings +
      " repertoire entries · " +
      x.sessions +
      " training sessions</p><small>Current library has " +
      x.current +
      " games. Open a separate local profile to compare safely, or replace this library and training. Cloud sync and automatic review will be paused.</small>" +
      btn("Open as new profile", () => restore("clone"), "copy", "primary") +
      btn("Replace current library", () => restore("restore")) +
      btn("Back", recoveryList),
  );
}
function backups() {
  modal(
    "Local library",
    btn("Recovery points", recoveryList, "history", "primary") +
      "<p>Keep a separate copy of your games, notes and favorites. Restore adds missing games to the current profile. Reviews can be regenerated.</p>" +
      btn(
        "Download backup",
        () => {
          let a = document.createElement("a");
          a.href = URL.createObjectURL(
            new Blob(
              [
                JSON.stringify({
                  chesslab: 1,
                  games: games.map(
                    ({ report, libraryFields, libraryId, ...x }) => x,
                  ),
                }),
              ],
              { type: "application/json" },
            ),
          );
          a.download =
            "ChessLab-" + new Date().toISOString().slice(0, 10) + ".json";
          a.click();
          setTimeout(() => URL.revokeObjectURL(a.href), 5000);
        },
        "download",
      ) +
      block(
        "Restore backup",
        '<input type=file accept=".json" ' +
          act(async (el) => {
            let data = JSON.parse(await el.files[0].text());
            if (data.chesslab !== 1 || !Array.isArray(data.games))
              throw Error("Choose a ChessLab backup");
            let known = new Set(
                games.map((x) => x.date + ":" + x.moves.join(" ")),
              ),
              batch = [];
            for (let item of data.games) {
              if (
                !Number.isFinite(item.date) ||
                typeof item.start !== "string" ||
                !Array.isArray(item.moves) ||
                item.moves.some((m) => typeof m !== "string")
              )
                throw Error("Invalid game data");
              let x = {
                owner: profile,
                id: uid(),
                date: item.date,
                start: item.start,
                moves: position(item).history(),
                notes: String(item.notes || ""),
                star: !!item.star,
                white: String(item.white),
                black: String(item.black),
                result: String(item.result || "*"),
                time: String(item.time || "Unlimited"),
                url: String(item.url || ""),
                me: ["w", "b"].includes(item.me) ? item.me : undefined,
                whiteElo: Number(item.whiteElo) || undefined,
                blackElo: Number(item.blackElo) || undefined,
              };
              let id = x.date + ":" + x.moves.join(" ");
              if (known.has(id)) continue;
              if (
                Number.isInteger(item.bot) &&
                bots[item.bot] &&
                item.clock &&
                Number.isFinite(item.clock.w) &&
                Number.isFinite(item.clock.b)
              ) {
                x.bot = item.bot;
                x.clock = { w: item.clock.w, b: item.clock.b };
                x.base = Number(item.base) || 0;
              }
              batch.push(x);
              known.add(id);
            }
            if (
              !confirm(
                "Add " +
                  batch.length +
                  " missing games with " +
                  batch.filter((x) => x.notes).length +
                  " annotated games? Existing games stay unchanged.",
              )
            )
              return;
            checkpoint("Before import");
            for (const x of batch) privateSync?.localGame(x);
            await db.setMany(batch.map((x) => [x.id, x]));
            games.push(...batch);
            queueReviews(batch, true);
            games.sort((a, b) => b.date - a.date);
            close();
            pages();
            notice(batch.length + " games restored");
          }, "onchange") +
          ">",
      ),
  );
}
window.addEventListener("pagehide", () => {
  if (state === "live") persist();
});

// Only review positions are evaluated here. Never expose engine hints in a match.
function quickLines(fen) {
  if (!quickCache.has(fen)) {
    if (quickCache.size >= 120)
      quickCache.delete(quickCache.keys().next().value);
    quickCache.set(
      fen,
      reviewEngine(fen, 10, 2).then((lines) => {
        if (!lines.length) quickCache.delete(fen);
        return lines;
      }),
    );
  }
  return quickCache.get(fen);
}
async function refreshReview() {
  const snapshot = currentReview;
  if (!snapshot || state !== "study") return;
  const moves = snapshot.moves;
  const valid = () => snapshot === currentReview && state === "study";
  for (
    let offset = 0;
    offset < Math.min(moves.length, cfg.commentary ? 3 : 1);
    offset++
  ) {
    const i = moves.length - 1 - offset,
      m = moves[i];
    let r = (!branch || i < selectedId) && g.report?.[i];
    if (!r || r.best !== r.line?.[0] || !replay(m.before, r.line)) {
      const before = await quickLines(m.before);
      if (!valid() || !before.length) return;
      const afterPosition = new Chess(m.after);
      const after =
        afterPosition.isGameOver() || (!offset && c.isGameOver())
          ? []
          : await quickLines(m.after);
      if (!valid()) return;
      r = grade(
        before,
        after[0]?.score ?? (afterPosition.isCheckmate() ? -10000 : 0),
        m,
        moves.slice(0, i + 1).map((x) => x.san),
      );
    }
    const number = m.before.split(" ")[5] + (m.color === "w" ? ". " : "… ");
    const better = r.best !== m.san && r.loss >= 2;
    const reason = idea(m.before, better ? r.best : m.san);
    const side = m.color === "w" ? "White" : "Black";
    const text = better
      ? side + " could have played " + r.best + " instead. " + reason
      : reason;
    snapshot.notes[offset] = { m, r, number, text };
    drawReview();
  }
}
function drawReview() {
  const s = currentReview;
  if (!s || state !== "study" || s.fen !== c.fen()) return;
  const latest = s.notes[0],
    badge = $("#moveBadge");
  badge.hidden = !latest;
  if (latest) {
    const { m, r } = latest;
    const [symbol, ...words] = r.tag.split(" ");
    let x = m.to.charCodeAt(0) - 97,
      y = 8 - Number(m.to[1]);
    if (ori === "black") {
      x = 7 - x;
      y = 7 - y;
    }
    badge.style.left = (x + 0.96) * 12.5 + "%";
    badge.style.top = (y + 0.04) * 12.5 + "%";
    badge.textContent = symbol;
    badge.dataset.kind = words[0];
    badge.setAttribute("aria-label", m.san + " · " + r.tag);
    badge.title = words.join(" ");
    const moves = s.moves.map((m) => m.san);
    const name =
      words[0] === "Book" && g.start === start && book.get(moves.join(" "));
    badge.classList.toggle("bookControl", !!name);
    badge.onclick = null;
    badge.onkeydown = null;
    badge.removeAttribute("role");
    badge.removeAttribute("tabindex");
    if (name) {
      badge.title = name;
      badge.dataset.edge = x < 3 ? "left" : x > 4 ? "right" : "center";
      badge.setAttribute("aria-label", "Practice " + name);
      badge.setAttribute("role", "button");
      badge.tabIndex = 0;
      badge.onclick = () => practiceOpening(moves);
      badge.onkeydown = (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          badge.click();
        }
      };
    }
  }
  const bar = $("#evaluation"),
    label = $("#evalText"),
    fill = $("#whiteFill");
  const mate = c.isCheckmate();
  const n = mate
    ? c.turn() === "w"
      ? -10000
      : 10000
    : c.isGameOver()
      ? 0
      : variations.length
        ? variations[0].score * (c.turn() === "w" ? 1 : -1)
        : latest?.r.score;
  const white = (n ?? 0) >= 0;
  const bottom = white === (ori === "white");
  const share =
    Math.abs(n) > 9800
      ? white
        ? 100
        : 0
      : 50 + 44 * Math.tanh((n ?? 0) / 480);
  fill.style.height = share + "%";
  fill.style.top = ori === "white" ? "auto" : "0";
  fill.style.bottom = ori === "white" ? "0" : "auto";
  label.style.top = bottom ? "auto" : "7px";
  label.style.bottom = bottom ? "7px" : "auto";
  label.style.color = white ? "#17191a" : "#fff";
  label.textContent =
    n == null
      ? "…"
      : mate
        ? "#"
        : Math.abs(n) > 9800
          ? score(Math.abs(n))
          : Math.abs(n / 100).toFixed(1);
  bar.title =
    n == null
      ? "Evaluating…"
      : (n === 0 ? "Equal" : white ? "White" : "Black") +
        (mate ? " wins by checkmate" : " · " + score(n));
  bar.setAttribute("aria-label", bar.title);
  const box = $("#spokenNotes");
  if (!box) return;
  const best = variations[0]?.line[0];
  const side = c.turn() === "w" ? "White" : "Black";
  const lead =
    s.tip ||
    (best
      ? best.endsWith("#")
        ? side + " can now deliver checkmate with " + best + "."
        : side + " can play " + best + ". " + idea(c.fen(), best)
      : "");
  if (lead) coachHistory.set(s.fen, lead);
  const rows = s.notes.map(({ m, r, number, text }, i) => {
    let note = text;
    const followUp = coachHistory.get(m.after);
    if (followUp) note += " " + followUp;
    if (i === 0)
      s.speech =
        (m.color === "w" ? "White" : "Black") +
        " played " +
        m.san +
        ". " +
        r.tag.split(" ").slice(1).join(" ") +
        ". " +
        note;
    return (
      '<div class="coachEntry"><b>' +
      esc(number + m.san) +
      "</b> <span>" +
      (r.tag === "📖 Book"
        ? bookControl(
            s.moves.slice(0, s.moves.length - i).map((move) => move.san),
          )
        : esc(r.tag)) +
      "</span><p>" +
      esc(note) +
      "</p></div>"
    );
  });
  const html =
    rows.join("") ||
    "<p>" +
      esc(
        s.moves.length
          ? "Checking the move…"
          : lead || "Evaluating the position…",
      ) +
      "</p>";
  if (box.innerHTML !== html) box.innerHTML = html;
  if (!s.moves.length) s.speech = lead;
  if (
    !match?.coach &&
    cfg.readCoach &&
    !cfg.silent &&
    s.speech &&
    (lead || c.isGameOver()) &&
    s.spoken !== s.speech
  ) {
    s.spoken = s.speech;
    readNote(s.speech);
  }
}
