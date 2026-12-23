import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(resolve(process.cwd(), "src/index.css"), "utf8");

function rootBlock(source: string): string {
  const match = source.match(/:root\s*\{([\s\S]*?)\}/);
  if (!match) throw new Error("Could not find :root block in index.css");
  return match[1];
}

function nightBlock(source: string): string {
  const match = source.match(/html\[data-theme="night"\]\s*\{([\s\S]*?)\}/);
  if (!match) throw new Error("Could not find html[data-theme=\"night\"] block");
  return match[1];
}

function declaredVars(block: string): Set<string> {
  return new Set(Array.from(block.matchAll(/(--[a-z0-9-]+)\s*:/gi)).map((m) => m[1]));
}

describe("Phase 3 — Ocean Performance design tokens", () => {
  it("defines the Day and Night primitive scales in :root", () => {
    const root = declaredVars(rootBlock(css));
    expect(root).toContain("--sand-50");
    expect(root).toContain("--sand-900");
    expect(root).toContain("--ocean-50");
    expect(root).toContain("--ocean-950");
  });

  it("defines the semantic Day tokens in :root", () => {
    const root = declaredVars(rootBlock(css));
    for (const token of [
      "--bg-primary",
      "--bg-secondary",
      "--bg-tertiary",
      "--bg-card",
      "--text-primary",
      "--text-secondary",
      "--text-muted",
      "--border",
      "--border-light",
      "--border-dark",
    ]) {
      expect(root).toContain(token);
    }
  });

  it("overrides semantic tokens for the Night theme", () => {
    const night = declaredVars(nightBlock(css));
    for (const token of [
      "--bg-primary",
      "--bg-secondary",
      "--bg-tertiary",
      "--bg-card",
      "--text-primary",
      "--text-secondary",
      "--text-muted",
      "--border",
      "--border-light",
      "--border-dark",
    ]) {
      expect(night).toContain(token);
    }
  });

  it("keeps the Day semantic layer as the :root default", () => {
    const rootBlockText = rootBlock(css);
    expect(rootBlockText).toMatch(/--bg-primary:\s*var\(--sand-50\)/);
    expect(rootBlockText).toMatch(/--text-primary:\s*var\(--charcoal\)/);
  });

  it("never references an undefined custom property within the theme blocks", () => {
    const allDefined = new Set([
      ...declaredVars(rootBlock(css)),
    ]);
    for (const block of [rootBlock(css), nightBlock(css)]) {
      const refs = Array.from(block.matchAll(/var\((--[a-z0-9-]+)\)/gi)).map((m) => m[1]);
      for (const ref of refs) {
        expect(allDefined).toContain(ref);
      }
    }
  });

  it("keeps the shared layout contracts unchanged", () => {
    const rootBlockText = rootBlock(css);
    expect(rootBlockText).toMatch(/--sidebar-width:\s*280px/);
    expect(rootBlockText).toMatch(/--sidebar-collapsed-width:\s*76px/);
    expect(rootBlockText).toMatch(/--header-height:\s*72px/);
  });

  it("defines legacy aliases for pre-theme sections in both themes", () => {
    // Regression guard: the install prompt, offline page and membership error
    // styles reference the pre-design-system token names (--primary, --text,
    // --surface, --danger, ...). Without these aliases they render with
    // transparent backgrounds and unreadable text.
    const root = declaredVars(rootBlock(css));
    for (const token of [
      "--primary",
      "--primary-dark",
      "--text",
      "--background",
      "--surface",
      "--surface-active",
      "--danger",
    ]) {
      expect(root).toContain(token);
    }
    // Danger text needs a lighter shade on dark surfaces.
    expect(declaredVars(nightBlock(css))).toContain("--danger");
  });

  it("defines accent and interactive-state tokens in both themes", () => {
    const root = declaredVars(rootBlock(css));
    const night = declaredVars(nightBlock(css));
    for (const token of [
      "--surface-hover",
      "--accent",
      "--accent-strong",
      "--accent-soft",
      "--accent-border",
      "--accent-contrast",
      "--focus-ring",
    ]) {
      expect(root).toContain(token);
      expect(night).toContain(token);
    }
  });

  it("defines difficulty level tokens in both themes", () => {
    const root = declaredVars(rootBlock(css));
    const night = declaredVars(nightBlock(css));
    for (const token of [
      "--difficulty-beginner-bg",
      "--difficulty-beginner-text",
      "--difficulty-intermediate-bg",
      "--difficulty-intermediate-text",
      "--difficulty-advanced-bg",
      "--difficulty-advanced-text",
    ]) {
      expect(root).toContain(token);
      expect(night).toContain(token);
    }
  });

  it("defines the remaining design-spec semantic tokens", () => {
    const root = declaredVars(rootBlock(css));
    for (const token of [
      "--radius-full",
      "--text-on-primary",
      "--border-focus",
      "--border-disabled",
      "--line-height-base",
      "--line-height-heading",
      "--max-width-container",
      "--max-width-page",
      "--gutter-vertical",
      "--gutter-horizontal",
      "--breakpoint-sm",
      "--breakpoint-md",
      "--breakpoint-lg",
      "--breakpoint-xl",
      "--control-height",
      "--touch-target-min",
      "--z-index-base",
      "--z-index-overlay",
      "--z-index-modal",
    ]) {
      expect(root).toContain(token);
    }
    // Accent-linked tokens also have a Night variant.
    expect(declaredVars(nightBlock(css))).toContain("--text-on-primary");
    expect(declaredVars(nightBlock(css))).toContain("--border-focus");
  });

  it("uses a deep-navy Night palette, never teal/green", () => {
    // Regression guard: the first ocean ramp was teal/cyan (#00838F etc.),
    // which read as dark green and made the sidebar a bright teal surface.
    const hexes = Object.fromEntries(
      Array.from(css.matchAll(/--ocean-(\d+):\s*(#[0-9A-Fa-f]{6})/g)).map(
        (m) => [`ocean-${m[1]}`, m[2]],
      ),
    );
    // Documented deep-navy palette.
    expect(hexes["ocean-950"]).toBe("#0D1B33");
    expect(hexes["ocean-900"]).toBe("#16294A");
    expect(hexes["ocean-800"]).toBe("#1F3A63");
    // Blue channel must dominate green in the dark end of the ramp (navy,
    // not teal/cyan where green ≈ blue).
    for (const key of ["ocean-700", "ocean-800", "ocean-900", "ocean-950"]) {
      const [, g, b] = [1, 3, 5].map((i) =>
        parseInt(hexes[key].slice(i, i + 2), 16),
      );
      expect(b).toBeGreaterThan(g);
      expect(g).toBeLessThan(80);
    }
  });

  it("maps Night surfaces to raised navy, not bright teal", () => {
    const night = nightBlock(css);
    expect(night).toMatch(/--bg-secondary:\s*var\(--ocean-900\)/);
    expect(night).toMatch(/--bg-primary:\s*var\(--ocean-950\)/);
    // Sidebar text must be light blue-grey, not mid-gray on a coloured surface.
    expect(night).toMatch(/--text-secondary:\s*var\(--slate-300\)/);
  });
});
