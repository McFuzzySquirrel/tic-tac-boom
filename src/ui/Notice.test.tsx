import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import Notice from "./Notice";

describe("Notice", () => {
  it("announces the message politely without a dialog role", () => {
    render(<Notice message="Records are not being saved." onDismiss={() => undefined} />);

    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("Records are not being saved.");
    expect(notice.getAttribute("aria-live")).toBe("polite");
    expect(notice.getAttribute("aria-atomic")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("calls onDismiss from the Dismiss button and never takes focus on its own", async () => {
    const user = userEvent.setup();
    const onDismiss = vi.fn();
    render(<Notice message="Records are not being saved." onDismiss={onDismiss} />);

    expect(document.activeElement).toBe(document.body);

    await user.click(screen.getByRole("button", { name: "Dismiss" }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
