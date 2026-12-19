import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type PeopleAccountSummary, type PeopleSearchResponse } from "../api";
import People from "./People";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    api: {
      ...actual.api,
      searchPeople: vi.fn(),
    },
  };
});

const mockedApi = vi.mocked(api, true);

const account = (overrides: Partial<PeopleAccountSummary> & { id: number }): PeopleAccountSummary => ({
  slug: `player-${overrides.id}`,
  display_name: `Player ${overrides.id}`,
  avatar_url: null,
  roles: ["player"],
  location: null,
  ...overrides,
  id: overrides.id,
});

const response = (
  data: PeopleAccountSummary[],
  overrides: Partial<PeopleSearchResponse["meta"]> = {},
): PeopleSearchResponse => ({
  data,
  meta: {
    page: 1,
    per_page: 20,
    total: data.length,
    total_pages: data.length === 0 ? 0 : 1,
    ...overrides,
  },
});

const renderPeople = (initialEntry = "/people") =>
  render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <People />
    </MemoryRouter>,
  );

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("People", () => {
  it("loads discovery accounts on mount when there is no search query", async () => {
    mockedApi.searchPeople.mockResolvedValue(
      response([account({ id: 1 }), account({ id: 2 })]),
    );

    renderPeople();

    expect(await screen.findByText("Player 1")).toBeInTheDocument();
    expect(screen.getByText("Player 2")).toBeInTheDocument();
    expect(mockedApi.searchPeople).toHaveBeenCalledWith(
      expect.objectContaining({ q: "", role: "all", page: 1, per_page: 20 }),
    );
  });

  it("shows pagination when there are multiple pages", async () => {
    mockedApi.searchPeople.mockResolvedValue(
      response([account({ id: 1 })], {
        page: 1,
        total: 25,
        total_pages: 2,
      }),
    );

    renderPeople();

    expect(await screen.findByText(/Page 1 of 2/)).toBeInTheDocument();

    mockedApi.searchPeople.mockResolvedValueOnce(
      response([account({ id: 2 })], {
        page: 2,
        total: 25,
        total_pages: 2,
      }),
    );
    await userEvent.click(screen.getByRole("button", { name: /Next/ }));

    await waitFor(() =>
      expect(mockedApi.searchPeople).toHaveBeenLastCalledWith(
        expect.objectContaining({ page: 2 }),
      ),
    );
  });

  it("searches by name once the user types at least two characters", async () => {
    mockedApi.searchPeople.mockResolvedValue(response([account({ id: 1 })]));
    renderPeople();
    await screen.findByText("Player 1");

    mockedApi.searchPeople.mockResolvedValueOnce(
      response([account({ id: 3, display_name: "Kasia Sobiesiak" })]),
    );
    await userEvent.type(
      screen.getByRole("searchbox", { name: "Search people" }),
      "Ka",
    );

    expect(await screen.findByText("Kasia Sobiesiak")).toBeInTheDocument();
    await waitFor(() =>
      expect(mockedApi.searchPeople).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: "Ka", page: 1 }),
      ),
    );
  });
});
