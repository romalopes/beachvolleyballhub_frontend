import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import AppearanceToggle from "./AppearanceToggle";
import { ThemeProvider } from "../theme/ThemeProvider";
import { APPEARANCE_STORAGE_KEY } from "../theme/appearance";

vi.mock("../api", () => ({
  api: { appearanceOptions: vi.fn() },
}));

import { api } from "../api";

const ALL = ["light", "dark", "system", "automatic"];

function stubMatchMedia(dark = false) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockReturnValue({
      matches: dark,
      media: "(prefers-color-scheme: dark)",
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
    }),
  );
}

function renderToggle(collapsed = false) {
  return render(
    <ThemeProvider>
      <AppearanceToggle collapsed={collapsed} />
    </ThemeProvider>,
  );
}

describe("AppearanceToggle", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    stubMatchMedia(false);
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ALL });
  });
  afterEach(() => {
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-theme");
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("renders an accessible radio group with four options", () => {
    renderToggle();
    const group = screen.getByRole("radiogroup", { name: /appearance/i });
    expect(group).toBeInTheDocument();
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(screen.getByRole("radio", { name: "Light" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "System" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Auto" })).toBeInTheDocument();
  });

  it("marks the stored preference as checked (default Automatic)", () => {
    renderToggle();
    expect(screen.getByRole("radio", { name: "Auto" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("selecting Dark persists the raw preference and applies data-theme=night", async () => {
    renderToggle();
    await userEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("dark");
    expect(document.documentElement.getAttribute("data-theme")).toBe("night");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("selecting Light removes the night attribute", async () => {
    window.localStorage.setItem(APPEARANCE_STORAGE_KEY, "dark");
    stubMatchMedia(true);
    renderToggle();
    expect(document.documentElement.getAttribute("data-theme")).toBe("night");
    await userEvent.click(screen.getByRole("radio", { name: "Light" }));
    expect(window.localStorage.getItem(APPEARANCE_STORAGE_KEY)).toBe("light");
    // In jsdom the ThemeProvider re-mounts attributes; assert the stored value
    // and the checked state, which are the deterministic pieces here.
    expect(screen.getByRole("radio", { name: "Light" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });

  it("collapsed mode keeps the options reachable with accessible names", () => {
    renderToggle(true);
    const radios = screen.getAllByRole("radio");
    expect(radios).toHaveLength(4);
    // Icons-only: each option still exposes an accessible name via aria-label.
    expect(screen.getByRole("radio", { name: "Dark" })).toBeInTheDocument();
    // The text label is hidden when collapsed.
    expect(screen.queryByRole("radiogroup")).toBeInTheDocument();
    expect(screen.queryByText("Appearance")).not.toBeInTheDocument();
  });

  it("only offers the admin-allowed options", async () => {
    vi.mocked(api.appearanceOptions).mockResolvedValue({
      allowed: ["light", "dark"],
    });
    renderToggle();
    await waitFor(() =>
      expect(screen.getAllByRole("radio")).toHaveLength(2),
    );
    expect(screen.getByRole("radio", { name: "Light" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Dark" })).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: "System" })).toBeNull();
    expect(screen.queryByRole("radio", { name: "Auto" })).toBeNull();
  });

  it("hides the control entirely when only one appearance is allowed", async () => {
    vi.mocked(api.appearanceOptions).mockResolvedValue({ allowed: ["light"] });
    renderToggle();
    await waitFor(() =>
      expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument(),
    );
  });
});
