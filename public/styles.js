export const designs = {
  merida: "Merida",
  cburnett: "Classic",
  ivory: "Ivory",
  regent: "Regent",
  glacier: "Glacier",
  jade: "Jade",
  fortress: "Fortress",
  rune: "Rune",
  copper: "Copper",
  cobalt: "Cobalt",
  lotus: "Lotus",
  pearl: "Pearl",
  saffron: "Saffron",
  lagoon: "Lagoon",
  metro: "Metro",
  prism: "Prism",
  ember: "Ember",
  mint: "Mint",
  royal: "Royal",
  cameo: "Cameo",
  garnet: "Garnet",
  sterling: "Sterling",
};
export const palettes = {
  Classic: ["#779657", "#eeeed2"],
  Ocean: ["#578197", "#dee9ed"],
  Walnut: ["#ae7854", "#f1d6af"],
  Slate: ["#737985", "#e4e4e8"],
  Forest: ["#37614b", "#deebd1"],
  Sage: ["#799384", "#faf5dc"],
  Olive: ["#74723e", "#e4dfb0"],
  Pine: ["#214b45", "#bdd8ca"],
  Denim: ["#37557b", "#d6dfef"],
  Sky: ["#6da0c1", "#f5faff"],
  Lagoon: ["#16757e", "#c1eeea"],
  Midnight: ["#243452", "#98aeca"],
  Sand: ["#bd955c", "#f4e5bd"],
  Espresso: ["#694431", "#e1c39b"],
  Cedar: ["#995841", "#f8d7b9"],
  Clay: ["#b5644d", "#ffe3d0"],
  Plum: ["#684463", "#ecd9ef"],
  Lavender: ["#8f81b9", "#f6edff"],
  Rose: ["#b66e80", "#f7dce0"],
  Burgundy: ["#752d43", "#ecd0be"],
  Charcoal: ["#383c42", "#b6bbc1"],
  Graphite: ["#50555a", "#d6dadc"],
  Ink: ["#202124", "#f2f0e7"],
  Moss: ["#525d39", "#d9d7a7"],
};
export const textures = ["Smooth", "Wood", "Metal", "Marble", "Linen"];
export const roles = ["king", "queen", "rook", "bishop", "knight", "pawn"];
export function artwork(set) {
  return Object.hasOwn(designs, set) && !["merida", "cburnett"].includes(set)
    ? "url(art/" + set + ".svg)"
    : "none";
}
export function surface(texture) {
  return textures.includes(texture) && texture !== "Smooth"
    ? "url(art/" + texture + ".png)"
    : "none";
}
