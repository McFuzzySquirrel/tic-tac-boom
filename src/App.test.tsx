import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";

import App from "./App";

describe("App", () => {
  it("renders the product title", () => {
    render(<App />);

    const title = screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" });

    expect(title.textContent).toBe("Tic Tac Boom");
  });

  it("switches from the start screen to the match and back with names prefilled", async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.type(screen.getByLabelText("Player 1 (X)"), "Alice");
    await user.type(screen.getByLabelText("Player 2 (O)"), "Bob");
    await user.click(screen.getByRole("button", { name: "Start match" }));

    expect(screen.getByRole("button", { name: "Quit match" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("Alice");
    expect(screen.getByRole("status").textContent).toContain("(X)");

    await user.click(screen.getByRole("button", { name: "Quit match" }));
    await user.click(screen.getByRole("button", { name: "Quit" }));

    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();
    expect((screen.getByLabelText("Player 1 (X)") as HTMLInputElement).value).toBe("Alice");
    expect((screen.getByLabelText("Player 2 (O)") as HTMLInputElement).value).toBe("Bob");
    expect(
      (screen.getByRole("button", { name: "Start match" }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });
});
