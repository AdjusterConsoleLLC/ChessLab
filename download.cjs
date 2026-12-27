const {
  workerData: { root, groups, cache },
  parentPort,
} = require("node:worker_threads");
const path = require("node:path"),
  fs = require("node:fs"),
  crypto = require("node:crypto");
const { pipeline } = require("node:stream/promises");
const AdmZip = require("adm-zip");
const entries = require("./components.json").filter((x) =>
  groups.includes(x.group),
);
const total = entries.reduce((a, x) => a + x.size, 0);
async function run() {
  let done = 0;
  fs.mkdirSync(root, { recursive: true });
  for (const x of entries) {
    const dest = path.join(root, x.file);
    const part = path.join(root, "component.part");
    const report = (n) =>
      parentPort.postMessage({
        total,
        done: done + n,
        label: x.group + " · " + x.url.split("/").pop(),
      });
    report(0);
    let valid = false;
    for (let i = 0; i < 3 && !valid; i++) {
      try {
        const input =
          cache && fs.existsSync(path.join(cache, x.hash))
            ? fs.createReadStream(path.join(cache, x.hash))
            : await fetch(x.url, { signal: AbortSignal.timeout(3600000) }).then(
                (r) => {
                  if (!r.ok) throw Error("HTTP " + r.status);
                  return r.body;
                },
              );
        const h = crypto.createHash("sha256");
        let n = 0,
          last = 0;
        await pipeline(
          input,
          async function* (stream) {
            for await (const data of stream) {
              h.update(data);
              n += data.length;
              if (Date.now() - last > 200) {
                last = Date.now();
                report(n);
              }
              yield data;
            }
          },
          fs.createWriteStream(part),
        );
        if (h.digest("hex") !== x.hash) throw Error("File verification failed");
        valid = true;
      } catch (e) {
        if (i === 2) throw Error(x.file + ": " + e.message);
      }
    }
    if (x.zip) {
      fs.mkdirSync(dest, { recursive: true });
      new AdmZip(part).extractAllTo(dest, true);
      fs.unlinkSync(part);
    } else {
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.renameSync(part, dest);
    }
    done += x.size;
  }
  for (const group of groups)
    fs.writeFileSync(path.join(root, group + ".installed"), "1");
  parentPort.postMessage({
    done: total,
    total,
    label: "Ready",
    finished: true,
  });
}
run().catch((e) => parentPort.postMessage({ error: e.message }));
