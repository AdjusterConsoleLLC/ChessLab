import { _electron } from "playwright";
import path from "node:path";
import assert from "node:assert/strict";
import { DEFAULT_POSITION as start } from "../public/chess.js";
const launch = async (version, id) =>
  _electron.launch({
    executablePath: path.resolve(
      "build/test-upgrade-" + version + "/ChessLab Release.exe",
    ),
    args: ["--chesslab-test", "--mute-audio"],
    env: { ...process.env, CHESSLAB_QA_PROFILE: id || "" },
  });
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).first().click();
import { createRequire } from "node:module";
const current = createRequire(import.meta.url)("../package.json").version;
const old = await launch(process.env.CHESSLAB_PREVIOUS || "1.9.0");
let id;
try {
  const p = await old.firstWindow();
  await p.fill("#playerName", "Upgrade");
  await click(p, "Start ChessLab");
  await p.waitForFunction(
    () =>
      desktop.prefs().profile === "Upgrade" &&
      !document.querySelector("#playerName"),
  );
  id = path
    .basename(await old.evaluate(({ app }) => app.getPath("userData")))
    .slice("ChessLab-QA-".length);
  assert.match(id, /^[0-9a-f-]{36}$/);
  await p.evaluate((start) => {
    desktop.write([
      [
        "sample",
        {
          id: "sample",
          owner: "Upgrade",
          start,
          moves: ["e4", "e5", "Nf3", "Nc6"],
          white: "Upgrade",
          black: "Guest",
          me: "w",
          time: "5 + 0",
          date: Date.now(),
          result: "1-0",
          notes: "Keep me",
          star: true,
          markings: { 1: [{ orig: "e2", dest: "e4", brush: "green" }] },
        },
      ],
    ]);
    const key = "prefs:Upgrade";
    desktop.save(
      key,
      JSON.stringify({
        ...JSON.parse(desktop.prefs()[key]),
        rep: ["Amar Opening"],
        sessions: [{ date: Date.now(), topic: "Tactics" }],
      }),
    );
  }, start);
} finally {
  await old.close();
}
const next = await launch(current, id);
try {
  const p = await next.firstWindow();
  p.setDefaultTimeout(18000);
  p.on("pageerror", (e) => console.error(e.message));
  await click(p, "Library");
  assert.equal(await p.evaluate(() => desktop.games()[0].notes), "Keep me");
  await p.locator('[title="Backup or restore"]').click();
  await click(p, "Recovery points");
  await p.waitForSelector('dialog:has-text("Before update")');
  await click(p, "Preview");
  await p.waitForSelector('dialog:has-text("1 with drawings")');
  await click(p, "Open as new profile");
  await p.waitForFunction(() =>
    desktop.prefs().profile.startsWith("Recovered"),
  );
  const r = await p.evaluate(() => ({
    games: desktop.games(),
    cfg: JSON.parse(desktop.prefs()["prefs:" + desktop.prefs().profile]),
  }));
  assert.equal(r.games.length, 2);
  assert.equal(r.games[1].notes, "Keep me");
  assert.equal(r.cfg.sessions.length, 1);
  assert.deepEqual(r.cfg.rep, ["Amar Opening"]);
  console.log(
    "Installer payload upgrade, offline preview and separate recovery passed",
  );
  await click(p, "Library");
  await click(p, "Analyze");
  await p.locator('[title="Flip board"]').first().click();
  await click(p, "What happens if?");
  await click(p, "Compare");
  await p
    .locator("dialog")
    .getByRole("button", { name: "Show me" })
    .first()
    .click();
  await p.waitForSelector("#board svg.cg-shapes :is(line,polyline)", {
    state: "attached",
  });
  await click(p, "Why not my move?");
  await p
    .locator("dialog")
    .getByRole("button", { name: "Show me" })
    .first()
    .click();
  await p.waitForSelector("#board svg.cg-shapes :is(line,polyline)", {
    state: "attached",
  });
  console.log(
    "Flipped board, candidate and previous move demonstration passed",
  );
  await click(p, "My coach");
  await p.locator(".batchQueue select").selectOption({ label: "Eco" });
  await click(p, "Review next 1");
  await p.waitForFunction(
    () =>
      document.querySelector("#queueStatus")?.textContent.includes("left") ||
      desktop.games().some((g) => g.report),
  );
  await p.waitForFunction(() =>
    desktop.games().some((g) => g.report?.length === 4),
  );
  console.log("Eco workload and review completion passed");
  await p.evaluate(() => {
    const owner = desktop.prefs().profile;
    const test = {
      ...desktop.games().find((x) => x.owner === owner),
      id: "retry",
      moves: ["illegal"],
      report: null,
    };
    desktop.write([["retry", test]]);
  });
  await p.reload();
  await click(p, "My coach");
  await click(p, "Review next 1");
  await p.waitForSelector('button:text("Retry game")');
  await p.evaluate(() => {
    const x = desktop.games().find((x) => x.id === "retry");
    x.moves = ["d4", "Nf6"];
    desktop.write([[x.id, x]]);
  });
  await p.reload();
  await click(p, "My coach");
  await click(p, "Retry game");
  await p.waitForFunction(
    () => desktop.games().find((x) => x.id === "retry")?.report?.length === 2,
  );
  console.log("Failed game retained across restart and retried individually");
} finally {
  await next.close();
}
