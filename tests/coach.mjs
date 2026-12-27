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
try {
  const p = await launch("Analyst");
  await click(p, "My coach");
  await p.waitForSelector(".coachHome");
  const { Chess } = await import("../public/chess.js");
  const start = new Chess().fen();
  const now = new Date();
  const rows = Array.from({ length: 4 }, (_, i) => {
    const id = crypto.randomUUID(),
      d = new Date(now);
    d.setDate(d.getDate() - [0, 1, 8, 180][i]);
    d.setSeconds(0, 0);
    return [
      id,
      {
        id,
        owner: "Analyst",
        date: +d,
        start,
        moves: ["e4", "e5", "Bc4", "Nc6", "Qh5", "Nf6", "Qxf7#"],
        white: "White",
        black: "Analyst",
        me: "b",
        time: "rapid",
        result: "1-0",
      },
    ];
  });
  await p.evaluate((data) => desktop.write(data), rows);
  await p.reload();
  await click(p, "My coach");
  await p.waitForSelector(".coachHome");
  await click(p, "Review next 3");
  await click(p, "Pause queue");
  await p.reload();
  await click(p, "My coach");
  await click(p, "Resume queue");
  await p.waitForFunction(
    () => desktop.games().filter((x) => x.report?.length === 7).length === 3,
    null,
    { timeout: 70000 },
  );
  await p.waitForSelector(".coachPattern");
  await p
    .locator(".coachFilters select")
    .first()
    .selectOption({ label: "All time" });
  await p.waitForSelector('.coachTiles .card:first-child strong:text("4")');
  await click(p, "Review next 1");
  await p.waitForFunction(
    () => desktop.games().every((x) => x.report?.length === 7),
    null,
    { timeout: 30000 },
  );
  console.log("Queue restart, pause, selection and completion passed");
  await p.locator(".coachTimeline button").last().click();
  await p.waitForSelector("dialog[open]");
  await p.keyboard.press("Escape");
  await p.locator('[title="Earlier week"]').click();
  await click(p, "Current week");
  const overflow = await p.evaluate(
    () => document.documentElement.scrollWidth > window.innerWidth + 2,
  );
  if (overflow) throw Error("Dashboard overflows");
  console.log((await p.innerText(".weeklyCoach")).slice(0, 500));
  if (process.env.COACH_SHOT)
    await p.screenshot({ path: "build/coach-view.png", fullPage: true });
  if (process.env.COACH_MODEL) {
    await click(p, "AI commentary");
    await p.waitForSelector(".coachDraft p", { timeout: 75000 });
    if ((await p.innerText(".coachDraft p")).length < 15)
      throw Error("Missing commentary");
    console.log("Local model commentary passed");
  }
  const app = apps[0];
  const out = await app.evaluate(({ app, session }) => {
    const path = app.getPath("userData") + "/test-report.txt";
    session.defaultSession.once("will-download", (_event, item) =>
      item.setSavePath(path),
    );
    return path;
  });
  const fs = await import("node:fs/promises");
  await click(p, "Save report");
  let output = "";
  for (let n = 0; n < 50 && !output; n++) {
    await p.waitForTimeout(120);
    output = await fs.readFile(out, "utf8").catch(() => "");
  }
  if (
    !output.includes("Weekly improvement report") ||
    (!output.includes("Previous") && !output.includes("previous")) ||
    (process.env.COACH_MODEL && !output.includes("Local AI coach"))
  )
    throw Error("Missing report export");
  console.log("Weekly report export passed");
  await click(p, "Practice this pattern");
  await click(p, "Back to dashboard");
  await p.waitForSelector(".coachPattern");
  console.log("Weekly report, trend detail and targeted practice passed");
  if (process.env.COACH_MODEL) {
    await click(p, "Analyze my trends");
    await p
      .getByText("Local AI assessment", { exact: true })
      .waitFor({ timeout: 70000 });
    console.log("Local trend assessment passed");
  }
  const botGame = {
    id: crypto.randomUUID(),
    date: Date.now(),
    start: "7k/8/5KQ1/8/8/8/8/8 w - - 0 1",
    moves: [],
    me: "w",
    white: "Analyst",
    owner: "Analyst",
    black: "Milo",
    bot: 0,
    blackElo: 1200,
    time: "Unlimited",
    result: "*",
    clock: { w: 0, b: 0 },
  };
  await click(p, "Auto review off");
  await p.evaluate((x) => desktop.write([[x.id, x]]), botGame);
  await p.reload();
  await click(p, "Library");
  await click(p, "Resume");
  const rect = await p.locator("cg-board").boundingBox();
  for (const r of [2.5, 1.5])
    await p.mouse.click(
      rect.x + (rect.width * 6.5) / 8,
      rect.y + (rect.height * r) / 8,
    );
  await p.waitForFunction(
    (id) =>
      desktop
        .games()
        .some((x) => x.id === id && x.result === "1-0" && !x.report),
    botGame.id,
  );
  await click(p, "My coach");
  await p.waitForFunction(
    (id) => desktop.games().some((x) => x.id === id && x.report?.length === 1),
    botGame.id,
  );
  await p
    .locator(".coachFilters select")
    .last()
    .selectOption({ label: "Bots" });
  await p.waitForSelector('.coachTiles .card:first-child strong:text("1")');
  console.log("Automatic post-game review and source filtering passed");
  await click(p, "Training");
  await click(p, "Openings");
  await p.waitForSelector('#explorer small:text("10943 lines")');
  await click(p, "Next");
  await p.waitForSelector('#explorer small:text("2 / 438")');
  await p
    .locator("#panel select")
    .first()
    .selectOption({ label: "Transpositions" });
  await p.fill("#query", "Sicilian");
  await p.waitForSelector('#explorer b:text("Sicilian")');
  await p.locator("#panel select").first().selectOption({ label: "Stockfish" });
  await p.locator("#panel select").last().selectOption({ label: "Black" });
  await click(p, "Practice");
  await p.waitForSelector('#panel p:text("Black to move")');
  console.log("Opening search, pagination and Black practice passed");
} finally {
  for (const app of apps) await app.close();
}
