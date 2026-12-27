const { version } = require("../package.json");
const fs = require("node:fs"),
  crypto = require("node:crypto");
const url = "ChessLab-Intelligent-Setup-" + version + "-x64.exe";
const data = fs.readFileSync("dist/" + url),
  size = data.length,
  sha512 = crypto.createHash("sha512").update(data).digest("base64");
const signature = crypto
  .sign(
    null,
    Buffer.from(JSON.stringify([version, url, sha512, size])),
    fs.readFileSync(
      process.env.LOCALAPPDATA + "/ChessLab Publisher/release.pem",
    ),
  )
  .toString("base64");
const info = {
  version,
  files: [{ url, sha512, size }],
  signature,
  path: url,
  sha512,
  releaseDate: new Date().toISOString(),
};
if (!require("../updates.cjs").verify(info)) throw Error("Wrong publisher key");
fs.writeFileSync("dist/latest.yml", JSON.stringify(info, null, 2));
