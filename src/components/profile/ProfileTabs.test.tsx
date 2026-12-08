import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ProfileTabs } from "./ProfileTabs";

const tabs = [
  { key: "profile", label: "Profile", available: true },
  { key: "player", label: "Player", available: true },
  { key: "coach", label: "Coach", available: true },
];

describe("ProfileTabs", () => {
  it("supports arrow, Home and End keyboard navigation", () => {
    const onSetTab = vi.fn();
    render(<ProfileTabs tabs={tabs} activeTab="profile" onSetTab={onSetTab} />);
    const profileTab = screen.getByRole("tab", { name: "Profile" });
    fireEvent.keyDown(profileTab, { key: "ArrowRight" });
    expect(onSetTab).toHaveBeenLastCalledWith("player");
    fireEvent.keyDown(profileTab, { key: "End" });
    expect(onSetTab).toHaveBeenLastCalledWith("coach");
    fireEvent.keyDown(profileTab, { key: "Home" });
    expect(onSetTab).toHaveBeenLastCalledWith("profile");
  });

  it("uses one tablist and exposes the selected tab", () => {
    render(<ProfileTabs tabs={tabs} activeTab="player" onSetTab={vi.fn()} />);
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(screen.getByRole("tab", { name: "Player" })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: "Profile" })).toHaveAttribute("tabindex", "-1");
  });
});
