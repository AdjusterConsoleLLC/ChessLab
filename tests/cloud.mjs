import { _electron } from "playwright";
import binary from "electron";
const apps = [];
const click = (p, name) =>
  p.getByRole("button", { name, exact: true }).first().click();
async function launch(n) {
  const app = await _electron.launch({
    executablePath: process.env.PACKAGED
      ? process.cwd() + "/dist/win-unpacked/ChessLab Release.exe"
      : binary,
    args: [
      ...(process.env.PACKAGED ? [] : ["."]),
      "--chesslab-test",
      "--use-fake-device-for-media-stream",
      "--use-fake-ui-for-media-stream",
      "--mute-audio",
    ],
    env: {
      ...process.env,
      CHESSLAB_EMULATORS: "1",
      CHESSLAB_TEST_ID: Date.now() + n,
    },
  });
  apps.push(app);
  await app.evaluate(({ session }) =>
    session.defaultSession.setPermissionRequestHandler((_wc, type, cb) =>
      cb(type === "media"),
    ),
  );
  const p = await app.firstWindow();
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.log(e.message));
  p.on("console", (m) => {
    if (m.type() === "error") console.log(m.text().slice(0, 130));
  });
  p.on("dialog", (d) => d.accept());
  await p.fill("#playerName", n);
  await click(p, "Start ChessLab");
  await p.waitForFunction(
    (n) =>
      window.desktop?.prefs()?.profile === n &&
      !document.querySelector("#playerName"),
    n,
  );
  return p;
}
const stamp = Date.now(),
  user = "team" + stamp;
async function login(p, create) {
  await click(p, "Friends");
  await p.fill("#email", user + "@example.com");
  await p.fill("#password", "TestPass" + stamp);
  await click(p, create ? "Create account" : "Sign in");
  if (create) {
    await p.fill("#handle", user);
    await click(p, "Claim username");
  }
  await p.waitForSelector('#presence:text("Online")');
  await click(p, "Cloud sync");
  await click(p, "Enable cloud sync");
  await p.waitForSelector('#syncStatus:text("Synced")');
  await p.keyboard.press("Escape");
}
async function play(p, side) {
  const box = await p.locator("cg-board").boundingBox();
  for (const y of [6.5, 4.5])
    await p.mouse.click(
      box.x + (box.width * (side === "w" ? 4.5 : 5.5)) / 8,
      box.y + (box.height * y) / 8,
    );
  await p.getByText("Repeat line", { exact: true }).first().waitFor();
}
try {
  const p = await launch("Primary"),
    q = await launch("Travel");
  const game = {
    id: crypto.randomUUID(),
    owner: "Primary",
    date: Date.now(),
    start: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
    moves: ["e4", "c5"],
    white: "Primary",
    black: "Milo",
    me: "w",
    time: "10 + 0",
    result: "1-0",
    notes: "first note",
    report: [
      {
        side: "w",
        best: "e4",
        tag: "★ Best",
        loss: 0,
        line: ["e4"],
        phase: "Opening",
        acc: 100,
        score: 25,
        streak: 2,
        due: Date.now() + 100000,
      },
      {
        side: "b",
        best: "c5",
        tag: "★ Best",
        loss: 0,
        line: ["c5"],
        phase: "Opening",
        acc: 100,
        score: 30,
      },
    ],
    fairScan: { rows: [] },
    session: "private",
    pendingRating: false,
  };
  await p.evaluate((g) => desktop.write([[g.id, g]]), game);
  await p.reload();
  await login(p, true);
  await click(p, "Training");
  await click(p, "Repertoire tree");
  await click(p, "PGN");
  await p.fill("#bookPGN", "1. d4 d5 (1... Nf6 {Indian defence}) 2. c4 *");
  await click(p, "Import PGN");
  await click(p, "Training menu");
  await click(p, "Openings");
  await p.fill("#query", "Sicilian Defense");
  await p.locator('#explorer [title="Toggle repertoire"]').first().click();
  await p
    .locator("#panel select")
    .filter({ hasText: "Black" })
    .selectOption({ label: "Black" });
  await click(p, "Practice");
  await play(p, "b");
  await click(p, "Back to openings");
  console.log("Black line with automatic White reply passed");
  await login(q, false);
  await q.waitForFunction(() => {
    const c = JSON.parse(desktop.prefs()["prefs:Travel"]);
    return (
      c.sessions?.length === 1 &&
      c.customPGN?.[0]?.branches?.[0]?.[1] === "Nf6" &&
      c.rep?.includes("Sicilian Defense") &&
      Object.keys(c.openingScores || {}).length === 1 &&
      desktop.games().length === 1
    );
  });
  const copy = await q.evaluate(() => desktop.games()[0]);
  if (
    copy.owner !== "Travel" ||
    copy.report?.[0].streak !== 2 ||
    !copy.report?.[0].due ||
    copy.session ||
    copy.fairScan ||
    copy.notes !== "first note"
  )
    throw Error("Bad library mapping");
  console.log("Private library and progress restored to fresh profile");
  await click(q, "Library");
  await click(q, "Analyze");
  const rect = await q.locator("cg-board").boundingBox();
  await q.mouse.click(rect.x + rect.width * 0.56, rect.y + rect.height * 0.56, {
    button: "right",
  });
  await click(q, "Save markings");
  await p.waitForFunction(() => desktop.games()[0].markings?.[2]?.length === 1);
  await q.fill("#notes", "second note");
  await click(q, "Save notes");
  await p.waitForFunction(() => desktop.games()[0].notes === "second note");
  await click(p, "Library");
  await p.locator("#list .favorite").first().click();
  await q.waitForFunction(() => desktop.games()[0].star);
  await click(q, "Training");
  await click(q, "Openings");
  await click(q, "My repertoire");
  await click(q, "Practice");
  await play(q, "w");
  await p.waitForFunction(
    () => JSON.parse(desktop.prefs()["prefs:Primary"]).sessions?.length === 2,
  );
  console.log(
    "Bidirectional notes, favorites, White repertoire practice passed",
  );
  await q.reload();
  await q.waitForSelector("body");
  await click(q, "Library");
  await click(q, "Analyze");
  await q.waitForSelector("#board svg.cg-shapes rect[fill='#f12e32']");
  await click(q, "Note history");
  await click(q, "Restore this note");
  await p.waitForFunction(
    () =>
      desktop.games()[0].notes === "first note" && desktop.games().length === 1,
  );
  console.log("Restart, no duplicates and note recovery passed");
  await click(q, "Friends");
  await click(q, "Cloud sync");
  await click(q, "Pause sync");
  await q.keyboard.press("Escape");
  await q.fill("#notes", "paused edit");
  await click(q, "Save notes");
  await p.locator("#list .favorite").first().click();
  await p.waitForTimeout(1000);
  if ((await p.evaluate(() => desktop.games()[0].notes)) !== "first note")
    throw Error("Pause leaked updates");
  await click(q, "Friends");
  await click(q, "Cloud sync");
  await click(q, "Enable cloud sync");
  await p.waitForFunction(
    () =>
      desktop.games()[0].notes === "paused edit" && !desktop.games()[0].star,
  );
  await q.waitForFunction(() => !desktop.games()[0].star);
  console.log("Markings, pause and divergent device merge passed");
} finally {
  for (const app of apps) await app.close();
}
