const { execFile } = require("node:child_process");
const path = require("node:path");
const script = `
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Speech
$data=[Text.Encoding]::UTF8.GetString([Convert]::FromBase64String([Console]::ReadLine()))|ConvertFrom-Json
$tts=New-Object System.Speech.Synthesis.SpeechSynthesizer
$tts.Rate=[int]$data.rate
$stream=New-Object System.IO.MemoryStream
$tts.SetOutputToWaveStream($stream)
$tts.Speak([string]$data.text)
$tts.SetOutputToNull()
$tts.Dispose()
$stream.WriteTo([Console]::OpenStandardOutput())
$stream.Dispose()
`;
let active = 0;
module.exports = (res, text, speed) => {
  if (active >= 3) return res.sendStatus(429);
  active++;
  const proc = execFile(
    path.join(
      process.env.SystemRoot,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    ["-NoProfile", "-NonInteractive", "-Command", script],
    {
      windowsHide: true,
      timeout: 18000,
      encoding: "buffer",
      maxBuffer: 12000000,
    },
    (err, buf) => {
      active--;
      if (res.destroyed) return;
      if (err || buf.toString("ascii", 0, 4) !== "RIFF")
        return res.sendStatus(503);
      res.type("audio/wav").set("Cache-Control", "no-store").send(buf);
    },
  );
  proc.stdin.on("error", () => {});
  proc.stdin.end(
    Buffer.from(
      JSON.stringify({ text, rate: Math.round((speed - 1) * 8) }),
    ).toString("base64") + "\n",
  );
};
