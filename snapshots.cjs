const { DatabaseSync } = require("node:sqlite");
const { randomUUID, createHash } = require("node:crypto");
const path = require("node:path");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const fields = [
  "customPGN",
  "academySince",
  "rep",
  "reviewDrills",
  "sessions",
  "openingScores",
  "dailyGoal",
  "guided",
  "libraryState",
];
module.exports = function (root, db, version) {
  const archive = new DatabaseSync(path.join(root, "recovery.sqlite"));
  archive.exec(
    "CREATE TABLE IF NOT EXISTS copies(id INTEGER PRIMARY KEY,owner TEXT,created INTEGER,reason TEXT,version TEXT,content TEXT,digest TEXT)",
  );
  const prefs = (p) =>
    JSON.parse(
      db.prepare("SELECT v FROM kv WHERE k=?").get("prefs:" + p)?.v || "{}",
    );
  const games = () =>
    db
      .prepare("SELECT data FROM games")
      .all()
      .map((r) => JSON.parse(r.data));
  function snapshot(p, reason) {
    const cfg = prefs(p),
      training = Object.fromEntries(fields.map((k) => [k, cfg[k]]));
    const records = games()
      .filter((x) => x.owner === p)
      .map((x) => {
        for (const k of [
          "peer",
          "session",
          "connection",
          "chat",
          "token",
          "auth",
          "password",
        ])
          delete x[k];
        return x;
      });
    const s = JSON.stringify({ records, training });
    const last = archive
      .prepare(
        "SELECT created,digest FROM copies WHERE owner=? ORDER BY id DESC LIMIT 1",
      )
      .get(p);
    if (last?.digest === digest(s) && reason !== "Manual") return;
    if (reason === "Daily" && last?.created > Date.now() - 86400000) return;
    archive
      .prepare("INSERT INTO copies VALUES(NULL,?,?,?,?,?,?)")
      .run(p, Date.now(), reason, version, s, digest(s));
    archive
      .prepare(
        "DELETE FROM copies WHERE owner=? AND id NOT IN (SELECT id FROM copies WHERE owner=? ORDER BY id DESC LIMIT 20)",
      )
      .run(p, p);
  }
  function run(p, action, id) {
    try {
      if (
        [
          "Manual",
          "Daily",
          "Before merge",
          "Before import",
          "Before update",
          "Before restore",
        ].includes(action)
      )
        snapshot(p, action);
      if (action === "list")
        return archive
          .prepare(
            "SELECT id,created,reason,version FROM copies WHERE owner=? ORDER BY id DESC",
          )
          .all(p);
      if (["preview", "restore", "clone"].includes(action)) {
        const row = archive
          .prepare("SELECT * FROM copies WHERE id=? AND owner=?")
          .get(id, p);
        if (!row || digest(row.content) !== row.digest)
          throw Error("Recovery point missing or damaged");
        const { records, training } = JSON.parse(row.content);
        if (action === "preview")
          return {
            games: records.length,
            notes: records.filter((x) => x.notes).length,
            marked: records.filter((x) => Object.keys(x.markings || {}).length)
              .length,
            openings:
              (training.rep?.length || 0) + (training.customPGN?.length || 0),
            sessions: training.sessions?.length || 0,
            current: games().filter((x) => x.owner === p).length,
          };
        const clone = action === "clone",
          target = clone ? "Recovered " + randomUUID().slice(0, 8) : p;
        if (!clone) snapshot(p, "Before restore");
        const cfg = prefs(target);
        for (const k of fields) delete cfg[k];
        Object.assign(cfg, training, {
          libraryEnabled: false,
          timed: null,
          pendingReviews: [],
          failedReviews: [],
          queuePaused: true,
          autoReview: false,
          synced: {},
        });
        db.exec("BEGIN IMMEDIATE");
        try {
          if (!clone)
            db.prepare(
              "DELETE FROM games WHERE json_extract(data,'$.owner')=?",
            ).run(p);
          const put = db.prepare("INSERT INTO games VALUES(?,?)");
          for (const x of records) {
            if (clone) {
              x.id = randomUUID();
              x.owner = target;
            }
            put.run(x.id, JSON.stringify(x));
          }
          const save = db.prepare("INSERT OR REPLACE INTO kv VALUES(?,?)");
          save.run("prefs:" + target, JSON.stringify(cfg));
          save.run("profile", target);
          db.exec("COMMIT");
          return { target };
        } catch (err) {
          db.exec("ROLLBACK");
          throw err;
        }
      }
      return true;
    } catch (e) {
      return { error: e.message };
    }
  }
  return {
    run,
    close: () => archive.close(),
    upgrade: () => {
      const owners = new Set([
        ...games().map((x) => x.owner),
        ...db
          .prepare("SELECT k FROM kv WHERE k LIKE 'prefs:%'")
          .all()
          .map((x) => x.k.slice(6)),
      ]);
      for (const p of owners) if (p) snapshot(p, "Before update");
    },
  };
};
