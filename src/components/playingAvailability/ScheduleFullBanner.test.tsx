import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import ScheduleFullBanner from "./ScheduleFullBanner";

describe("ScheduleFullBanner", () => {
  it("is hidden while the schedule still has room", () => {
    render(<ScheduleFullBanner participantsCount={2} maxParticipants={5} isParticipant={false} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("is hidden when no cap is configured", () => {
    render(<ScheduleFullBanner participantsCount={9} maxParticipants={0} isParticipant={false} />);
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("explains the full state to someone who is not a participant", () => {
    render(<ScheduleFullBanner participantsCount={8} maxParticipants={8} isParticipant={false} />);
    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent(/schedule is full \(8 \/ 8 participants\)/i);
    expect(banner).toHaveTextContent(/when someone withdraws or the organiser raises the limit/i);
  });

  it("tells existing participants they can keep editing", () => {
    render(<ScheduleFullBanner participantsCount={8} maxParticipants={8} isParticipant={true} />);
    expect(screen.getByRole("status")).toHaveTextContent(/you are already in/i);
  });
});
