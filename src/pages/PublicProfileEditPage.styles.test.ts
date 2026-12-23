/**
 * Guards the public-profile editor's tab strip: it was entirely hard-coded
 * light hex (#fff panels, #e2e8f0 borders, #64748b text) which rendered as a
 * white island on the dark Night background. Everything must go through the
 * semantic tokens now — and the strip's visual language is shared with the
 * public-profile page tabs in App.css ("Unified section tab strip").
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const css = readFileSync(
  resolve(process.cwd(), "src/pages/PublicProfileEditPage.css"),
  "utf8",
);
const appCss = readFileSync(resolve(process.cwd(), "src/App.css"), "utf8");

describe("PublicProfileEditPage.css — token usage", () => {
  it("contains no hard-coded light hex values", () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("keeps only panel + focus behaviour (strip visuals live in App.css)", () => {
    // The strip must not be re-styled here: a second visual language for tabs
    // is exactly the divergence this unification removed.
    expect(css).not.toMatch(/\.modal-tab\s*\{/);
    expect(css).not.toMatch(/\.modal-tab\.active/);
    expect(css).not.toMatch(/html\[data-theme="night"\] \.modal-tab/);
    // The panel stays local with semantic surfaces.
    expect(css).toMatch(/background:\s*var\(--bg-secondary\)/);
    expect(css).toMatch(/border:\s*2px solid var\(--border-light\)/);
  });

  it("shares the unified tab-strip language with the public-profile page", () => {
    const sharedStrip = appCss.slice(
      appCss.indexOf("Unified section tab strip"),
      appCss.indexOf(".profile-lightbox button:focus-visible"),
    );
    // Strip + tab rules must cover both components.
    expect(sharedStrip).toMatch(/\.public-profile-tabs__list,\s*\n\.modal-tabs/);
    expect(sharedStrip).toMatch(/\.public-profile-tabs button,\s*\n\.modal-tab/);
    // Accent indicator, theme-aware hairline, inset focus ring.
    expect(sharedStrip).toMatch(/border-bottom:\s*2px solid var\(--border-light\)/);
    expect(sharedStrip).toMatch(/border-bottom-color:\s*var\(--accent\)/);
    expect(sharedStrip).toMatch(/outline:\s*2px solid var\(--focus-ring\)/);
  });
});

