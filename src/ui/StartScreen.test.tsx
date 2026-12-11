import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import StartScreen from "./StartScreen";

function renderStart(rememberedAliases?: { X: string; O: string }) {
  const onStart = vi.fn();
  const user = userEvent.setup();
  render(<StartScreen rememberedAliases={rememberedAliases} onStart={onStart} />);

  const inputX = screen.getByLabelText("Player 1 (X)") as HTMLInputElement;
  const inputO = screen.getByLabelText("Player 2 (O)") as HTMLInputElement;
  const startButton = screen.getByRole("button", { name: "Start match" }) as HTMLButtonElement;

  return { onStart, user, inputX, inputO, startButton };
}

describe("StartScreen alias validation", () => {
  it("starts disabled and rejects an empty alias", async () => {
    const { user, inputX, startButton } = renderStart();

    expect(startButton.disabled).toBe(true);

    await user.type(inputX, "Alice");
    await user.clear(inputX);

    expect(startButton.disabled).toBe(true);
    expect(screen.getByText("Enter an alias.")).toBeTruthy();
  });

  it("rejects an alias longer than 16 characters", async () => {
    const { user, inputX, inputO, startButton } = renderStart();

    await user.type(inputX, "a".repeat(17));
    await user.type(inputO, "Bob");

    expect(startButton.disabled).toBe(true);
    expect(screen.getByText("Use 16 characters or fewer.")).toBeTruthy();
  });

  it("rejects an apostrophe and other illegal characters", async () => {
    const { user, inputX, inputO, startButton } = renderStart();

    await user.type(inputX, "O'Brien");
    await user.type(inputO, "Bob");

    expect(startButton.disabled).toBe(true);
    expect(screen.getByText(/letters, digits, spaces, hyphens and underscores/i)).toBeTruthy();
  });

  it("rejects aliases that match case-insensitively", async () => {
    const { user, inputX, inputO, startButton } = renderStart();

    await user.type(inputX, "Alice");
    await user.type(inputO, "alice");

    expect(startButton.disabled).toBe(true);
    expect(screen.getByText("Use two different aliases.")).toBeTruthy();
  });

  it("accepts a valid pair, trims it and passes both names to the match", async () => {
    const { user, inputX, inputO, startButton, onStart } = renderStart();

    await user.type(inputX, "  Alice  ");
    await user.type(inputO, "Bob");

    expect(startButton.disabled).toBe(false);
    await user.click(startButton);

    expect(onStart).toHaveBeenCalledTimes(1);
    expect(onStart).toHaveBeenCalledWith("Alice", "Bob", "classic");
  });

  it("defaults to Classic and passes the selected Ultimate mode with the aliases", async () => {
    const { user, inputX, inputO, startButton, onStart } = renderStart();
    const classic = screen.getByRole("radio", { name: /classic/i }) as HTMLInputElement;
    const ultimate = screen.getByRole("radio", { name: /ultimate/i }) as HTMLInputElement;

    expect(classic.checked).toBe(true);
    expect(ultimate.checked).toBe(false);

    await user.click(ultimate);
    await user.type(inputX, "Alice");
    await user.type(inputO, "Bob");
    await user.click(startButton);

    expect(onStart).toHaveBeenCalledWith("Alice", "Bob", "ultimate");
  });

  it("accepts Unicode letters", async () => {
    const { user, inputX, inputO, startButton } = renderStart();

    await user.type(inputX, "Élodie");
    await user.type(inputO, "Jörg_2");

    expect(startButton.disabled).toBe(false);
  });

  it("starts solo with one human alias and supports the computer starting first", async () => {
    const onStart = vi.fn();
    const user = userEvent.setup();
    render(<StartScreen rememberedAliases={{ X: "Alice", O: "Bob" }} onStart={onStart} />);

    await user.click(screen.getByRole("radio", { name: /play solo/i }));
    expect(screen.getByLabelText("Your alias")).toBeTruthy();
    expect(screen.queryByLabelText("Player 1 (X)")).toBeNull();
    expect(screen.queryByLabelText("Player 2 (O)")).toBeNull();
    expect(
      (screen.getByRole("button", { name: "Start solo game" }) as HTMLButtonElement).disabled,
    ).toBe(true);

    await user.type(screen.getByLabelText("Your alias"), "Casey");
    await user.click(screen.getByRole("radio", { name: /computer starts as x/i }));
    await user.click(screen.getByRole("radio", { name: /ultimate/i }));
    await user.click(screen.getByRole("button", { name: "Start solo game" }));

    expect(onStart).toHaveBeenCalledWith("Computer", "Casey", "ultimate", { humanMark: "O" });
  });
});

describe("StartScreen remembered aliases", () => {
  it("prefills both slots from props", () => {
    const { inputX, inputO, startButton } = renderStart({ X: "Alice", O: "Bob" });

    expect(inputX.value).toBe("Alice");
    expect(inputO.value).toBe("Bob");
    expect(startButton.disabled).toBe(false);
  });

  it("swaps the two slots without rewriting either spelling", async () => {
    const { user, inputX, inputO } = renderStart({ X: "Alice", O: "Bob" });

    await user.click(screen.getByRole("button", { name: "Swap players" }));

    expect(inputX.value).toBe("Bob");
    expect(inputO.value).toBe("Alice");
  });
});
