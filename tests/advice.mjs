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
  await click(p, "Local AI");
  await p.waitForSelector('button:text("Show me")');
  await p.route("**/api/coach", (r) =>
    r.fulfill({ json: "Qh9 wins by checkmate" }),
  );
  await p.fill("#ask", "Which move looks best?");
  await click(p, "Ask coach");
  await p.waitForSelector('#panel p:text("Compare the squares")');
  if ((await p.innerText("#panel")).includes("Qh9"))
    throw Error("Unsupported response");
  console.log("Invalid model advice blocked, engine facts preserved");
  await p.unroute("**/api/coach");
  await p.route("**/api/coach", (r) => r.fulfill({ json: "CALCULATE" }));
  await p.fill("#ask", "Can I calculate the moves?");
  await click(p, "Ask coach");
  await p.waitForSelector('#panel p:text("Calculate")');
  console.log("Position-grounded teaching passed");
} finally {
  for (const app of apps) await app.close();
}
