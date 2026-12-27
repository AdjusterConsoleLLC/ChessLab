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
  const p = await launch("Test");
  const { Chess } = await import("../public/chess.js");
  const c = new Chess();
  const start = c.fen();
  for (let i = 0; i < 28; i++) {
    const options = c.moves().filter((m) => !m.endsWith("#"));
    c.move(options[(37 * i + 7) % options.length]);
  }
  const game = {
    id: "sample",
    owner: "Test",
    date: Date.now(),
    me: "w",
    opponent: "sample",
    player: "Test",
    white: "Test",
    black: "sample",
    pool: "Rapid",
    time: "10 + 0",
    moves: c.history(),
    start,
    result: "1-0",
    elapsed: c.history().map((_, i) => 2 + i / 3),
  };
  await p.evaluate((game) => desktop.write([[game.id, game]]), game);
  await p.reload();
  await click(p, "Library");
  await click(p, "Analyze");
  await click(p, "Fair play");
  await click(p, "Run scan");
  await p.waitForSelector("#fairDetails:has-text('Rescan')", {
    timeout: 90000,
  });
  const rows = await p.evaluate(() => desktop.games()[0].fairScan.rows);
  if (rows.filter((r) => r?.best && r?.alt).length < 8)
    throw Error("Missing engine comparisons");
  console.log("Engine comparisons", rows.filter((r) => r?.best).length);
  await p.locator(".fairChart summary").click();
  if ((await p.locator(".fairChart button").count()) !== 14)
    throw Error("Timing bars missing");
  await p.locator(".fairChart button").first().click();
  await p.waitForSelector("#fairDetails", { state: "hidden" });
  console.log("Long game analysis, persistence and navigation passed");
  await click(p, "Review game");
  await p.waitForFunction(
    () => desktop.games().some((g) => g.report?.length),
    null,
    { timeout: 90000 },
  );
  await click(p, "Training");
  await click(p, "Start guided practice");
  const saved = await p.evaluate(
    () => JSON.parse(desktop.prefs()["prefs:Test"]).guided,
  );
  if (saved.gameId !== "g-sample") throw Error("Expected a due personal mistake");
  const board = await p.locator("cg-board").boundingBox();
  const m = new Chess(saved.fen).move(saved.moves[0]);
  for (const square of [m.from, m.to]) {
    const f = "abcdefgh".indexOf(square[0]),
      r = Number(square[1]) - 1;
    await p.mouse.click(
      board.x + (board.width * (f + 0.5)) / 8,
      board.y + (board.height * (7.5 - r)) / 8,
    );
  }
  await p.waitForFunction(
    (i) =>
      desktop.games()[0].report[i].streak === 1 &&
      desktop.games()[0].report[i].due > Date.now(),
    saved.i,
  );
  console.log("Reviewed game guided retry and spacing passed");
} finally {
  for (const app of apps) await app.close();
}
