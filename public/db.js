export const values = async () => window.desktop.games(),
  setMany = async (rows) => {
    if (!window.desktop.write(rows)) throw Error("Could not save games");
  },
  set = (id, x) => setMany([[id, x]]);
