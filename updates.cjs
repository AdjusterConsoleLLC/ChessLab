const crypto = require("node:crypto");
const { key, repository } = require("./publisher.json");
const validRepo = (s) =>
  typeof s === "string" &&
  /^[a-z0-9][a-z0-9-]{0,38}\/[a-z0-9][a-z0-9_.-]{0,99}$/i.test(s);
function verify(info) {
  const { version, files, signature } = info;
  if (
    !/^\d+\.\d+\.\d+$/.test(version) ||
    files?.length !== 1 ||
    info.packages ||
    files[0].sha2 ||
    files[0].packageInfo
  )
    return false;
  const { url, sha512, size } = files[0];
  return (
    url === "ChessLab-Intelligent-Setup-" + version + "-x64.exe" &&
    typeof signature === "string" &&
    crypto.verify(
      null,
      Buffer.from(JSON.stringify([version, url, sha512, size])),
      key,
      Buffer.from(signature, "base64"),
    )
  );
}
function start(get, set, enabled) {
  const repo = () => get("repository") || repository;
  let status = repo()
      ? "Waiting for update check"
      : "No GitHub repository configured",
    running = false,
    ready = false,
    updater;
  async function check(manual = false) {
    if (
      !enabled ||
      running ||
      ready ||
      !validRepo(repo()) ||
      (!manual && get("updates") === "no")
    )
      return;
    running = true;
    status = "Checking GitHub…";
    try {
      if (!updater) {
        updater = require("electron-updater").autoUpdater;
        updater.autoDownload = false;
        updater.disableWebInstaller = true;
        updater.autoInstallOnAppQuit = true;
        updater.disableDifferentialDownload = true;
        updater.on("error", () => {
          status = "Update failed. Try again later.";
        });
        updater.on(
          "download-progress",
          (p) =>
            (status = "Downloading update · " + Math.round(p.percent) + "%"),
        );
      }
      updater.setFeedURL({
        provider: "generic",
        url: "https://github.com/" + repo() + "/releases/latest/download/",
      });
      const result = await updater.checkForUpdates();
      if (!result) throw Error();
      if (!result.isUpdateAvailable) {
        status = "Up to date";
        return;
      }
      if (!verify(result.updateInfo)) {
        status = "Update rejected · invalid publisher signature";
        return;
      }
      status = "Downloading verified release…";
      await updater.downloadUpdate();
      ready = true;
      status =
        "Version " + result.updateInfo.version + " ready · installs on exit";
    } catch {
      status = "Update check failed. Check the repository and connection.";
    } finally {
      running = false;
    }
  }
  return {
    info: () => ({ repo: repo(), status }),
    configure: (value, auto) => {
      if (running || ready) return status;
      if (value && !validRepo(value)) return "Use owner/repository";
      set("repository", value);
      set("updates", auto ? "yes" : "no");
      status = repo()
        ? "Automatic updates " + (auto ? "on" : "off")
        : "No GitHub repository configured";
      if (auto) check();
      return status;
    },
    check,
  };
}
module.exports = { verify, start };
