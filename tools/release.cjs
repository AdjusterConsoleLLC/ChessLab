const fs = require("node:fs")
const crypto = require("node:crypto")
const {execFileSync} = require("node:child_process")
const {version} = require("../package.json")
const {repository} = require("../publisher.json")
const {verify} = require("../updates.cjs")
const info = JSON.parse(fs.readFileSync("dist/latest.yml", "utf8"))
if (info.version !== version || !verify(info)) throw Error("Missing or invalid signed release")
const file = "dist/" + info.files[0].url
const bytes = fs.readFileSync(file)
if (crypto.createHash("sha512").update(bytes).digest("base64") !== info.files[0].sha512) throw Error("Installer mismatch")
const alias = "dist/ChessLab-Setup.exe"
fs.writeFileSync(alias, bytes)
if (process.argv.includes("--publish")) {
  require("./check-release.cjs")()
  const commit = execFileSync("git", ["rev-parse","HEAD"], {encoding:"utf8"}).trim()
  execFileSync(process.env.GH_PATH || "gh", ["release","create","v"+version,"--repo",repository,"--target",commit,"--latest","--generate-notes",file,alias,"dist/latest.yml",...process.argv.slice(3)], {stdio:"inherit"})
}
