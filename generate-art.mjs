import fs from "node:fs";
import sharp from "sharp";
import { designs, roles } from "./public/styles.js";
const dir = "public/art/";
fs.mkdirSync(dir, { recursive: true });
const finishes = [
  ["fffdf1", "201f22", "a69d85"],
  ["ffedbf", "302135", "e6ad44"],
  ["daf6ff", "20354c", "70c6ff"],
  ["e4ffea", "093f36", "4fe5ad"],
  ["ede8db", "35312e", "9b9893"],
  ["f4e4c3", "27242b", "ffe082"],
  ["ffe2cb", "592c24", "ea9052"],
  ["f2f5ff", "172e69", "599aff"],
  ["fff4ef", "4b2640", "e990b6"],
  ["ffffff", "272436", "bda4ec"],
  ["ffeabb", "522c16", "ffb239"],
  ["dbffff", "0b3b4d", "39cddd"],
  ["fafafa", "15171c", "9eafbb"],
  ["e5e0ff", "342b55", "ac8cff"],
  ["ffefd9", "40212b", "ff7656"],
  ["d8ffec", "0a3030", "44ffa3"],
  ["ffffea", "221d3f", "eab954"],
  ["ffefdb", "423634", "db9f75"],
  ["fff7e1", "53152a", "ff617a"],
  ["eff5ff", "202937", "acc5e6"],
];
const bases = [
  "M15 79Q10 82 10 90H90Q90 82 85 79Z",
  "M18 77L8 86V92H92V86L82 77Z",
  "M20 77Q2 86 17 91H83Q98 86 80 77Z",
  "M14 79H86V90H14Z",
  "M18 77Q7 78 13 84Q4 90 16 93H84Q96 90 87 84Q93 78 82 77Z",
];
const stems = [
  "M33 48Q40 66 17 79H83Q60 66 67 48Z",
  "M30 48H70V63L83 77H17L30 63Z",
  "M29 48Q53 64 18 78H82Q47 64 71 48Z",
  "M34 48H66L77 79H23Z",
  "M28 46Q45 54 31 68L20 78H80L69 68Q55 54 72 46Z",
];
const horse = [
  "M20 80Q18 64 43 47L26 55L12 46L32 21L43 19L47 7L56 17Q86 22 82 80Z",
  "M19 78L24 66L46 43L23 55L10 43L30 17H41L43 7L56 15L77 23L87 47L80 78Z",
  "M17 80Q16 68 29 60Q47 50 43 43L24 55Q9 54 11 40L31 21L44 18L48 6L57 18Q96 22 79 80Z",
  "M24 79L24 66L47 43L23 51L13 39L36 16H47V7L69 21L78 41V79Z",
  "M17 81Q11 70 39 52L45 42L27 55Q12 55 11 44L20 32L32 17L43 18L45 6L57 15Q80 14 87 40L79 36Q90 59 81 81Z",
];
const king = [
  "M28 50Q4 17 40 26L50 35Q89 8 76 43L70 50Z",
  "M30 51L17 25H39L50 35L61 25H83L70 51Z",
  "M30 52Q3 39 27 27L50 18L73 27Q97 39 70 52Z",
  "M29 51L22 25H78L71 51Z",
  "M29 51Q1 23 33 23L42 28L50 19L58 28L67 23Q99 23 71 51Z",
];
const bishop = [
  "M32 51Q13 32 50 9Q87 32 68 51Z",
  "M32 51L24 34L50 8L76 34L68 51Z",
  "M34 51Q12 44 35 23L50 7L65 23Q88 44 66 51Z",
  "M30 50V31L50 12L70 31V50Z",
  "M32 50Q15 40 35 24L50 12L65 24Q85 40 68 50Z",
];
const path = (d, attr = "") => '<path d="' + d + '" ' + attr + "/>";
function piece(i, role, black) {
  const f = Math.floor(i / 4),
    v = i % 4,
    ink = black ? "#f8f6ec" : "#16181e",
    accent = "#" + finishes[i][2];
  const mark = (d, w = 3) =>
    path(d, 'fill="none" stroke="' + ink + '" stroke-width="' + w + '"');
  const jewel = (x, y, r = 4) =>
    '<circle cx="' +
    x +
    '" cy="' +
    y +
    '" r="' +
    r +
    '" fill="' +
    (v ? accent : "url(#tone" + black + ")") +
    '"/>';
  let body = path(stems[f]),
    head = "";
  const band = path(
    "M29 49H71L68 56H32Z",
    v === 2 ? 'fill="' + accent + '"' : "",
  );
  if (role === "pawn") {
    const r = [16, 15, 17, 14][v];
    head =
      f === 1
        ? path("M34 20L44 12H56L66 20V37L56 47H44L34 37Z")
        : f === 3
          ? '<rect x="34" y="15" width="32" height="31" rx="' +
            (v * 3 + 2) +
            '"/>'
          : '<circle cx="50" cy="29" r="' + r + '"/>';
    head += path("M38 44L34 50H66L62 44Z");
  } else if (role === "king") {
    head = path("M46 4H54V11H62V18H54V31H46V18H38V11H46Z") + path(king[f]);
    if (f !== 3) head += mark("M50 32V46");
  } else if (role === "queen") {
    const n = [5, 3, 5, 4][v],
      pts = Array.from({ length: n }, (_, k) => [
        15 + (k * 70) / (n - 1),
        Math.round(11 + 11 * Math.abs((2 * k) / (n - 1) - 1)),
      ]);
    let d = "M29 50";
    pts.forEach(([x, y], k) => {
      if (k)
        d +=
          (f === 2 || f === 4
            ? "Q" + (x - 35 / (n - 1)) + " 56 "
            : "L" + (x - 35 / (n - 1)) + " 37 L") +
          x +
          " " +
          y;
      else d += "L" + x + " " + y;
    });
    head =
      path(d + "L71 50Z") +
      (f === 3 ? "" : pts.map(([x, y]) => jewel(x, y, 4)).join(""));
  } else if (role === "bishop") {
    head =
      path(bishop[f]) +
      mark("M60 21L46 36", 5) +
      (f === 4 ? jewel(50, 11, 6) : "");
  } else if (role === "knight") {
    body = "";
    head =
      path(horse[f]) +
      mark("M32 32L38 29", 5) +
      mark("M57 27Q74 38 70 68", v === 2 ? 6 : 3);
    if (v === 1 || f === 4) head += mark("M49 41Q60 53 67 49");
  } else {
    const n = v === 1 ? 4 : 3,
      step = 62 / (2 * n - 1);
    let d = "M19 34V15";
    for (let k = 0; k < n; k++) {
      d += "h" + step;
      if (k < n - 1) d += "v11h" + step + "v-11";
    }
    head = path(d + "V34L69 46V51H31V46Z") + mark("M22 35H78");
    body = path(
      "M30 48H70L" +
        (f === 3 ? 70 : 74) +
        " 73L80 79H20L" +
        (f === 3 ? 30 : 26) +
        " 73Z",
    );
  }
  const detail =
    v === 1
      ? path("M50 58L56 66L50 74L44 66Z", 'fill="' + accent + '"')
      : v === 2
        ? mark("M42 60L38 70", 4)
        : v === 3
          ? path("M30 71H70L75 76H25Z", 'fill="' + accent + '"')
          : "";
  return (
    body +
    head +
    (body ? band : "") +
    detail +
    path(bases[f]) +
    (f === 4 || v === 1 ? mark("M17 85H83", 2) : "")
  );
}
for (const [i, key] of Object.keys(designs).slice(2).entries()) {
  const v = i % 4,
    f = Math.floor(i / 4);
  let svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="200" viewBox="0 0 600 200">';
  for (const black of [0, 1]) {
    const color = "#" + finishes[i][black],
      hi = black ? "#868b9a" : "#fff",
      shade = black ? "#000" : "#a9a6a0";
    svg +=
      '<linearGradient id="tone' +
      black +
      '" x2="1" y2="' +
      (v === 2 ? 1 : 0) +
      '"><stop stop-color="' +
      shade +
      '"/><stop offset=".22" stop-color="' +
      color +
      '"/><stop offset=".37" stop-color="' +
      hi +
      '"/><stop offset=".59" stop-color="' +
      color +
      '"/><stop offset="1" stop-color="' +
      shade +
      '"/></linearGradient>';
    roles.forEach((role, j) => {
      const narrow = [1, 0.92, 1.02, 0.86][v] * (role === "pawn" ? 0.82 : 1),
        height = role === "pawn" ? 0.81 : role === "rook" ? 0.92 : 1;
      svg +=
        '<g transform="translate(' +
        (j * 100 + 50) +
        " " +
        (100 * black + 92) +
        ") scale(" +
        narrow +
        " " +
        height +
        ') translate(-50 -92)" fill="' +
        (v === 2 || f === 4 ? "url(#tone" + black + ")" : color) +
        '" stroke="#12131a" stroke-linejoin="' +
        ([1, 3].includes(f) ? "miter" : "round") +
        '" stroke-miterlimit="3" stroke-linecap="round" stroke-width="' +
        [3.7, 3.5, 3, 4.5][v] +
        '">' +
        piece(i, role, black) +
        "</g>";
    });
  }
  fs.writeFileSync(dir + key + ".svg", svg + "</svg>");
}
let seed = 4567;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
for (const type of ["Wood", "Metal", "Marble", "Linen"]) {
  const side = 640,
    pixels = Buffer.alloc(side * side);
  for (let y = 0; y < side; y++) {
    const grain = random() * 28;
    for (let x = 0; x < side; x++) {
      const wave =
        y +
        9 * Math.sin(x * 0.011 + y * 0.021) +
        4 * Math.cos(x * 0.029 - y * 0.05);
      const vein = Math.sin(
        x * 0.018 +
          y * 0.025 +
          Math.sin(x * 0.023) +
          Math.sin(wave * 0.06) * 0.6 +
          0.25 * Math.sin(wave * 0.21) +
          random() * 0.09,
      );
      const n =
        type === "Wood"
          ? 13 * Math.sin(wave * 1.6) +
            21 * Math.sin(wave * 0.45) +
            11 * Math.cos(wave * 2.5) +
            random() * 24
          : type === "Metal"
            ? grain +
              random() * 24 +
              31 * Math.sin((x + y * 0.43) * 0.024) +
              15 * Math.cos(x * 0.05)
            : type === "Marble"
              ? vein * 23 - 75 * Math.exp(-Math.abs(vein) * 22) + random() * 12
              : 18 * Math.sin(x * 2) + 18 * Math.cos(y * 2) + random() * 20;
      pixels[side * y + x] = Math.round(128 + n);
    }
  }
  await sharp(pixels, { raw: { width: side, height: side, channels: 1 } })
    .greyscale()
    .png({ palette: true, colours: 48 })
    .toFile(dir + type + ".png");
}
