// A revision per independent field allows offline changes on different devices
// to merge without replacing a whole game or a whole practice history.
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const stamp = () => Date.now() + "-" + crypto.randomUUID();
export function merge(a, b) {
  const out = Object.create(null);
  for (const src of [a, b])
    for (const [k, v] of Object.entries(src || {})) {
      if (
        !Array.isArray(v) ||
        v.length !== 2 ||
        typeof v[0] !== "string" ||
        !/^[0-9]{13}-[a-f0-9-]{36}$/.test(v[0])
      )
        throw Error("Invalid sync revision");
      if (!out[k] || out[k][0] < v[0]) out[k] = v;
    }
  return out;
}
function update(fields, k, value, empty = false) {
  if (value === undefined) value = null;
  if (!fields[k] && empty) return;
  if (!fields[k] || !same(fields[k][1], value)) {
    const next = stamp(),
      previous = Number(fields[k]?.[0].slice(0, 13) || 0);
    fields[k] = [
      previous >= Date.now() ? previous + 1 + next.slice(13) : next,
      clone(value),
    ];
  }
}
function collection(fields, name, items, key) {
  const keep = new Set();
  for (const item of items) {
    const k = name + key(item);
    keep.add(k);
    update(fields, k, item);
  }
  for (const k of Object.keys(fields))
    if (k.startsWith(name) && !keep.has(k)) update(fields, k, null);
}
function values(fields, prefix) {
  return Object.keys(fields)
    .filter((k) => k.startsWith(prefix) && fields[k][1] != null)
    .map((k) => fields[k][1]);
}
function trim(fields, prefix, limit, compare) {
  const keys = Object.keys(fields)
    .filter((k) => k.startsWith(prefix))
    .sort(compare || ((a, b) => fields[b][0].localeCompare(fields[a][0])));
  for (const k of keys.slice(limit)) delete fields[k];
}
function training(cfg) {
  const f = (cfg.libraryState ??= {});
  collection(f, "pgn:", cfg.customPGN || [], (x) => x.id);
  if (cfg.academySince) update(f, "academySince", cfg.academySince);
  collection(f, "rep:", cfg.rep || [], (v) => v);
  collection(f, "card:", cfg.reviewDrills || [], (v) => v.fen);
  for (const s of cfg.sessions || [])
    update(f, "session:" + s.date + ":" + (s.topic || ""), s);
  for (const [key, v] of Object.entries(cfg.openingScores || {}))
    update(f, "practice:" + key, v);
  update(f, "goal", cfg.dailyGoal, !cfg.dailyGoal);
  update(f, "guided", cfg.guided, !cfg.guided);
  trim(f, "session:", 365, (a, b) => b.localeCompare(a));
  trim(f, "card:", 350);
  return f;
}
function applyTraining(cfg, f) {
  trim(f, "session:", 365, (a, b) => b.localeCompare(a));
  trim(f, "card:", 350);
  cfg.libraryState = f;
  cfg.customPGN = values(f, "pgn:").filter(
    (x) =>
      typeof x?.source === "string" &&
      Array.isArray(x.moves) &&
      Array.isArray(x.branches),
  );
  if (Number.isFinite(f.academySince?.[1]))
    cfg.academySince = f.academySince[1];
  cfg.rep = values(f, "rep:").filter((v) => typeof v === "string");
  cfg.sessions = values(f, "session:")
    .filter((s) => Number.isFinite(s.date))
    .sort((a, b) => a.date - b.date);
  cfg.reviewDrills = values(f, "card:")
    .filter((d) => typeof d.fen === "string" && typeof d.san === "string")
    .slice(0, 100);
  cfg.openingScores = Object.fromEntries(
    Object.entries(f)
      .filter(([k]) => k.startsWith("practice:"))
      .map(([k, v]) => [k.slice(9), v[1]]),
  );
  if ([3, 5, 10].includes(f.goal?.[1])) cfg.dailyGoal = f.goal[1];
  if (f.guided) cfg.guided = clone(f.guided[1]);
}
const keys =
  "start moves date time white black me whiteElo blackElo bot base result reason opponent player pool confirmed url elapsed interrupted".split(
    " ",
  );
