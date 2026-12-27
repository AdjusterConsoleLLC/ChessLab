const { randomUUID } = require("node:crypto");
module.exports = function google(app, openBrowser) {
  let pending;
  app.post("/api/google/start", async (req, res) => {
    if (!openBrowser) return res.sendStatus(403);
    const state = randomUUID(),
      id = randomUUID();
    const origin = "http://localhost:" + req.socket.localPort;
    pending = { state, id, origin, expires: Date.now() + 180000 };
    try {
      await openBrowser(origin + "/google.html#" + state);
      res.json({ id });
    } catch {
      res.sendStatus(503);
    }
  });
  app.post("/google/complete", (req, res) => {
    const { state, idToken } = req.body || {};
    if (
      !pending ||
      pending.expires < Date.now() ||
      pending.origin !== req.headers.origin ||
      pending.state !== state ||
      !state ||
      typeof idToken !== "string" ||
      !idToken ||
      idToken.length > 16000
    )
      return res.sendStatus(403);
    pending.state = null;
    pending.idToken = idToken;
    res.sendStatus(204);
  });
  app.post("/api/google/result", (req, res) => {
    res.set("Cache-Control", "no-store");
    if (!pending || pending.id !== req.body?.id || pending.expires < Date.now())
      return res.sendStatus(410);
    if (!pending.idToken) return res.sendStatus(202);
    const data = pending;
    pending = null;
    res.json({ idToken: data.idToken });
  });
};
