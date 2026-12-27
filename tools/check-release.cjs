const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { version } = require("../package.json");
const { verify } = require("../updates.cjs");
const dir = "build/qa-" + version;
function check() {
  const info = JSON.parse(fs.readFileSync("dist/latest.yml", "utf8"));
  if (!verify(info) || info.version !== version)
    throw Error("Sign this version before testing");
  for (const file of [info.files[0].url, "ChessLab-Setup.exe"]) {
    const hash = createHash("sha512")
      .update(fs.readFileSync("dist/" + file))
      .digest("base64");
    if (hash !== info.files[0].sha512)
      throw Error("Unexpected installer " + file);
  }
  return info.files[0].sha512;
}
function run() {
  fs.mkdirSync(dir, { recursive: true });
  const hash = check();
  fs.writeFileSync(dir + "/passed", "");
  const previous = process.env.CHESSLAB_PREVIOUS || "1.9.0";
  if (!/^\d+\.\d+\.\d+$/.test(previous) || previous === version)
    throw Error("Choose a previous release");
  for (const v of [previous, version]) {
    const folder = path.resolve("build/test-upgrade-" + v);
    execFileSync(
      process.env.CHESSLAB_7Z || "7za",
      [
        "x",
        "dist/ChessLab-Intelligent-Setup-" + v + "-x64.exe",
        "-o" + folder,
        "-y",
      ],
      { windowsHide: true },
    );
  }
  for (const name of [
    "phase1",
    "academy",
    "academy-ui",
    "arena",
    "arena-ui",
    "advice",
    "insights",
    "coaching",
    "recovery",
    "openings",
    "rules",
    "upgrade",
    "google",
    "coach",
    "cloud",
    "long-game",
    "smoke",
    "update",
  ]) {
    console.log("Testing", name);
    const log = fs.openSync(dir + "/" + name + ".log", "w");
    try {
      const updater = name === "update";
      execFileSync(
        updater ? require("electron") : process.execPath,
        ["tests/" + name + (updater ? ".cjs" : ".mjs")],
        {
          stdio: ["ignore", log, log],
          env: { ...process.env, PACKAGED: "1" },
          timeout: 420000,
          windowsHide: true,
        },
      );
    } finally {
      fs.closeSync(log);
    }
  }
  if (check() !== hash) throw Error("Installer changed during tests");
  fs.writeFileSync(dir + "/passed", hash);
  console.log("All release checks passed", version);
}
module.exports = () => {
  if (fs.readFileSync(dir + "/passed", "utf8") !== check())
    throw Error("Run node tools/check-release.cjs on the current build first");
};
if (require.main === module) run();
