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
  const p = await launch("Academy");
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await click(p, "Training");
  await click(p, "Weekly academy");
  await p.locator("dialog select").selectOption({ label: "20 min" });
  await click(p, "Start session");
  await p.waitForSelector("#academyTime", { timeout: 60000 });
  await click(p, "Pause session");
  await click(p, "Weekly academy");
  await click(p, "Resume session");
  await p.waitForSelector("#academyTime", { timeout: 60000 });
  await click(p, "End session");
  await click(p, "View progress");
  await p.waitForSelector('dialog:has-text("Insufficient game data")');
  await p.keyboard.press("Escape");
  console.log("Weekly plan, pause and progress passed");
  await click(p, "Endgame school");
  await p.locator("dialog select").selectOption({ label: "Black" });
  await click(p, "Practice Key squares");
  await p.waitForSelector('#panel:has-text("black to move")');
  await click(p, "Hint");
  const shape = await p.locator("#board svg.cg-shapes line").first();
  await shape.waitFor({ state: "attached" });
  const coords = await shape.evaluate((el) => {
    const r = el.closest("svg").getBoundingClientRect();
    const pos = (i) => {
      let pt = el.ownerSVGElement.createSVGPoint();
      pt.x = +el.getAttribute("x" + i);
      pt.y = +el.getAttribute("y" + i);
      return pt.matrixTransform(el.getScreenCTM());
    };
    return [1, 2].map((i) => [pos(i).x, pos(i).y]);
  });
  for (const [x, y] of coords) await p.mouse.click(x, y);
  await p.waitForSelector('#panel:has-text("Solved!")');
  await click(p, "Next ending");
  await click(p, "Training menu");
  await click(p, "Endgame school");
  await click(p, "Practice Lucena");
  await p.waitForSelector('#panel:has-text("offline tablebase")');
  await click(p, "Training menu");
  console.log(
    "Endgame drill, Black orientation, validated solution and next ending passed",
  );
  await click(p, "Repertoire tree");
  await p.waitForSelector('#panel:has-text("games indexed")');
  await click(p, "PGN");
  await p.fill("#bookPGN", "1. e4 e5 (1... c5 {Sicilian}) 2. Nf3 *");
  await click(p, "Import PGN");
  await click(p, "★ e4");
  await click(p, "★ c5");
  await click(p, "Back");
  await click(p, "Train Black");
  await p.waitForSelector('#panel:has-text("black to move")');
  await click(p, "Return to tree");
  await click(p, "PGN");
  await click(p, "View PGN");
  if (!(await p.inputValue("#bookPGN")).includes("Sicilian"))
    throw Error("comment lost");
  await p.keyboard.press("Escape");
  console.log("Opening tree, annotations and side practice passed");
  await click(p, "Training menu");
  await click(p, "Endgame school");
  await click(p, "Practice Philidor");
  await click(p, "Hint");
  const arrow = await p.locator("#board svg.cg-shapes line").first();
  await arrow.waitFor({ state: "attached" });
  const pts = await arrow.evaluate((el) =>
    [1, 2].map((i) => {
      let pt = el.ownerSVGElement.createSVGPoint();
      pt.x = +el.getAttribute("x" + i);
      pt.y = +el.getAttribute("y" + i);
      const at = pt.matrixTransform(el.getScreenCTM());
      return [at.x, at.y];
    }),
  );
  for (const pt of pts) await p.mouse.click(...pt);
  await click(p, "Analyze position");
  await click(p, "Check tablebase");
  await click(p, "Check this position");
  await p.waitForSelector("dialog:has-text('Endgame result')");
  console.log(await p.innerText("dialog"));
  await p.keyboard.press("Escape");
  await click(p, "My coach");
  await click(p, "Tactical diagnosis");
  await p.waitForSelector('dialog:has-text("No costly moves")');
  await p.keyboard.press("Escape");
  await click(p, "Training impact");
  await p.locator("dialog select").first().selectOption({ label: "Bots" });
  await p.locator("dialog select").last().selectOption({ label: "Rapid" });
  await p.keyboard.press("Escape");
  await p.evaluate(() => {
    const x = {
      id: "old",
      owner: "Academy",
      moves: ["Na3"],
      start: "4k3/1r6/8/1N6/8/8/8/7K w - - 0 1",
      white: "Academy",
      black: "Test",
      result: "0-1",
      me: "w",
      time: "rapid",
      date: Date.now(),
      report: [
        {
          best: "Nd6+",
          line: ["Nd6+", "Kd7", "Nxb7"],
          acc: 45,
          loss: 15,
          phase: "Endgame",
          tag: "? Mistake",
          side: "w",
        },
      ],
    };
    desktop.write([[x.id, x]]);
  });
  await p.reload();
  await click(p, "My coach");
  await click(p, "Tactical diagnosis");
  await click(p, "Train Fork");
  await p.waitForSelector("#panel:has-text('Find the improvement')");
  console.log("Older review recovered a fork and started targeted practice");
  if (errors.length) throw Error(errors.join(","));
  console.log("Impact filters and diagnosis passed");
} finally {
  for (const app of apps) await app.close();
}
