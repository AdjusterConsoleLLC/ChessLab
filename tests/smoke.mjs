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
    args: [...(process.env.PACKAGED ? [] : ["."]), "--chesslab-test"],
    env: {
      ...process.env,
      CHESSLAB_EMULATORS: "1",
      CHESSLAB_TEST_ID: Date.now() + n,
    },
  });
  apps.push(app);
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
  const p = await launch("Anna");
  console.log((await p.innerText("body")).slice(0, 200));
  await click(p, "Updates");
  await p.fill("#repo", "example/chesslab");
  await p.uncheck("#automatic");
  await click(p, "Save");
  await p.waitForFunction(
    () =>
      desktop.updateInfo().repo === "example/chesslab" &&
      desktop.prefs().updates === "no",
  );
  await p.keyboard.press("Escape");
  await click(p, "Training");
  for (const mode of [
    "Mate in one",
    "Endgame",
    "Tactics",
    "Calculation",
    "Practice position",
  ]) {
    await p.selectOption("#exercise", mode);
    await click(p, "Generate");
    await click(p, "Explain solution");
    console.log(mode, (await p.innerText("#panel")).slice(0, 130));
    await click(p, "Training menu");
  }
  const q = await launch("Bob");
  const stamp = Date.now();
  for (const [page, n] of [
    [p, "anna"],
    [q, "bob"],
  ]) {
    await click(page, "Friends");
    await page.fill("#email", n + stamp + "@example.com");
    await page.fill("#password", "ChessTest" + stamp);
    await click(page, "Create account");
    await page.fill("#handle", "Anna" + stamp);
    await click(page, "Claim username");
    if (n === "bob") {
      await page.waitForSelector('#socialMsg:text("taken")');
      await page.fill("#handle", "bob" + stamp);
      await click(page, "Claim username");
    }
    await page.waitForSelector('#presence:text("Online")');
  }
  await click(q, "Sign out");
  await q.waitForSelector("#email");
  await p.fill("#findUser", "BOB" + stamp);
  await click(p, "Search");
  await click(p, "Send request");
  await q.fill("#email", "bob" + stamp + "@example.com");
  await q.fill("#password", "ChessTest" + stamp);
  await click(q, "Sign in");
  await click(q, "Accept");
  await p.waitForTimeout(2200);
  console.log(await p.innerText("dialog"), await q.innerText("dialog"));
  console.log("offline request, duplicate username and acceptance passed");
  for (const page of [p, q])
    await page.waitForSelector('button:text("Challenge")');
  await click(p, "Challenge");
  for (const page of [p, q])
    await page.waitForSelector("dialog", { state: "hidden" });
  await p.waitForTimeout(800);
  const rect = await p.locator("cg-board").boundingBox();
  for (const rank of [2, 4])
    await p.mouse.click(
      rect.x + (rect.width * 4.5) / 8,
      rect.y + (rect.height * (8.5 - rank)) / 8,
    );
  await q.waitForFunction(() => window.desktop.games()[0]?.moves[0] === "e4");
  await q.reload();
  await q.waitForFunction(
    () =>
      window.desktop.games()[0]?.moves[0] === "e4" &&
      window.desktop.prefs().profile === "Bob",
  );
  await click(q, "Friends");
  await q.waitForSelector('#presence:text("Online")');
  console.log("move, login and persistence passed");
  if (process.env.TEST_MODEL) {
    await click(q, "Components");
    await q.selectOption("#tier", "light");
    await click(q, "Install selected");
    await q.waitForFunction(
      () =>
        document
          .querySelector("#progress")
          .textContent.includes("Installed · light") ||
        document.querySelector("#progress").textContent.includes("failed"),
      null,
      { timeout: 90000 },
    );
    console.log(await q.innerText("#progress"));
    console.log(
      await q.evaluate(
        async () =>
          await (
            await fetch("/api/coach", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ model: "light", prompt: "Say hello" }),
            })
          ).text(),
      ),
    );
  }
} finally {
  for (const a of apps) await a.close();
}
