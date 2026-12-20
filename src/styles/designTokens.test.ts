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
});
