import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import App from "./App";

describe("App", () => {
  it("renders the product title", () => {
    render(<App />);

    const title = screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" });

    expect(title.textContent).toBe("Tic Tac Boom");
  });
});
