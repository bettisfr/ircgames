const lines = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

function result(board) {
  const winner = lines.find(([a, b, c]) => board[a] === board[b] &&
    board[a] === board[c] && board[a] !== ".");
  if (winner) return board[winner[0]] === "X" ? 0 : 1;
  return board.includes(".") ? null : "draw";
}

export const tris = {
  title: "Tris",
  modes: { duel: { label: "1vs1", seats: 2 } },
  initial: () => ".........",
  validState: board => typeof board === "string" && /^[XO.]{9}$/.test(board),
  view: board => board,
  action(board, seat, cell) {
    const turn = board.replaceAll(".", "").length % 2;
    if (result(board) !== null || seat !== turn || !Number.isInteger(cell)
        || board[cell] !== ".") return null;
    return board.slice(0, cell) + "XO"[seat] + board.slice(cell + 1);
  },
  render(board, seat, play, element) {
    const outcome = result(board);
    const turn = board.replaceAll(".", "").length % 2;
    const message = outcome === "draw" ? "Pareggio" : outcome !== null
      ? `Ha vinto ${"XO"[outcome]}`
      : turn === seat ? `Tocca a te (${"XO"[seat]})` : `Tocca a ${"XO"[turn]}`;
    const status = element("p", message);
    status.setAttribute("role", "status");
    const grid = element("div", "", "board");
    grid.setAttribute("aria-label", "Griglia del Tris");
    [...board].forEach((mark, index) => {
      const cell = element("button", mark === "." ? "" : mark, "cell");
      cell.dataset.mark = mark;
      cell.setAttribute("aria-label", `Casella ${index + 1}${mark === "." ? "" : `, ${mark}`}`);
      cell.disabled = outcome !== null || turn !== seat || mark !== ".";
      cell.onclick = () => play(index);
      grid.append(cell);
    });
    return [status, grid];
  },
};
