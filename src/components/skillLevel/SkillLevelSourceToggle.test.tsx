import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import SkillLevelSourceToggle from "./SkillLevelSourceToggle";

describe("SkillLevelSourceToggle (IDENTITY-270)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("reflects the persisted value and persists a change through onToggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn().mockResolvedValue(undefined);
    render(
      <SkillLevelSourceToggle
        sourceType="AssessmentSession"
        sourceId={7}
        sourceName="Autumn screening"
        eligible={false}
        onToggle={onToggle}
      />,
    );

    const checkbox = screen.getByTestId("skill-level-eligible-assessmentsession-7");
    expect(checkbox).not.toBeChecked();
    expect(screen.getByText(/does not calculate anything now/i)).toBeInTheDocument();

    await user.click(checkbox);
    expect(onToggle).toHaveBeenCalledWith(true);
  });

  it("reverts to the persisted value and reports a failed toggle", async () => {
    const user = userEvent.setup();
    const onToggle = vi.fn().mockRejectedValue(new Error("Only draft sessions can be modified"));
    render(
      <SkillLevelSourceToggle
        sourceType="RankingConsolidation"
        sourceId={3}
        sourceName="Autumn club ranking"
        eligible={false}
        onToggle={onToggle}
      />,
    );

    const checkbox = screen.getByTestId("skill-level-eligible-rankingconsolidation-3");
    await user.click(checkbox);

    expect(await screen.findByText("Only draft sessions can be modified")).toBeInTheDocument();
    // Controlled by the persisted prop: still unchecked after the failed save.
    expect(checkbox).not.toBeChecked();
  });

  it("is disabled with a reason when the viewer may not change eligibility", () => {
    render(
      <SkillLevelSourceToggle
        sourceType="AssessmentSession"
        sourceId={7}
        sourceName="Autumn screening"
        eligible={true}
        onToggle={vi.fn()}
        disabled
        disabledReason="Only the session's coach or a curator/admin can change this."
      />,
    );

    const checkbox = screen.getByTestId("skill-level-eligible-assessmentsession-7");
    expect(checkbox).toBeChecked();
    expect(checkbox).toBeDisabled();
    expect(
      screen.getByText("Only the session's coach or a curator/admin can change this."),
    ).toBeInTheDocument();
  });
});
