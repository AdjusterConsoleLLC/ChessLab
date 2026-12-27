const { app } = require("electron"),
  http = require("http"),
  fs = require("fs"),
  path = require("path"),
  os = require("os"),
  assert = require("assert/strict");
const temp = fs.mkdtempSync(path.join(os.tmpdir(), "ChessLab-update-test-"));
app.setPath("userData", temp);
app.setVersion("1.0.0");
app
  .whenReady()
  .then(async () => {
    const info = JSON.parse(fs.readFileSync("dist/latest.yml", "utf8"));
    const { verify } = require("../updates.cjs");
    assert(verify(info));
    assert(
      !verify({ ...info, files: [{ ...info.files[0], sha512: "changed" }] }),
    );
    let interrupt = true;
    const server = http.createServer((req, res) => {
      const file = req.url.split("?")[0].slice(1);
      if (!["latest.yml", info.files[0].url].includes(file)) {
        res.writeHead(404);
        return res.end();
      }
      if (interrupt && file.endsWith(".exe")) {
        res.writeHead(503);
        res.end();
        return;
      }
      res.setHeader("Content-Length", fs.statSync("dist/" + file).size);
      fs.createReadStream("dist/" + file).pipe(res);
    });
    await new Promise((r) => server.listen(0, "127.0.0.1", r));
    const { autoUpdater: u } = require("electron-updater");
    u.forceDevUpdateConfig = true;
    u.autoDownload = false;
    u.autoInstallOnAppQuit = false;
    u.disableDifferentialDownload = true;
    u.disableWebInstaller = true;
    Object.defineProperty(u.app, "baseCachePath", { value: temp });
    u.updateConfigPath = path.resolve("app-update.yml");
    u.setFeedURL({
      provider: "generic",
      url: "http://127.0.0.1:" + server.address().port + "/",
    });
    const r = await u.checkForUpdates();
    assert(r.isUpdateAvailable && verify(r.updateInfo));
    u.on("error", () => {});
    await assert.rejects(u.downloadUpdate());
    console.log("Unavailable installer rejected");
    interrupt = false;
    const [exe] = await u.downloadUpdate();
    assert(
      fs.readFileSync(exe).equals(fs.readFileSync("dist/" + info.files[0].url)),
    );
    console.log(
      "Signed feed, altered hash rejection and installer download passed",
    );
    server.close();
    app.exit(0);
  })
  .catch((e) => {
    console.error(e);
    app.exit(1);
  });
