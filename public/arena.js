export function connectArena({
  url,
  credentials,
  state,
  relay,
  offline,
  status,
  notice,
  ladder,
  blocks,
}) {
  let ws,
    retry,
    timer,
    refresh,
    closed = false,
    ready = false,
    attempt = 0,
    last = 0;
  function send(op, body = {}) {
    if (!ready || ws?.readyState !== 1) {
      notice("Arena disconnected. Reconnecting…");
      return false;
    }
    ws.send(JSON.stringify({ ...body, op, v: 2 }));
    return true;
  }
  function clear() {
    clearTimeout(retry);
    clearInterval(timer);
    clearInterval(refresh);
  }
  function open() {
    if (closed) return;
    clear();
    status("Connecting…");
    const socket = (ws = new WebSocket(url));
    const auth = async () => {
      try {
        const info = await credentials();
        if (socket === ws && socket.readyState === 1)
          socket.send(JSON.stringify({ ...info, v: 2, op: "auth" }));
      } catch {
        socket.close();
      }
    };
    socket.onopen = () => {
      last = Date.now();
      auth();
      refresh = setInterval(auth, 2400000);
      timer = setInterval(() => {
        if (Date.now() - last > 35000) return socket.close();
        if (ready) send("ping", { at: Date.now() });
      }, 12000);
    };
    socket.onmessage = (e) => {
      if (closed || socket !== ws) return;
      last = Date.now();
      const d = JSON.parse(e.data);
      if (d.type === "error") {
        notice(d.message);
        return;
      }
      if (d.type === "offline") return offline(d.name);
      if (d.type === "relay") return relay(d.id, d.payload);
      if (d.type === "ladder") return ladder(d);
      if (d.type === "pong")
        return status(
          "Relay · " + Math.max(0, Date.now() - d.at) + " ms",
          d.traffic,
        );
      if (d.type !== "state") return;
      const first = !ready;
      ready = true;
      attempt = 0;
      if (first) {
        status("Relay connected", d.traffic);
        send("blocks", { names: blocks() });
        send("ping", { at: Date.now() });
      }
      state(d, first);
    };
    socket.onclose = (e) => {
      if (closed || socket !== ws) return;
      ready = false;
      clear();
      offline();
      if (e.code === 4001 || e.code === 4003) {
        status(e.code === 4001 ? "Active on another device" : "Sign in again");
        return;
      }
      status("Reconnecting · server clock continues");
      retry = setTimeout(
        open,
        Math.min(30000, 1000 * 2 ** Math.min(5, attempt++)),
      );
    };
  }
  open();
  return {
    send,
    get ready() {
      return ready;
    },
    close() {
      closed = true;
      clear();
      ws?.close();
    },
  };
}
export function voiceRelay(stream, link) {
  const audio = new AudioContext({ sampleRate: 16000 }),
    source = audio.createMediaStreamSource(stream),
    processor = audio.createScriptProcessor(4096, 1, 1);
  let at = 0;
  audio.resume().catch(() => {});
  processor.onaudioprocess = (e) => {
    if (!link.open || !stream.getAudioTracks()[0]?.enabled) return;
    const values = e.inputBuffer.getChannelData(0);
    const pcm = Int16Array.from(
      values,
      (x) => Math.min(1, Math.max(-1, x)) * 32767,
    );
    link.send({
      audio: btoa(String.fromCharCode(...new Uint8Array(pcm.buffer))),
    });
  };
  source.connect(processor);
  processor.connect(audio.destination);
  return {
    play(value) {
      if (typeof value !== "string" || value.length > 11000) return;
      try {
        const raw = Uint8Array.from(atob(value), (v) => v.charCodeAt(0));
        if (raw.length !== 8192) return;
        const buffer = audio.createBuffer(1, 4096, 16000);
        buffer.copyToChannel(
          Float32Array.from(new Int16Array(raw.buffer), (v) => v / 32768),
          0,
        );
        const node = audio.createBufferSource();
        node.buffer = buffer;
        node.connect(audio.destination);
        if (at < audio.currentTime || at > audio.currentTime + 1)
          at = audio.currentTime + 0.04;
        node.start(at);
        at += buffer.duration;
      } catch {}
    },
    close() {
      processor.onaudioprocess = null;
      source.disconnect();
      processor.disconnect();
      audio.close();
    },
  };
}
