import { describe, expect, it } from "vitest";
import { describeAvailabilityLoadError } from "./PlayingAvailabilityPage";

describe("describeAvailabilityLoadError", () => {
  it("explains a 404 as missing access instead of showing 'Not found'", () => {
    const notFound = Object.assign(new Error("Not found"), { status: 404 });

    expect(describeAvailabilityLoadError(notFound, "organisation")).toBe(
      "You don't have access to this organisation's availability.",
    );
    expect(describeAvailabilityLoadError(notFound, "group")).toBe(
      "You don't have access to this group's availability.",
    );
  });

  it("keeps the API message for other failures", () => {
    const serverError = Object.assign(new Error("Boom"), { status: 500 });

    expect(describeAvailabilityLoadError(serverError, "organisation")).toBe("Boom");
  });

  it("falls back to a generic message for unknown failures", () => {
    expect(describeAvailabilityLoadError(null, "organisation")).toBe(
      "Could not load schedules.",
    );
  });
});