function pick(x) {
  return Object.fromEntries(
    keys.filter((k) => x[k] != null).map((k) => [k, x[k]]),
  );
}
export function gameKey(x) {
  const url = x.url?.match(/chess\.com\/game\/(live|daily)\/(\d+)/i);
  return x.libraryId || (url ? "g-" + url[1] + "-" + url[2] : "g-" + x.id);
}
function eligible(x) {
  return (
    x.id &&
    x.start &&
    Array.isArray(x.moves) &&
    !(x.result === "*" && (x.bot != null || x.session || x.opponent))
  );
}
export function gameFields(x) {
  const f = (x.libraryFields ??= {});
  update(f, "game", pick(x));
  update(f, "star", !!x.star, !x.star);
  for (const [ply, marks] of Object.entries(x.markings || {}))
    update(f, "marks:" + ply, marks);
  if (x.report) {
    const report = x.report.map(({ streak, due, ...r }, i) => {
      if (due) update(f, "due:" + i, { streak, due, best: r.best });
      return r;
    });
    update(f, "report", report);
  }
  const notes = noteVersions(x);
  if ((notes.length || x.notes) && notes[0] !== String(x.notes || "")) {
    const now = stamp();
    const latest = Math.max(
      0,
      ...Object.keys(f)
        .filter((k) => k.startsWith("note:"))
        .map((k) => +f[k][0].slice(0, 13)),
    );
    const rev = latest >= Date.now() ? latest + 1 + now.slice(13) : now;
    f["note:" + rev] = [rev, String(x.notes || "")];
    trim(f, "note:", 12);
  }
  return f;
}
export function noteVersions(x) {
  return Object.entries(x.libraryFields || {})
    .filter(([k, v]) => k.startsWith("note:") && typeof v[1] === "string")
    .sort((a, b) => b[1][0].localeCompare(a[1][0]))
    .map(([, v]) => v[1]);
}
function applyGame(x, f) {
  trim(f, "note:", 12);
  x.libraryFields = f;
  x.notes = noteVersions(x)[0] || "";
  x.star = !!f.star?.[1];
  x.markings = Object.fromEntries(
    Object.entries(f)
      .filter(([k, v]) => /^marks:[0-9]+$/.test(k) && Array.isArray(v[1]))
      .map(([k, v]) => [k.slice(6), v[1]]),
  );
  if (Array.isArray(f.report?.[1]))
    x.report = f.report[1].map((r, i) => {
      const retry = f["due:" + i]?.[1];
      return retry?.best === r.best ? { ...r, ...retry } : { ...r };
    });
}
function equivalent(a, b) {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((k) => a[k][0] === b[k]?.[0])
  );
}
export function syncLibrary({
  cfg,
  profile,
  games,
  cloud,
  uid,
  savePrefs,
  checkpoint,
  write,
  render,
  status,
  validate,
  canApply,
}) {
  const records = new Map(),
    remote = new Map(),
    pending = new Set(),
    oversize = new Set();
  let connection,
    closed = false,
    ready = false,
    writing = false,
    timer,
    retry,
    attempt = 0;
  const active = () =>
    !closed && cfg.libraryAccount === uid && cfg.libraryEnabled;
  const queue = (id) => {
    pending.add(id);
    clearTimeout(timer);
    timer = setTimeout(flush, 400);
  };
  function localGame(x) {
    if (!active() || !eligible(x)) return;
    const id = gameKey(x);
    x.libraryId = id;
    gameFields(x);
    records.set(id, x);
    queue(id);
  }
  function localPrefs() {
    if (!active()) return;
    training(cfg);
    queue("training");
  }
  function failed(err) {
    if (!active()) return;
    status(
      "Sync paused · " +
        (err.code || err.message || "Check connection") +
        ". Retrying…",
    );
    clearTimeout(retry);
    retry = setTimeout(
      connect,
      Math.min(60000, 1500 * 2 ** Math.min(attempt++, 5)),
    );
  }
  async function flush() {
    if (!active() || !ready || writing) return;
    if (!canApply()) {
      status("Waiting for the current game, drill or note edit");
      timer = setTimeout(flush, 1200);
      return;
    }
    writing = true;
    const changed = [],
      batch = [];
    let bytes = 0,
      prefs = false;
    try {
      if (pending.size >= 10 && [...pending].some((id) => remote.has(id)))
        checkpoint?.();
      for (const id of pending) {
        const old = remote.get(id),
          x = records.get(id);
        const data = old ? JSON.parse(old.payload) : {};
        const local = id === "training" ? cfg.libraryState : x?.libraryFields;
        const merged = merge(local, data);
        if (!local || !equivalent(local, merged)) {
          if (id === "training") {
            applyTraining(cfg, merged);
            prefs = true;
          } else {
            let target = x;
            if (!target) {
              const base = pick(merged.game[1]);
              validate(base);
              target = {
                ...base,
                id: crypto.randomUUID(),
                owner: profile,
                libraryId: id,
              };
              games.push(target);
              records.set(id, target);
            }
            applyGame(target, merged);
            changed.push(target);
          }
        }
        if (!equivalent(data, merged) && Object.keys(merged).length) {
          const payload = JSON.stringify(merged);
          const size = new TextEncoder().encode(payload).length;
          if (size > 810000) {
            oversize.add(id);
            pending.delete(id);
            continue;
          }
          oversize.delete(id);
          batch.push([id, payload, (old?.version || 0) + 1]);
          bytes += size;
        }
        pending.delete(id);
        if (batch.length >= 150 || bytes > 5000000 || changed.length >= 150)
          break;
      }
      if (changed.length) {
        games.sort((a, b) => b.date - a.date);
        await write(changed);
      }
      if (prefs) savePrefs();
      if (changed.length || prefs) render();
      if (batch.length) {
        status("Syncing · " + batch.length + " records");
        await connection.push(batch);
        for (const [id, payload, version] of batch)
          if ((remote.get(id)?.version || 0) < version)
            remote.set(id, { version, payload });
      }
      if (!active()) return;
      attempt = 0;
      if (pending.size) timer = setTimeout(flush, 60);
      else
        status(
          oversize.size
            ? "Too large to sync · " + oversize.size + " local records"
            : "Synced · " +
                records.size +
                " games · " +
                new Date().toLocaleTimeString(),
        );
    } catch (err) {
      for (const [id] of batch) pending.add(id);
      ready = false;
      failed(err);
    } finally {
      writing = false;
    }
  }
  function connect() {
    if (!active()) return;
    ready = false;
    clearTimeout(retry);
    connection?.stop();
    status(
      navigator.onLine ? "Connecting…" : "Offline · changes saved locally",
    );
    try {
      connection = cloud.library(
        uid,
        (rows, initial) => {
          if (!active()) return;
          if (initial) {
            remote.clear();
            pending.add("training");
            for (const id of records.keys()) pending.add(id);
          }
          for (const [id, r] of rows)
            if (r.version !== (remote.get(id)?.version || 0)) {
              remote.set(id, r);
              pending.add(id);
            }
          ready = true;
          clearTimeout(timer);
          timer = setTimeout(flush, 100);
        },
        failed,
      );
    } catch (e) {
      failed(e);
    }
  }
  const initial = [];
  for (const x of games)
    if (eligible(x)) {
      const before = JSON.stringify(x.libraryFields);
      x.libraryId = gameKey(x);
      records.set(x.libraryId, x);
      gameFields(x);
      if (before !== JSON.stringify(x.libraryFields)) initial.push(x);
    }
  for (let i = 0; i < initial.length; i += 100)
    write(initial.slice(i, i + 100)).catch(failed);
  training(cfg);
  savePrefs();
  connect();
  const offline = () => status("Offline · changes saved locally");
  window.addEventListener("online", connect);
  window.addEventListener("offline", offline);
  return {
    details() {
      const names = new Map(
        [...records].map(([id, x]) => [
          id,
          x.white +
            " vs " +
            x.black +
            " · " +
            new Date(x.date).toLocaleDateString(),
        ]),
      );
      const conflicts = [...records].filter(
        ([, x]) => noteVersions(x).length > 1,
      );
      return [
        "Pending · " + pending.size + " · Oversized · " + oversize.size,
        ...[...new Set([...pending, ...oversize])].map(
          (id) =>
            (oversize.has(id) ? "Too large · " : "Waiting · ") +
            (names.get(id) || "Training"),
        ),
        "Multiple saved notes · " +
          conflicts.length +
          ". Open Notes in review to compare and restore.",
        ...conflicts.map(([id]) => names.get(id)),
      ];
    },
    localGame,
    localPrefs,
    connect,
    close() {
      closed = true;
      clearTimeout(timer);
      clearTimeout(retry);
      connection?.stop();
      window.removeEventListener("online", connect);
      window.removeEventListener("offline", offline);
    },
  };
}
