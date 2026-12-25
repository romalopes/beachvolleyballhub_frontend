import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import PlayingScheduleForm from "./PlayingScheduleForm";
import type { PlayingScheduleSummary } from "../../api";

const created: PlayingScheduleSummary = {
  id: 1,
  title: "Tuesday night",
  description: null,
  status: "open",
  status_label: "Open",
  owner_type: "group",
  owner: null,
  starts_on: "2026-01-05",
  open_until_date: null,
  timezone: "UTC",
  slot_minutes: 60,
  window: { starts: "07:00", ends: "23:00" },
  max_participants: null,
  participants_count: 0,
  is_full: false,
  can_edit: true,
  is_participant: false,
  created_by: { account_id: 1, name: "Creator" },
  created_at: "",
  updated_at: "",
};

describe("PlayingScheduleForm", () => {
  it("submits the grid settings including an optional participant cap", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(created);
    const onCreated = vi.fn();
    render(<PlayingScheduleForm ownerLabel="this group" submitting={false} error={null} onCreate={onCreate} onCreated={onCreated} />);

    await user.type(screen.getByLabelText(/title/i), "Tuesday night");
    await user.selectOptions(screen.getByLabelText(/slot length/i), "30");
    await user.type(screen.getByLabelText(/max participants/i), "12");
    await user.click(screen.getByRole("button", { name: /create schedule/i }));

    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: "Tuesday night",
        slot_minutes: 30,
        window_starts_at: "07:00",
        window_ends_at: "23:00",
        max_participants: 12,
      }),
    );
    expect(onCreated).toHaveBeenCalledWith(created);
  });

  it("sends a null cap when the field is left blank (unlimited)", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(created);
    render(<PlayingScheduleForm ownerLabel="this group" submitting={false} error={null} onCreate={onCreate} onCreated={vi.fn()} />);

    await user.type(screen.getByLabelText(/title/i), "Open run");
    await user.click(screen.getByRole("button", { name: /create schedule/i }));

    expect(onCreate).toHaveBeenCalledWith(expect.objectContaining({ max_participants: null }));
  });

  it("shows the API's validation errors", () => {
    render(
      <PlayingScheduleForm
        ownerLabel="this group"
        submitting={false}
        error="Title can't be blank"
        onCreate={vi.fn()}
        onCreated={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Title can't be blank");
  });
});
