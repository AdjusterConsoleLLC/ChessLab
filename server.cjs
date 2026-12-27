module.exports = (components, secret, openBrowser) => {
  const app = require("express")(),
    port = 4782;
  const local = "http://127.0.0.1:11434/api/";
  const path = require("node:path");
  const voiceDir = path.join(components.root, "voice");
  let worker, idle;
  const requests = [];
  function speakNext() {
    clearTimeout(idle);
    while (requests.length && requests[0].destroyed) requests.shift();
    if (!requests.length) {
      idle = setTimeout(() => {
        worker?.stdin.end();
        worker = null;
      }, 180000);
      return;
    }
    if (!worker) {
      const child = (worker = require("node:child_process").spawn(
        path.join(components.root, "python", "python.exe"),
        [path.join(components.scripts, "speech.py"), voiceDir],
        { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
      ));
      const fail = () => {
        if (worker !== child) return;
        worker = null;
        child.kill();
        for (const res of requests.splice(0))
          if (!res.destroyed) res.sendStatus(503);
      };
      child.on("error", fail);
      child.on("exit", fail);
      child.stdin.on("error", fail);
      require("node:readline")
        .createInterface({ input: child.stdout })
        .on("line", (line) => {
          if (worker !== child) return;
          const res = requests.shift();
          if (!res.destroyed) {
            if (line)
              res
                .type("audio/wav")
                .set("Cache-Control", "no-store")
                .send(Buffer.from(line, "base64"));
            else res.sendStatus(503);
          }
          speakNext();
        });
    }
    worker.stdin.write(JSON.stringify(requests[0].locals.speech) + "\n");
  }
  app.use(require("express").json());
  app.use("/api", (req, res, next) =>
    req.headers["x-chesslab-session"] === secret ? next() : res.sendStatus(403),
  );
  require("./google.cjs")(app, openBrowser);
  app.get("/api/tablebase", async (req, res) => {
    const fen = req.query.fen;
    if (
      typeof fen !== "string" ||
      fen.length > 110 ||
      !/^[prnbqkPRNBQK1-8/]+ [wb] - (-|[a-h][36]) [0-9]+ [0-9]+$/.test(fen) ||
      (fen.split(" ")[0].match(/[a-z]/gi) || []).length > 7
    )
      return res.sendStatus(400);
    try {
      const response = await fetch(
        "https://tablebase.lichess.ovh/standard?fen=" + encodeURIComponent(fen),
        { signal: AbortSignal.timeout(7500) },
      );
      if (!response.ok) throw Error();
      const { category, moves } = await response.json();
      res.json({
        category,
        moves: moves.map(({ san, category }) => ({ san, category })),
      });
    } catch {
      res.sendStatus(503);
    }
  });
  app.get("/api/components", (req, res) => res.json(components.status()));
  app.post("/api/components", (req, res) => {
    components.install(req.body.items);
    res.json(components.status());
  });
  async function json(url, options) {
    const response = await fetch(url, options);
    if (!response.ok) throw Error("Request failed " + response.status);
    return response.json();
  }
  let listener, listening, releaseListener;
  app.post(
    "/api/listen",
    require("express").raw({ type: "audio/pcm", limit: "1mb" }),
    (req, res) => {
      if (
        !Buffer.isBuffer(req.body) ||
        req.body.length < 3200 ||
        req.body.length % 2
      )
        return res.sendStatus(400);
      if (listening) return res.sendStatus(429);
      clearTimeout(releaseListener);
      if (!listener) {
        const dir = path.dirname(voiceDir);
        const child = (listener = require("node:child_process").spawn(
          path.join(components.root, "python", "python.exe"),
          [
            path.join(components.scripts, "listen.py"),
            path.join(dir, "whisper-base.en"),
          ],
          { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
        ));
        const fail = () => {
          if (child !== listener) return;
          listener = null;
          child.kill();
          listening?.(null);
        };
        child.on("error", fail);
        child.on("exit", fail);
        child.stdin.on("error", fail);
        require("node:readline")
          .createInterface({ input: child.stdout })
          .on("line", (line) => {
            if (child !== listener) return;
            try {
              listening?.(JSON.parse(line));
            } catch {
              fail();
            }
          });
      }
      const deadline = setTimeout(() => listener?.kill(), 30000);
      listening = (result) => {
        clearTimeout(deadline);
        listening = null;
        releaseListener = setTimeout(() => {
          listener?.stdin.end();
          listener = null;
        }, 300000);
        if (res.destroyed) return;
        if (typeof result?.text !== "string") return res.sendStatus(503);
        res.set("Cache-Control", "no-store").json(result);
      };
      listener.stdin.write(req.body.toString("base64") + "\n");
    },
  );
  app.post("/api/speech", (req, res) => {
    const text = req.body?.text;
    const { voice = "lessac", speed = 1 } = req.body || {};
    if (
      !["lessac", "ryan", "alan", "alba"].includes(voice) ||
      !Number.isFinite(speed) ||
      speed < 0.6 ||
      speed > 1.6
    )
      return res.sendStatus(400);
    res.locals.speech = { text, voice, speed };
    if (typeof text !== "string" || !text.trim() || text.length > 2200)
      return res.sendStatus(400);
    if (!components.installed("voice"))
      return require("./windows-voice.cjs")(res, text, speed);
    if (requests.length >= 5) return res.sendStatus(429);
    requests.push(res);
    if (requests.length === 1) speakNext();
  });
  app.get("/api/models", async (req, res) =>
    res.json([
      ...components.models(),
      ...(await json(local + "tags", { signal: AbortSignal.timeout(1200) })
        .then((r) => r.models.map((m) => m.name))
        .catch(() => [])),
    ]),
  );
  app.post("/api/coach", async (req, res) => {
    const { model, prompt } = req.body;
    if (components.models().includes(model))
      return res.json(await components.coach(model, prompt));
    const reply = await json(local + "generate", {
      method: "POST",
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { num_predict: 420 },
      }),
    });
    res.json(reply.response);
  });
  app.get("/api/archive/:name", async (req, res) => {
    let { name } = req.params,
      { month } = req.query;
    if (
      !/^[\w-]{1,40}$/.test(name) ||
      !/^([0-9]{4}\/[0-9]{2}|archives)$/.test(month)
    )
      return res.sendStatus(400);
    res.json(
      await json(
        "https://api.chess.com/pub/player/" + name + "/games/" + month,
        {
          headers: { "User-Agent": "ChessLab/1.0 Personal chess library" },
        },
      ),
    );
  });
  app.use(require("express").static(__dirname + "/public"));
  app.use((err, req, res, next) => res.status(502).json(String(err.message)));
  return app.listen(0, "127.0.0.1");
};
