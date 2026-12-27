const {
  app,
  BrowserWindow,
  session,
  ipcMain,
  dialog,
  Menu,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path"),
  os = require("node:os");
const { randomUUID } = require("node:crypto");
const sandboxId = process.env.CHESSLAB_QA_PROFILE;
const test = app.commandLine.hasSwitch("chesslab-test")
  ? /^[a-f0-9-]{36}$/.test(sandboxId)
    ? sandboxId
    : randomUUID()
  : null;
const root = test
  ? path.join(os.tmpdir(), "ChessLab-QA-" + test)
  : path.join(app.getPath("appData"), "ChessLab Release");
fs.mkdirSync(root, { recursive: true });
app.setPath("userData", root);
app.setAppUserModelId("org.chesslab.release");
let windowRef, server, db, components, snapshots;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (windowRef) {
      windowRef.restore();
      windowRef.focus();
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("before-quit", () => {
    components?.stop();
    server?.close();
    snapshots?.close();
    snapshots = null;
    db?.close();
    db = null;
  });
  app
    .whenReady()
    .then(async () => {
      Menu.setApplicationMenu(null);
      const win = (windowRef = new BrowserWindow({
        title: "ChessLab Release",
        width: 1370,
        height: 900,
        minWidth: 780,
        minHeight: 550,
        backgroundColor: "#1b1c1e",
        icon: path.join(__dirname, "build", "icon.ico"),
        webPreferences: {
          preload: path.join(__dirname, "preload.cjs"),
          contextIsolation: true,
          sandbox: true,
          nodeIntegration: false,
        },
      }));
      win.loadURL(
        "data:text/html," +
          encodeURIComponent(
            '<body style="background:#1b1c1e;color:#fff;font:700 36px Segoe UI;display:grid;place-items:center"><div>♞ Chess<span style="color:#9dd46b">Lab</span></div></body>',
          ),
      );
      const file = path.join(root, "library.sqlite");
      const { DatabaseSync } = require("node:sqlite");
      db = new DatabaseSync(file);
      const version = app.getVersion();
      db.exec(
        "CREATE TABLE IF NOT EXISTS kv(k TEXT PRIMARY KEY,v TEXT); CREATE TABLE IF NOT EXISTS games(id TEXT PRIMARY KEY,data TEXT);",
      );
      const get = (k) => db.prepare("SELECT v FROM kv WHERE k=?").get(k)?.v;
      const set = (k, v) =>
        db.prepare("INSERT OR REPLACE INTO kv VALUES(?,?)").run(k, v);
      snapshots = require("./snapshots.cjs")(root, db, version);
      if (get("version") && get("version") !== version) {
        snapshots.upgrade();
      }
      set("version", version);
      const secret = randomUUID();
      components = require("./components.cjs")(
        path.join(root, "components"),
        app.isPackaged ? process.resourcesPath : __dirname,
      );
      server = require("./server.cjs")(components, secret, (url) =>
        require("electron").shell.openExternal(url),
      );
      await new Promise((resolve, reject) => {
        server.once("listening", resolve);
        server.once("error", reject);
      });
      const origin = "http://127.0.0.1:" + server.address().port;
      const authorized = (e) =>
        e.sender === win.webContents &&
        e.senderFrame?.url.startsWith(origin + "/");
      const sync = (tag, fn) =>
        ipcMain.on(tag, (e, ...args) => {
          e.returnValue = authorized(e) ? fn(...args) : null;
        });
      sync("emulator", () =>
        Boolean(test && process.env.CHESSLAB_EMULATORS === "1"),
      );
      sync("vault", (key, value) => {
        const store = require("electron").safeStorage;
        const k = "auth:" + JSON.stringify([get("profile") || "Player", key]);
        if (typeof value === "string")
          set(k, value ? store.encryptString(value).toString("base64") : "");
        try {
          return get(k)
            ? store.decryptString(Buffer.from(get(k), "base64"))
            : null;
        } catch {
          return null;
        }
      });
      sync("prefs", () =>
        Object.fromEntries(
          db
            .prepare(
              "SELECT k,v FROM kv WHERE k LIKE 'prefs:%' OR k IN ('profile','setup','updates')",
            )
            .all()
            .map((r) => [r.k, r.v]),
        ),
      );
      sync("savePref", (k, v) => {
        if (
          typeof k === "string" &&
          typeof v === "string" &&
          /^(prefs:|profile$|setup$|updates$)/.test(k)
        )
          set(k, v);
        return true;
      });
      sync("snapshots", (action, id) =>
        snapshots.run(get("profile") || "Player", action, id),
      );
      sync("games", () =>
        db
          .prepare("SELECT data FROM games")
          .all()
          .map((x) => JSON.parse(x.data)),
      );
      sync("writeGames", (rows) => {
        db.exec("BEGIN");
        try {
          const put = db.prepare("INSERT OR REPLACE INTO games VALUES(?,?)");
          for (const [id, x] of rows) put.run(id, JSON.stringify(x));
          db.exec("COMMIT");
          return true;
        } catch {
          db.exec("ROLLBACK");
          return false;
        }
      });
      sync("hardware", () => ({
        cpu: os.cpus()[0].model,
        cores: os.availableParallelism(),
        ram: Math.round(os.totalmem() / 2 ** 30),
        free: Math.floor(
          (fs.statfsSync(root).bavail * fs.statfsSync(root).bsize) / 2 ** 30,
        ),
        gpu: app.getGPUFeatureStatus().gpu_compositing,
        version,
        updates: false,
      }));
      const updates = require("./updates.cjs").start(
        get,
        set,
        app.isPackaged && !test,
      );
      sync("updateInfo", () => updates.info());
      sync("configureUpdates", (repo, auto) => updates.configure(repo, auto));
      sync("checkUpdates", () => {
        updates.check(true);
        return updates.info();
      });
      setTimeout(() => updates.check(), 12000);
      setInterval(() => updates.check(), 6 * 3600000);
      session.defaultSession.webRequest.onBeforeSendHeaders(
        { urls: [origin + "/*"] },
        (details, callback) => {
          callback({
            requestHeaders: {
              ...details.requestHeaders,
              "X-ChessLab-Session": secret,
            },
          });
        },
      );
      session.defaultSession.setPermissionRequestHandler(
        (wc, permission, cb, details) => {
          if (wc !== win.webContents || !wc.getURL().startsWith(origin + "/"))
            return cb(false);
          if (permission !== "media" || details.mediaTypes?.includes("video"))
            return cb(false);
          dialog
            .showMessageBox(win, {
              message: "Allow ChessLab to use your microphone?",
              detail:
                "In voice chat, your opponent can hear you after both players join. Coach commands are processed locally.",
              buttons: ["Allow", "Cancel"],
              cancelId: 1,
            })
            .then((r) => cb(r.response === 0));
        },
      );
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e, url) => {
        if (!url.startsWith(origin + "/")) e.preventDefault();
      });
      await win.loadURL(origin + "/");
    })
    .catch((e) => {
      console.error(e);
      if (!test) dialog.showErrorBox("ChessLab failed to start", e.message);
      app.quit();
    });
}
