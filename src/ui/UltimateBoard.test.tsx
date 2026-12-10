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
});
