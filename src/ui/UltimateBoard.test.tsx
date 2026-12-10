import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { createUltimateBoard } from "../game/ultimate-board";
import UltimateBoard from "./UltimateBoard";

describe("UltimateBoard", () => {
  it("shows all nine open mini-boards and forwards the player's choice", async () => {
    const user = userEvent.setup();
    const onChooseMiniBoard = vi.fn();
    render(
      <UltimateBoard
        state={createUltimateBoard()}
        activeMark="X"
        selectedMiniBoard={null}
        canChooseMiniBoard
        onChooseMiniBoard={onChooseMiniBoard}
        onPlace={vi.fn()}
      />,
    );

    expect(screen.getAllByRole("button", { name: /Mini-board \d+, open/i })).toHaveLength(9);
    await user.click(screen.getByRole("button", { name: "Mini-board 5, open" }));

    expect(onChooseMiniBoard).toHaveBeenCalledWith(4);
    expect(screen.getByText("Choose an open mini-board to focus it for play.")).toBeTruthy();
  });

  it("shows a focused 3x3 surface when the parent selects an open mini-board", () => {
    render(
      <UltimateBoard
        state={createUltimateBoard()}
        activeMark="O"
        selectedMiniBoard={4}
        canChooseMiniBoard={false}
        onChooseMiniBoard={vi.fn()}
        onPlace={vi.fn()}
      />,
    );

    expect(screen.getByRole("group", { name: "Mini-board 5 placement board" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Square \d+, empty$/i })).toHaveLength(9);
    expect(screen.getByRole("button", { name: "Mini-board 5, open" }).getAttribute("aria-pressed"))
      .toBe("true");
  });

  it("overlays claimed boards while retaining their moves and neutral draws", () => {
    const empty = createUltimateBoard();
    render(
      <UltimateBoard
        state={{
          ...empty,
          miniBoards: [
            ["X", "X", "X", "O", "O", null, null, null, null],
            ["O", "X", "X", "O", "X", null, "O", null, null],
            ["X", "O", "X", "X", "O", "O", "O", "X", "X"],
            ...empty.miniBoards.slice(3),
          ],
          miniBoardResults: ["X", "O", "draw", ...empty.miniBoardResults.slice(3)],
        }}
        activeMark="X"
        selectedMiniBoard={null}
        canChooseMiniBoard
        onChooseMiniBoard={vi.fn()}
        onPlace={vi.fn()}
      />,
    );

    for (const [number, mark] of [[1, "X"], [2, "O"]] as const) {
      const board = screen.getByRole("button", { name: `Mini-board ${number}, claimed by ${mark}` });
      expect(board.hasAttribute("disabled")).toBe(true);
      expect(board.querySelector(`[data-mark-symbol="${mark}"]`)).toBeTruthy();
      const grid = board.querySelector(".ultimate-board__mini-grid");
      expect(grid?.getAttribute("aria-hidden")).toBe("true");
      expect(grid?.querySelectorAll(":scope > span")).toHaveLength(9);
      expect(grid?.textContent).toContain("X");
      expect(grid?.textContent).toContain("O");
    }

    const draw = screen.getByRole("button", { name: "Mini-board 3, closed, draw" });
    expect(draw.textContent).toContain("Draw");
    expect(draw.querySelector("[data-mark-symbol]")).toBeNull();
    expect(screen.getByRole("button", { name: "Mini-board 4, open" })
      .querySelector("[data-mark-symbol]")).toBeNull();
  });
});
