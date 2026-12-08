import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import App from "../App";
import BoardPreview from "./BoardPreview";

afterEach(() => {
  cleanup();
  window.history.replaceState({}, "", "/");
});

describe("BoardPreview", () => {
  it("renders one board with nine squares", () => {
    render(<BoardPreview />);

    expect(screen.getByRole("main")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Board preview" })).toBeTruthy();
    expect(
      screen.getAllByRole("button", { name: /^Square \d+,/ }).length,
    ).toBe(9);
    expect(document.querySelectorAll(".board__square")).toHaveLength(9);
  });

  it("renders chunky X and O marks", () => {
    const { container } = render(<BoardPreview />);

    expect(container.querySelectorAll(".mark--x").length).toBeGreaterThan(0);
    expect(container.querySelectorAll(".mark--o").length).toBeGreaterThan(0);
    expect(container.querySelector(".mark--x .mark__outline")).not.toBeNull();
    expect(container.querySelector(".mark--o .mark__outline")).not.toBeNull();
  });

  it("shows a bomb mid-fuse with a fuse and spark", () => {
    const { container } = render(<BoardPreview />);

    expect(container.querySelector('[data-bomb="mid-fuse"]')).not.toBeNull();
    expect(container.querySelector(".bomb__fuse")).not.toBeNull();
    expect(container.querySelector(".bomb__spark")).not.toBeNull();
    expect(screen.getByRole("button", { name: "Square 5, bomb mid-fuse" })).toBeTruthy();
  });

  it("shows a fizzle puff with a visible FIZZLE label", () => {
    const { container } = render(<BoardPreview />);

    expect(container.querySelector('[data-fizzle="puff"]')).not.toBeNull();
    expect(container.querySelector(".fizzle__puff")).not.toBeNull();
    expect(screen.getByText("FIZZLE")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Square 6, fizzle puff" })).toBeTruthy();
  });
});

describe("Board preview route", () => {
  it("renders the preview when the URL carries ?preview=board", () => {
    window.history.replaceState({}, "", "/?preview=board");

    render(<App />);

    expect(screen.getByRole("heading", { level: 1, name: "Board preview" })).toBeTruthy();
    expect(screen.queryByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeNull();
  });

  it("renders the game without the preview flag or with another flag", () => {
    const { unmount } = render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();
    unmount();

    window.history.replaceState({}, "", "/?preview=leaderboard");
    render(<App />);
    expect(screen.getByRole("heading", { level: 1, name: "Tic Tac Boom" })).toBeTruthy();
  });
});
