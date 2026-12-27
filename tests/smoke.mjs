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
  await click(p, "Start guided practice");
  await click(p, "Hint");
  const saved = await p.evaluate(
    () => JSON.parse(desktop.prefs()["prefs:Anna"]).guided,
  );
  if (!saved?.assisted) throw Error("Hint not recorded");
  await click(p, "Training menu");
  await click(p, "Resume guided practice");
  const { Chess } = await import("../public/chess.js");
  const puzzle = new Chess(saved.fen);
  console.log("Guided test", saved.fen, saved.moves);
  await p.waitForTimeout(350);
  for (let i = 0; i < saved.moves.length; i++) {
    const m = puzzle.move(saved.moves[i]);
    if (i % 2) continue;
    const board = await p.locator("cg-board").boundingBox();
    for (const square of [m.from, m.to]) {
      const f = "abcdefgh".indexOf(square[0]),
        r = Number(square[1]) - 1;
      await p.mouse.click(
        board.x + (board.width * ((m.color === "w" ? f : 7 - f) + 0.5)) / 8,
        board.y + (board.height * ((m.color === "w" ? 7 - r : r) + 0.5)) / 8,
      );
    }
    if (m.promotion)
      await click(
        p,
        { q: "Queen", r: "Rook", n: "Knight", b: "Bishop" }[m.promotion],
      );
    if (saved.mate) break;
    await p.waitForTimeout(300);
  }
  console.log("Drill outcome", await p.innerText("#panel"));
  await click(p, "Next guided drill");
  await click(p, "Training menu");
  await p.waitForSelector('#guidedPlan:has-text("1/5 solved")');
  console.log("Guided session resume, progress and next drill passed");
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
  await p.fill("#matchText", "Good luck <b>friend</b>");
  await p.press("#matchText", "Enter");
  await q.getByText("Good luck <b>friend</b>", { exact: false }).waitFor();
  await q.fill("#matchText", "reply in progress");
  await click(p, "Start voice");
  await click(q, "Join voice");
  for (const page of [p, q])
    await page.getByText("Voice connected", { exact: true }).waitFor();
  await click(q, "Mute");
  await click(q, "Unmute");
  console.log("text and voice passed");
  const rect = await p.locator("cg-board").boundingBox();
  for (const rank of [2, 4])
    await p.mouse.click(
      rect.x + (rect.width * 4.5) / 8,
      rect.y + (rect.height * (8.5 - rank)) / 8,
    );
  await q.waitForFunction(() =>
    window.desktop.games().some((x) => x.moves[0] === "e4"),
  );
  if ((await q.inputValue("#matchText")) !== "reply in progress")
    throw Error("Draft lost");
  await click(p, "Leave voice");
  await q.getByRole("button", { name: "Start voice" }).waitFor();
  await click(q, "Resign");
  await p.waitForSelector('.sharedReview[data-ply="1"]');
  const speech = [0, 0];
  [p, q].forEach((page, i) =>
    page.on("response", (req) => {
      if (req.ok() && req.url().endsWith("/api/speech")) speech[i]++;
    }),
  );
  for (const player of [q, p]) {
    await player.fill(
      "#jointQuestion",
      player === q
        ? "Why was the last move played?"
        : "What are the alternatives?",
    );
    await player.press("#jointQuestion", "Enter");
    for (const other of [p, q])
      await other
        .locator(".coachThread article")
        .last()
        .getByRole("button", { name: "Replay" })
        .waitFor({ timeout: 55000 });
  }
  for (const page of [p, q])
    await page
      .locator(".coachThread article:nth-child(2) button")
      .first()
      .waitFor();
  const answers = (page) =>
    page.locator(".coachThread article p").allTextContents();
  if (JSON.stringify(await answers(p)) !== JSON.stringify(await answers(q)))
    throw Error("Coach replies differ");
  await p.locator(".coachThread article").last().getByText("Show line").click();
  await q.waitForSelector("svg.cg-shapes line,svg.cg-shapes polyline", {
    state: "attached",
  });
  await p.waitForTimeout(2200);
  if (speech.some((n) => n === 0)) throw Error("No audio request");
  console.log("Shared coach both players passed", speech);
  await click(q, "Save drills");
  await q.waitForSelector('#toast:text("5 drills saved")', { timeout: 30000 });
  console.log("Shared drill pack passed");
  const rb = await p.locator("cg-board").boundingBox();
  await p.mouse.move(rb.x + (rb.width * 1.5) / 8, rb.y + (rb.height * 7.5) / 8);
  await p.mouse.down({ button: "right" });
  await p.mouse.move(
    rb.x + (rb.width * 2.5) / 8,
    rb.y + (rb.height * 5.5) / 8,
    { steps: 10 },
  );
  await p.mouse.up({ button: "right" });
  await q.waitForSelector("#board svg.cg-shapes polyline", { timeout: 2000 });
  await p.mouse.click(
    rb.x + (rb.width * 4.5) / 8,
    rb.y + (rb.height * 4.5) / 8,
    { button: "right" },
  );
  await q.waitForSelector("#board svg.cg-shapes rect[fill='#f12e32']", {
    timeout: 3000,
  });
  console.log("Shared markings passed");
  await p.keyboard.press("ArrowLeft");
  await q.waitForSelector('.sharedReview[data-ply="0"]');
  await q.keyboard.press("ArrowRight");
  await q.waitForSelector('.sharedReview[data-ply="0"]');
  await click(q, "Request control");
  await p
    .locator(".sharedReview")
    .getByText(/requested control/)
    .waitFor();
  await click(p, "Pass control");
  await q
    .locator(".sharedReview")
    .getByText("You", { exact: true })
    .first()
    .waitFor();
  await q.keyboard.press("ArrowRight");
  await p.waitForSelector('.sharedReview[data-ply="1"]');
  const qb = await q.locator("cg-board").boundingBox();
  for (const rank of [7, 5])
    await q.mouse.click(
      qb.x + (qb.width * 3.5) / 8,
      qb.y + (qb.height * (rank - 0.5)) / 8,
    );
  await p.waitForSelector('.sharedReview[data-ply="2"][data-branch="yes"]');
  await click(q, "Return to game");
  await p.waitForSelector('.sharedReview[data-ply="1"][data-branch="no"]');
  console.log("Shared review and control passed");
  await click(p, "Rematch");
  await click(q, "Decline");
  await click(p, "Rematch");
  await click(q, "Accept rematch");
  await p.waitForSelector("#matchText");
  for (const page of [p, q])
    await page.waitForFunction(
      () =>
        desktop.games().length === 2 &&
        desktop.games().some((x) => x.result === "1-0") &&
        desktop.games().some((x) => x.result === "*" && x.moves.length === 0),
    );
  if (
    !(await q.evaluate(
      () => desktop.games().find((x) => x.result === "*").me === "w",
    ))
  )
    throw Error("Color not swapped");
  for (const page of [p, q])
    await page.evaluate(() => {
      const original = navigator.mediaDevices.getUserMedia.bind(
        navigator.mediaDevices,
      );
      navigator.mediaDevices.getUserMedia = async (options) =>
        (window.testAudio = await original(options));
    });
  await click(q, "Start voice");
  await click(p, "Join voice");
  for (const page of [p, q])
    await page.getByText("Voice connected", { exact: true }).waitFor();
  if ((await q.locator("#matchText").boundingBox()).width < 150)
    throw Error("Chat input too narrow");
  await click(q, "Offer draw");
  for (const page of [p, q])
    await page.getByRole("button", { name: "Rematch" }).waitFor();
  console.log("resign, decline, rematch, color reversal and draw passed");
  for (const page of [p, q])
    await page.getByText("Voice connected", { exact: true }).waitFor();
  await q.fill("#matchText", "review together");
  await q.press("#matchText", "Enter");
  await p.getByText("review together", { exact: false }).waitFor();
  await click(p, "Leave review");
  await q.waitForSelector(".sharedReview", { state: "detached" });
  console.log("Review chat and disconnect passed");
  for (const page of [p, q])
    await page.waitForFunction(() =>
      window.testAudio.getTracks().every((t) => t.readyState === "ended"),
    );
  console.log("Microphone shutdown verified");
  await q.reload();
  await q.waitForFunction(
    () =>
      window.desktop.games().some((x) => x.moves[0] === "e4") &&
      window.desktop.prefs().profile === "Bob",
  );
  await click(q, "Friends");
  await q.waitForSelector('#presence:text("Online")');
  console.log("move, login and persistence passed");
  await click(p, "Friends");
  for (const page of [p, q]) {
    await page.waitForSelector('#presence:text("Online")');
    await click(page, "Public matchmaking");
    await click(page, "Join pool");
  }
  await p.evaluate(() => {
    const create = RTCPeerConnection.prototype.createDataChannel;
    RTCPeerConnection.prototype.createDataChannel = function (...args) {
      const channel = create.apply(this, args);
      window.testChannel = channel;
      return channel;
    };
  });
  for (const page of [p, q])
    await page.locator("#queueList button").first().waitFor();
  await click(p, "Challenge");
  for (const page of [p, q]) await page.waitForSelector("#matchText");
  console.log("Public matchmaking passed");
  await p.evaluate(() => {
    window.matchChannel = window.testChannel;
  });
  for (const [page, file, rank1, rank2] of [
    [p, 4.5, 6.5, 4.5],
    [q, 3.5, 6.5, 4.5],
  ]) {
    const box = await page.locator("cg-board").boundingBox();
    for (const y of [rank1, rank2])
      await page.mouse.click(
        box.x + (box.width * file) / 8,
        box.y + (box.height * y) / 8,
      );
    const count = page === p ? 1 : 2;
    await (page === p ? q : p).waitForFunction(
      (n) =>
        window.desktop
          .games()
          .some((x) => x.result === "*" && x.session && x.moves.length === n),
      count,
    );
    await page.waitForTimeout(400);
  }

  await q.evaluate(() => {
    const open = navigator.mediaDevices.getUserMedia.bind(
      navigator.mediaDevices,
    );
    navigator.mediaDevices.getUserMedia = async (opts) =>
      (window.testAudio = await open(opts));
  });
  await click(q, "Start voice");
  await click(p, "Join voice");
  for (const page of [p, q])
    await page.getByText("Voice connected", { exact: true }).waitFor();
  await q.fill("#matchText", "draft survives");
  for (const page of [p, q])
    await page.evaluate(() => {
      window.sawCountdown = false;
      const observer = new MutationObserver(() => {
        if (document.querySelector("#recoverySeconds")) {
          window.sawCountdown = true;
          observer.disconnect();
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    });
  await p.evaluate(() => {
    if (window.matchChannel.readyState !== "open")
      throw Error("Test channel was not open");
    window.matchChannel.close();
  });
  for (const page of [p, q])
    await page
      .waitForFunction(() => window.sawCountdown, null, {
        polling: 200,
        timeout: 35000,
      })
      .catch(async (err) => {
        for (const current of [p, q])
          console.log(
            "Recovery state",
            await current.evaluate(() => [
              window.sawCountdown,
              window.matchChannel?.readyState,
              window.testChannel?.readyState,
              document.querySelector("#panel")?.innerText.slice(0, 160),
            ]),
          );
        throw err;
      });
  console.log("Both clients entered recovery");
  for (const page of [p, q]) await page.waitForSelector("#matchText");
  if ((await q.inputValue("#matchText")) !== "draft survives")
    throw Error("Draft lost on reconnect");
  await q.press("#matchText", "Enter");
  await p.getByText("draft survives", { exact: false }).waitFor();
  for (const page of [p, q]) {
    const snapshot = await page.evaluate(() =>
      desktop
        .games()
        .find((x) => x.result === "*" && x.session && x.moves.length === 2),
    );
    if (
      !snapshot ||
      snapshot.moves.join(" ") !== "e4 e5" ||
      !(snapshot.clock.w > 550 && snapshot.clock.b > 550)
    )
      throw Error("Recovery state incorrect");
  }
  for (const page of [p, q]) {
    await page.waitForFunction(() =>
      window.testAudio.getTracks().every((t) => t.readyState === "ended"),
    );
    await page.getByRole("button", { name: "Start voice" }).waitFor();
  }
  console.log("Automatic reconnection passed");
  await click(p, "Player options");
  await click(p, "Disconnect chat and voice");
  await p.waitForSelector("#matchText", { state: "detached" });
  await p.reload();
  await q.waitForSelector("#recoverySeconds");
  await click(q, "Save and disconnect");
  await q.getByRole("button", { name: "Rejoin" }).first().waitFor();
  await click(p, "Friends");
  await p.waitForSelector('#presence:text("Online")');
  await p.waitForTimeout(3200);
  await click(q, "Rejoin");
  for (const page of [p, q]) await page.waitForSelector("#matchText");
  console.log("Recovered game passed");
  for (const page of [p, q])
    await page.waitForFunction(() =>
      window.desktop
        .games()
        .some((x) => x.result === "*" && x.moves.join(" ") === "e4 e5"),
    );

  await click(p, "Resign");
  await q.waitForSelector(".sharedReview");
  for (const [page, r] of [
    [p, 1184],
    [q, 1216],
  ])
    await page.waitForFunction(
      () => window.desktop.games().some((x) => x.confirmed),
      r,
    );
  console.log("Time pool rating passed");
  await click(q, "Fair play");
  await click(q, "Run scan");
  await q.waitForSelector('#fairDetails:has-text("depth 13")');
  await q.locator("#fairDetails select").selectOption({ label: "Excluded" });
  await q.waitForSelector('#fairDetails:has-text("Book")');
  await q.keyboard.press("Escape");
  console.log("Private fair play scan passed");
  await q.reload();
  await click(q, "Friends");
  await q.waitForSelector('#presence:text("Online")');
  await click(q, "Leaderboard");
  await q.waitForSelector('#myStanding:text("1216")');
  await q
    .locator("#standings tr")
    .filter({ hasText: "anna" + stamp })
    .filter({ hasText: "1184" })
    .first()
    .waitFor();
  await q.locator("dialog select").selectOption({ label: "Blitz" });
  await q.waitForSelector('#myStanding:text("1200")');
  console.log("Leaderboard and account reload passed");
  const fresh = await launch("Fresh");
  await click(fresh, "Friends");
  await fresh.fill("#email", "bob" + stamp + "@example.com");
  await fresh.fill("#password", "ChessTest" + stamp);
  await click(fresh, "Sign in");
  await fresh.waitForSelector('#presence:text("Online")');
  await click(fresh, "Leaderboard");
  await fresh.waitForSelector('#myStanding:text("1216")');
  if (await fresh.evaluate(() => desktop.games().length))
    throw Error("Expected empty local history");
  await fresh.keyboard.press("Escape");
  await click(fresh, "Statistics");
  await click(fresh, "Rapid");
  await fresh.waitForSelector('#myStanding:text("1216")');
  console.log("Cross-device account standings passed");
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
