const fs = require("fs"),
  path = require("path"),
  { Worker } = require("worker_threads"),
  { spawn } = require("child_process");
module.exports = (root, scripts) => {
  fs.mkdirSync(root, { recursive: true });
  let job,
    status = {},
    child,
    selected,
    endpoint,
    secret;
  const levels = ["light", "balanced", "advanced", "expert"],
    installed = (k) => fs.existsSync(path.join(root, k + ".installed"));
  function install(items) {
    if (job) return;
    const groups = [
      ...new Set(
        items
          .filter((x) => [...levels, "voice", "microphone"].includes(x))
          .flatMap((x) => [levels.includes(x) ? "llama" : "runtime", x]),
      ),
    ].filter((x) => !installed(x));
    if (!groups.length) {
      status = { finished: true };
      return;
    }
    status = { label: "Preparing" };
    job = new Worker(path.join(__dirname, "download.cjs"), {
      workerData: { root, groups },
    });
    job.on("message", (x) => (status = x));
    job.on("error", (e) => (status = { error: e.message }));
    job.on("exit", () => (job = null));
  }
  async function coach(model, prompt) {
    if (selected !== model || !child) {
      child?.kill();
      const net = require("net"),
        s = net.createServer();
      await new Promise((r) => s.listen(0, "127.0.0.1", r));
      const port = s.address().port;
      s.close();
      secret = require("crypto").randomUUID();
      endpoint = "http://127.0.0.1:" + port;
      selected = model;
      const proc = (child = spawn(
        path.join(root, "llama", "llama-server.exe"),
        [
          "-m",
          path.join(root, model + ".gguf"),
          "--port",
          String(port),
          "--api-key",
          secret,
          "-c",
          "4096",
          "--jinja",
        ],
        { windowsHide: true, stdio: "ignore" },
      ));
      proc.on("error", () => {
        if (child === proc) child = null;
      });
      proc.on("exit", () => {
        if (child === proc) child = null;
      });
    }
    const headers = {
      "Content-Type": "application/json",
      Authorization: "Bearer " + secret,
    };
    for (let i = 0; i < 120 && child; i++) {
      if (
        await fetch(endpoint + "/health", { headers })
          .then((r) => r.ok)
          .catch(() => false)
      ) {
        const r = await fetch(endpoint + "/v1/chat/completions", {
          method: "POST",
          headers,
          body: JSON.stringify({
            messages: [{ role: "user", content: prompt + " /no_think" }],
            max_tokens: 300,
            chat_template_kwargs: { enable_thinking: false },
          }),
        });
        return (await r.json()).choices[0].message.content;
      }
      await new Promise((r) => setTimeout(r, 500));
    }
    throw Error("Model unavailable");
  }
  return {
    root,
    scripts,
    install,
    coach,
    installed,
    models: () => levels.filter(installed),
    status: () => ({
      ...status,
      installed: [...levels, "voice", "microphone"].filter(installed),
    }),
    stop() {
      child?.kill();
      job?.terminate();
    },
  };
};
