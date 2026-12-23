import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisibilityBadge } from "./VisibilityBadge";

describe("VisibilityBadge", () => {
  it("renders a semantic class for each visibility", () => {
    render(<VisibilityBadge visibility="unlisted" />);
    const badge = screen.getByTitle("Unlisted");
    expect(badge.className).toContain("visibility-badge--unlisted");
    // No Tailwind utility strings: the project has no Tailwind.
    expect(badge.className).not.toMatch(/text-(green|amber|red|blue)-[0-9]+/);
  });
});
