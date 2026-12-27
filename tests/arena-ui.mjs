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
  const p = await launch("North"),
    q = await launch("South");
  const stamp = Date.now();
  for (const [page, n] of [
    [p, "north"],
    [q, "south"],
  ]) {
    await click(page, "Friends");
    await page.fill("#email", n + stamp + "@example.com");
    await page.fill("#password", "Testing" + stamp);
    await click(page, "Create account");
    await page.fill("#handle", n + stamp);
    await click(page, "Claim username");
    await click(page, "Arena");
    await page.waitForSelector("#arenaOpponent");
    await click(page, "Relay only off");
  }
  await p.fill("#arenaOpponent", "south" + stamp);
  await click(p, "Rated challenge");
  await click(q, "Accept game");
  await p.fill("#matchText", "Relay test");
  await p.press("#matchText", "Enter");
  await q.getByText("Relay test", { exact: false }).waitFor();
  await click(p, "Start voice");
  await click(q, "Join voice");
  await p.getByText("Voice connected", { exact: true }).waitFor();
  console.log("Relayed challenge, chat and voice passed");
  const move = async (page, x, a, b) => {
    const r = await page.locator("cg-board").boundingBox();
    for (const y of [a, b])
      await page.mouse.click(r.x + (r.width * x) / 8, r.y + (r.height * y) / 8);
  };
  await move(p, 4.5, 6.5, 4.5);
  await q.waitForFunction(() => desktop.games()[0].moves[0] === "e4");
  await move(q, 3.5, 6.5, 4.5);
  await p.waitForFunction(() => desktop.games()[0].moves.length === 2);
  console.log("Server move acknowledgement passed");
  await p.reload();
  await p.waitForSelector("#matchText");
  await p.getByRole("button", { name: "Start voice" }).waitFor();
  await q.getByRole("button", { name: "Start voice" }).waitFor();
  console.log("Restart and voice re-consent passed");
  await click(q, "Resign");
  for (const page of [p, q])
    await page.waitForFunction(
      () => desktop.games()[0].confirmed && desktop.games()[0].result === "1-0",
    );
  await p.waitForSelector(".sharedReview");
  await click(p, "Arena");
  await click(p, "Report game");
  await p.fill("#caseNote", "Review the evidence");
  await click(p, "Submit report");
  await click(p, "Arena");
  await click(p, "Cases");
  await p.waitForSelector("dialog:has-text('Open ·')");
  await click(p, "Ratings");
  await p.waitForSelector("dialog:has-text('1216')");
  await click(p, "Clubs");
  await click(p, "Create club");
  await p.fill("#arenaValue", "Friday chess");
  await click(p, "Confirm");
  await click(p, "Invite member");
  await p.fill("#arenaValue", "south" + stamp);
  await click(p, "Confirm");
  await click(q, "Arena");
  await click(q, "Clubs");
  await click(q, "Join club");
  await click(p, "Round robin");
  await p.fill("#arenaValue", "Open tournament");
  await click(p, "Confirm");
  for (const page of [p, q]) {
    await click(page, "Open tournament");
    await click(page, "Ready to play");
  }
  await p.waitForSelector("#matchText");
  await click(p, "Offer draw");
  await click(q, "Accept draw");
  await q.waitForSelector(".sharedReview");
  console.log(
    "Server result, standings, evidence, club and round robin passed",
  );
} catch (err) {
  for (const a of apps)
    console.log((await (await a.firstWindow()).innerText("body")).slice(-660));
  throw err;
} finally {
  for (const a of apps) await a.close();
}
