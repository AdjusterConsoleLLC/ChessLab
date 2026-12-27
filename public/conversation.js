import { speaking, stopVoice, unlockVoice } from "./voice.js";

export function conversation({ ask, read, notify, allowed, positionKey }) {
  const box = document.createElement("div");
  box.className = "conversation";
  box.innerHTML =
    '<div class="row"><button class="tiny" aria-pressed="false"><i data-lucide="mic"></i><span>Hands-free</span></button><small role="status"></small></div><div class="transcript"></div>';
  const button = box.querySelector("button"),
    label = box.querySelector("span"),
    status = box.querySelector("small"),
    log = box.lastElementChild;
  let session,
    frames = [],
    active = false,
    quiet = 0,
    voiced = 0,
    background = 0.002,
    resumeAt = 0;
  function reset() {
    frames = [];
    active = false;
    quiet = voiced = 0;
  }
  function show(message) {
    label.textContent = session ? "Stop mic" : "Hands-free";
    button.classList.toggle("active", !!session);
    button.setAttribute("aria-pressed", String(!!session));
    status.textContent = message;
  }
  function stop(reason = "") {
    if (session) {
      const old = session;
      session = null;
      old.abort.abort();
      old.stream?.getTracks().forEach((t) => t.stop());
      old.context?.close();
      stopVoice();
    }
    reset();
    log.textContent = "";
    show(reason);
  }
  function resume() {
    reset();
    if (!session || session.busy) return;
    resumeAt = performance.now() + 450;
    show(speaking ? "Coach speaking…" : "Listening · English");
  }
  window.addEventListener("coachplayback", resume);
  window.addEventListener("pagehide", () => stop());
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && session) stop("Mic off · window hidden");
  });
  async function send(s, parts) {
    s.busy = true;
    reset();
    show("Transcribing…");
    try {
      const result = await fetch("/api/listen", {
        method: "POST",
        headers: { "Content-Type": "audio/pcm" },
        body: new Blob(parts),
        signal: s.abort.signal,
      });
      if (!result.ok)
        throw Error("Speech recognition unavailable. Restart ChessLab.");
      const q = (await result.json()).text.trim();
      if (session !== s || !allowed()) return;
      if (!q) {
        log.textContent = "I didn’t catch that. Please try again.";
        return;
      }
      if (
        /^(?:please )?(?:stop listening|turn off (?:the )?(?:microphone|mic)|stop microphone)[.!?]?$/i.test(
          q,
        )
      ) {
        stop("Mic off");
        return;
      }
      log.textContent = "You: " + q;
      show("Thinking…");
      const answer = await ask(q, s.abort.signal, s.position);
      if (session !== s || !allowed() || !answer) return;
      log.textContent = "You: " + q + "\nCoach: " + answer;
      read(answer.slice(0, 850));
    } catch (e) {
      if (session === s) stop(e.message || "Microphone error");
    } finally {
      if (session === s) {
        s.busy = false;
        resume();
      }
    }
  }
  function frame(s, data) {
    if (session !== s || s.busy || speaking || performance.now() < resumeAt)
      return;
    if (!allowed()) {
      stop();
      return;
    }
    let sum = 0;
    for (const n of data) sum += n * n;
    const level = Math.sqrt(sum / data.length) / 32768;
    const loud = level > Math.max(0.009, background * 3);
    frames.push(data);
    if (!active) {
      if (!loud) background = background * 0.95 + Math.min(0.02, level) * 0.05;
      if (frames.length > 12) frames.shift();
      voiced = loud ? voiced + 1 : 0;
      if (voiced >= 2) {
        s.position = positionKey();
        active = true;
        show("Hearing you…");
      }
      return;
    }
    if (loud) {
      quiet = 0;
      voiced++;
    } else quiet++;
    if (quiet >= 31 || frames.length >= 800) {
      if (voiced >= 6) send(s, frames);
      else resume();
    }
  }
  async function start() {
    if (!allowed()) return notify("Unmute sound to start hands-free coaching.");
    const s = (session = { abort: new AbortController(), busy: true });
    stopVoice();
    unlockVoice();
    show("Allow microphone access");
    try {
      s.context = new AudioContext({ sampleRate: 16000 });
      await s.context.resume();
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
      if (session !== s) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      s.stream = stream;
      stream.getAudioTracks()[0].onended = () => {
        if (s === session) stop("Microphone disconnected");
      };
      await s.context.audioWorklet.addModule("/mic-worklet.js");
      if (session !== s) return;
      const node = new AudioWorkletNode(s.context, "coach-mic");
      node.port.onmessage = (e) => frame(s, e.data);
      s.context.createMediaStreamSource(stream).connect(node);
      // The worklet's output is silence, never amplified microphone input.
      node.connect(s.context.destination);
      s.busy = false;
      resume();
    } catch (e) {
      if (session === s)
        stop(
          e.name === "NotAllowedError"
            ? "Allow the microphone in Chrome site settings."
            : "Couldn’t open the microphone. Check your input device.",
        );
    }
  }
  button.onclick = () => (session ? stop("Mic off") : start());
  return {
    box,
    stop,
    get enabled() {
      return !!session;
    },
  };
}
