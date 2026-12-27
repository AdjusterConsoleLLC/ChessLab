import { voiceRelay } from "./arena.js";
export function matchChat(peer, link, opponent, round) {
  const box = document.createElement("section");
  box.className = "matchChat";
  box.innerHTML = `<div class="row"><b>Game chat</b><span class=grow></span><button type=button data-toggle>Hide chat</button></div>
 <div data-body><div role=log aria-label="Game messages"></div>
 <form class=row><input id=matchText maxlength=400 autocomplete=off placeholder="Message opponent" aria-label="Message opponent"><button class=primary>Send</button></form></div>
 <div class=row data-controls></div><small role=status></small>`;
  const find = (s) => box.querySelector(s),
    log = find("[role=log]"),
    input = find("input"),
    controls = find("[data-controls]"),
    status = find("small");
  let closed = false,
    local = null,
    remote = false,
    call = null,
    requesting = false,
    epoch = 0,
    muted = false,
    connected = false,
    unread = 0;
  const audio = new Audio();
  audio.autoplay = true;
  const send = (data) => {
    if (!closed && link.open) link.send({ round, ...data });
  };
  function line(who, text) {
    const entry = document.createElement("div"),
      name = document.createElement("strong");
    name.textContent = who + "  ";
    entry.append(name, document.createTextNode(text));
    log.append(entry);
    if (log.childElementCount > 100) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    if (find("[data-body]").hidden)
      find("[data-toggle]").textContent = "Show chat (" + ++unread + ")";
  }
  find("[data-toggle]").onclick = (e) => {
    const body = find("[data-body]");
    body.hidden = !body.hidden;
    unread = 0;
    e.currentTarget.textContent = body.hidden ? "Show chat" : "Hide chat";
    log.scrollTop = log.scrollHeight;
  };
  find("form").onsubmit = (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text || closed || !link.open) return;
    send({ message: text });
    line("You", text);
    input.value = "";
    input.focus();
  };
  function button(label, fn) {
    const b = document.createElement("button");
    b.textContent = label;
    b.onclick = fn;
    controls.append(b);
  }
  function draw(message) {
    controls.replaceChildren();
    if (local) {
      button(muted ? "Unmute" : "Mute", () => {
        muted = !muted;
        local.getAudioTracks().forEach((t) => (t.enabled = !muted));
        draw();
      });
      button("Leave voice", () => stop(true));
    } else if (!requesting) {
      button(remote ? "Join voice" : "Start voice", start);
      if (remote) button("Decline voice", () => stop(true));
    }
    status.textContent =
      message ||
      (requesting
        ? "Requesting microphone…"
        : local
          ? connected
            ? muted
              ? "Microphone muted"
              : "Voice connected"
            : remote
              ? "Connecting voice…"
              : "Waiting for opponent to join…"
          : remote
            ? "Your opponent invited you to voice chat."
            : "Microphone off · Voice is shared only after both join.");
  }
  function stop(signal, reason) {
    epoch++;
    if (signal) send({ voice: false });
    const old = call;
    call = null;
    const stream = local;
    local = null;
    requesting = remote = muted = connected = false;
    stream?.getTracks().forEach((track) => track.stop());
    audio.pause();
    audio.srcObject = null;
    old?.close();
    draw(reason);
  }
  function attach(channel) {
    if (!channel) return stop(true, "Voice unavailable. Try again.");
    call = channel;
    channel.on("stream", (stream) => {
      if (call !== channel) return;
      connected = true;
      audio.srcObject = stream;
      draw();
      audio.play().catch(() => {
        if (channel === call) button("Play audio", () => audio.play());
      });
    });
    const end = () => {
      if (call === channel) stop(true, "Voice ended.");
    };
    channel.on("close", end);
    channel.on("error", end);
    setTimeout(() => {
      if (call === channel && !connected)
        stop(true, "Voice connection timed out.");
    }, 20000);
  }
  function dial() {
    if (link.relay) {
      if (local && remote && !call) {
        call = voiceRelay(local, link);
        connected = true;
        draw();
      }
      return;
    }
    if (local && remote && !call && peer.id < link.peer) {
      try {
        attach(
          peer.call(link.peer, local, {
            metadata: { round, connection: link.connectionId },
          }),
        );
      } catch {
        stop(true, "Voice unavailable.");
      }
    }
  }
  function answer(incoming) {
    if (
      closed ||
      !local ||
      call ||
      incoming.peer !== link.peer ||
      incoming.metadata?.connection !== link.connectionId ||
      incoming.metadata?.round !== round ||
      peer.id < link.peer
    )
      return incoming.close();
    attach(incoming);
    incoming.answer(local);
  }
  peer.on("call", answer);
  async function start() {
    const id = ++epoch;
    requesting = true;
    draw();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
        video: false,
      });
      if (closed || epoch !== id) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      local = stream;
      requesting = false;
      stream.getAudioTracks()[0].onended = () => {
        if (local === stream) stop(true, "Microphone disconnected.");
      };
      send({ voice: true });
      draw();
      dial();
    } catch {
      if (epoch === id)
        stop(true, "Microphone unavailable. Check microphone permissions.");
    }
  }
  draw();
  return {
    box,
    suspend() {
      stop(false, "Connection interrupted.");
    },
    resume(next) {
      link = next;
      draw("Reconnected · Voice is off. Join again when ready.");
    },
    receive(d) {
      if (closed || d.round !== round) return;
      if (link.relay && d.audio && local && remote) call?.play?.(d.audio);
      if (
        typeof d.message === "string" &&
        d.message.length <= 400 &&
        d.message.trim()
      )
        line(opponent, d.message.trim());
      if (d.voice === true) {
        remote = true;
        draw();
        dial();
      }
      if (d.voice === false) stop(false, "Voice chat closed.");
    },
    close() {
      closed = true;
      peer.off("call", answer);
      stop(false);
      log.replaceChildren();
      input.value = "";
    },
  };
}
