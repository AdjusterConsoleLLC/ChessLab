import { build } from "esbuild";
import fs from "node:fs";
let js = (
  await build({
    entryPoints: ["guest.js"],
    bundle: true,
    minify: true,
    write: false,
    platform: "browser",
  })
).outputFiles[0].text;
let css = [
  "chessground.base",
  "chessground.brown",
  "chessground.cburnett",
  "style",
  "appearance",
]
  .map((s) => fs.readFileSync("public/" + s + ".css", "utf8"))
  .join("\n");
fs.writeFileSync(
  "public/guest.txt",
  '<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>ChessLab private game</title><style>' +
    css +
    "main{max-width:min(98vw,78vh);margin:auto;padding:8px}</style><main><h2>ChessLab · Private game</h2><p id=status>Joining…</p><div id=top>Opponent</div><div id=board></div><div id=bottom>You</div><div id=buttons hidden><button id=resign>Resign</button> <button id=draw>Offer draw</button> <button id=claim hidden>Claim draw</button></div><textarea id=text hidden readonly></textarea></main><script>" +
    js.replaceAll("</script", "<\\/script") +
    "</script>",
);
let files = fs
  .readdirSync("public", { recursive: true })
  .map((s) => s.replaceAll("\\", "/"))
  .filter(
    (s) =>
      /\.(js|css|tsv|svg|png|wasm|txt|webmanifest)$/.test(s) && s !== "sw.js",
  );
fs.writeFileSync(
  "public/sw.js",
  `const cacheName='lab-${Date.now()}'
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(${JSON.stringify(["/", ...files])})).then(()=>self.skipWaiting())))
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('lab')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())))
self.addEventListener('fetch',e=>{let u=new URL(e.request.url)
 if(u.origin!==location.origin||u.pathname.startsWith('/api'))return
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)))
})`,
);
