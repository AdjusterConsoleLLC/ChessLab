export function promote(board, side, to, orientation, choose) {
  const menu = document.createElement("dialog");
  menu.className = "promotion cg-wrap";
  menu.setAttribute("aria-label", "Promote pawn");
  const col = to.charCodeAt(0) - 97,
    white = orientation === "white";
  const down = to[1] === (white ? "8" : "1");
  menu.classList.toggle("up", !down);
  const place = () => {
    const rect = (
        board.querySelector("cg-board") || board
      ).getBoundingClientRect(),
      unit = rect.width / 8;
    const size = Math.min(unit, window.innerHeight / 4);
    menu.style.setProperty("--unit", size + "px");
    menu.style.left =
      rect.left + (white ? col : 7 - col) * unit + (unit - size) / 2 + "px";
    menu.style.top =
      Math.max(
        0,
        Math.min(
          window.innerHeight - 4 * size,
          down ? rect.top : rect.bottom - 4 * size,
        ),
      ) + "px";
  };
  ["Queen", "Rook", "Bishop", "Knight"].forEach((name, i) => {
    const button = document.createElement("button");
    button.title = name;
    button.setAttribute("aria-label", name);
    button.innerHTML =
      '<piece class="' +
      side +
      " " +
      name.toLowerCase() +
      '"></piece><span>' +
      name +
      "</span>";
    button.onclick = () => {
      menu.close();
      choose("qrbn"[i]);
    };
    menu.append(button);
  });
  menu.onclick = (e) => {
    if (e.target === menu) menu.close();
  };
  menu.onkeydown = (e) => {
    let key = e.key.toLowerCase();
    const index = "qrbn".indexOf(key);
    if (key.length === 1 && index >= 0) menu.children[index].click();
    if (["ArrowDown", "ArrowUp"].includes(e.key)) {
      e.preventDefault();
      e.stopPropagation();
      const from = Array.from(menu.children).indexOf(document.activeElement);
      menu.children[
        (from + (down === (e.key === "ArrowDown") ? 1 : 3)) % 4
      ].focus();
    }
  };
  menu.onclose = () => {
    window.removeEventListener("resize", place);
    menu.remove();
  };
  document.body.append(menu);
  menu.showModal();
  window.addEventListener("resize", place);
  place();
}
