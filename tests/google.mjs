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
import { chromium } from "playwright";
import { build } from "esbuild";
import fs from "node:fs";
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const p = await launch("GoogleQA");
  await apps[0].evaluate(({ shell }) => {
    shell.openExternal = async (url) => {
      global.testUrl = url;
    };
  });
  await click(p, "Friends");
  await click(p, "Continue with Google");
  const url = await apps[0].evaluate(() => global.testUrl);
  if (!url?.startsWith("http://localhost:")) throw Error("No browser request");
  const web = await browser.newPage();
  const script = fs
    .readFileSync("tools/google.js", "utf8")
    .replace("  initializeAuth,", "  initializeAuth,connectAuthEmulator,")
    .replace(
      "const provider =",
      'connectAuthEmulator(auth,"http://127.0.0.1:19099",{disableWarnings:true});const provider =',
    );
  const bundle = await build({
    stdin: { contents: script, resolveDir: process.cwd() },
    bundle: true,
    format: "esm",
    write: false,
  });
  await web.route("**/google.js", (r) =>
    r.fulfill({
      contentType: "text/javascript",
      body: bundle.outputFiles[0].text,
    }),
  );
  await web.route("**/firebase-config.json", (r) =>
    r.fulfill({
      json: {
        apiKey: "demo-key",
        projectId: "demo-chesslab",
        authDomain: "demo-chesslab.firebaseapp.com",
      },
    }),
  );
  await web.goto(url);
  const opened = web.waitForEvent("popup");
  await web.locator("button").click();
  const popup = await opened;
  await popup.waitForLoadState();
  console.log((await popup.innerText("body")).slice(0, 300));
  await popup
    .getByText("Add new account", { exact: false })
    .click({ timeout: 4000 });
  await popup.getByText("Auto-generate user information").click();
  await popup
    .getByRole("button", { name: /Sign in/i })
    .click({ timeout: 4000 });
  await p.waitForSelector("#handle", { timeout: 8000 });
  console.log("Google handoff passed");
} finally {
  await browser.close();
  for (const a of apps) await a.close();
}
