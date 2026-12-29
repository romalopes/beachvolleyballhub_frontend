import { beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiValidationError, describeUploadError, setToken } from "./api";

const TOKEN_KEY = "bvb_api_token";

function mockFetchOnce(response: {
  ok: boolean;
  status: number;
  body?: unknown;
}) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: response.ok,
    status: response.status,
    json: () =>
      response.body === undefined
        ? Promise.reject(new Error("No body"))
        : Promise.resolve(response.body),
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

beforeEach(() => {
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe("setToken", () => {
  it("stores and removes the API token", () => {
    setToken("abc123");
    expect(localStorage.getItem(TOKEN_KEY)).toBe("abc123");
    setToken(null);
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});

describe("auth headers", () => {
  it("sends the bearer token when one is stored", async () => {
    setToken("secret-token");
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.disciplines();
    expect(fetchMock).toHaveBeenCalledOnce();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(
      (init.headers as Record<string, string>)["Authorization"]
    ).toBe("Bearer secret-token");
  });

  it("omits the Authorization header when no token is stored", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.drills();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(
      (init.headers as Record<string, string>)["Authorization"]
    ).toBeUndefined();
  });
});

describe("fetchAPI (GET helpers)", () => {
  it("returns parsed JSON on success", async () => {
    const skills = [{ id: 1, title: "Serve" }];
    mockFetchOnce({ ok: true, status: 200, body: skills });
    await expect(api.skills()).resolves.toEqual(skills);
  });

  it("throws an API Error with the status on failure", async () => {
    mockFetchOnce({ ok: false, status: 404, body: {} });
    await expect(api.drills()).rejects.toThrow("API Error: 404");
  });

  it("fetches an admin user detail by id", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { id: 7 } });
    await api.adminUser(7);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/admin/users/7");
  });

  it("exposes admin create-user validation messages", async () => {
    mockFetchOnce({
      ok: false,
      status: 422,
      body: { errors: ["Email address has already been taken"] },
    });

    await expect(
      api.adminCreateUser({
        email_address: "existing@example.com",
        password: "password123",
      }),
    ).rejects.toMatchObject({
      name: "ApiValidationError",
      message: "Email address has already been taken",
      errors: ["Email address has already been taken"],
    });
  });

  it("lists active organisations for the current user's scheduling seats", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { data: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 1 } },
    });

    await api.organisations(
      "active",
      undefined,
      false,
      true,
      "owner,administrator,coach",
    );

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "/api/v1/organisations?status=active&mine=1&roles=owner%2Cadministrator%2Ccoach",
    );
  });

  it("requests the self-service joinable group catalogue", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { data: [], meta: { page: 1, per_page: 20, total: 0, total_pages: 0 } },
    });

    await api.groups({ status: "active", joinable: true });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/groups?status=active&joinable=1");
  });

  it("requests nearby organisations with exact filters and forwards cancellation", async () => {
    const controller = new AbortController();
    const response = { organisations: [{ id: 7, name: "Coogee Club" }] };
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: response });

    await expect(
      api.nearbyOrganisations(
        { latitude: -33.92, longitude: 151.26, radius_km: 25, limit: 6 },
        controller.signal,
      ),
    ).resolves.toEqual(response);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "/api/v1/organisations/nearby?latitude=-33.92&longitude=151.26&radius_km=25&limit=6",
    );
    expect(init.signal).toBe(controller.signal);
  });
});

describe("weather advisor preference helpers", () => {
  const preference = {
    wind_weight: 40,
    temperature_weight: 20,
    rain_weight: 25,
    uv_weight: 5,
    humidity_weight: 10,
    conditions: {
      temperature: { min_c: 5, ideal_min_c: 17, ideal_max_c: 28, max_c: 40 },
      wind: { ideal_max_kph: 10, comfortable_max_kph: 20, high_kph: 40 },
      rain: { preferred_max_percent: 20, comfortable_max_percent: 40, high_percent: 80 },
      uv: { preferred_max: 3, comfortable_max: 6, high: 10 },
      humidity: { preferred_max_percent: 60, comfortable_max_percent: 70, high_percent: 90 },
    },
    wind_direction_preferences: {
      N: "neutral", NE: "neutral", E: "neutral", SE: "neutral",
      S: "neutral", SW: "neutral", W: "neutral", NW: "neutral",
    },
  } as const;

  it("gets the authenticated preference", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: preference });
    await expect(api.weatherAdvisorPreference()).resolves.toEqual(preference);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/weather_advisor_preference");
  });

  it("patches all five weights in the expected envelope", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: preference });
    await api.updateWeatherAdvisorPreference(preference);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/weather_advisor_preference");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      weather_advisor_preference: preference,
    });
  });

  it("deletes the override to reset defaults", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: preference });
    await api.resetWeatherAdvisorPreference();
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.method).toBe("DELETE");
  });
});

describe("location API", () => {
  const location = {
    id: 7,
    name: "Coogee Beach",
    location_type: "beach",
    formatted_address: null,
    locality: "Sydney",
    administrative_area: null,
    country_code: "AU",
    timezone: null,
    latitude: null,
    longitude: null,
    status: "active",
    verification_status: "proposed",
    geocoding_status: "not_requested",
    coordinate_source: null,
    map_url: null,
  };

  it("serializes the current-account creator filter", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { data: [], locations: [], meta: {} },
    });

    await api.locations({ created_by_me: true, page: 1, per_page: 100 });

    expect(fetchMock.mock.calls[0]?.[0]).toBe(
      "/api/v1/locations?page=1&per_page=100&created_by_me=1",
    );
  });

  it.each([
    ["verifyLocation", "verify"],
    ["rejectLocation", "reject"],
    ["archiveLocation", "archive"],
    ["activateLocation", "activate"],
  ] as const)("uses one API prefix and POST for %s", async (method, action) => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { location },
    });

    await api[method](7);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`/api/v1/locations/7/${action}`);
    expect(init.method).toBe("POST");
  });
});

describe("analysis mutations", () => {
  it("lets the browser set the multipart boundary for video uploads", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { analysis_video_id: 20 },
    });
    const file = new File(["video"], "training.mp4", { type: "video/mp4" });
    await api.createAnalysisVideo(7, { file, title: "Set one" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/analyses/7/videos");
    expect(init.body).toBeInstanceOf(FormData);
    expect((init.headers as Record<string, string>)["Content-Type"]).toBeUndefined();
  });

  it("uses the nested route when deleting a comment", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 204 });
    await api.deleteAnalysisComment(7, 12);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/analyses/7/comments/12");
    expect(init.method).toBe("DELETE");
  });

  it("uses the nested route when deleting an annotation", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 204 });
    await api.deleteAnalysisAnnotation(9, 14);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/analysis_videos/9/annotations/14");
    expect(init.method).toBe("DELETE");
  });
});

describe("tournaments client", () => {
  it("normalizes the Rails tournament list payload and serializes filters", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: {
        tournaments: [{ id: 7, name: "Sand Series" }],
        meta: { page: 2, per_page: 25, total: 26, total_pages: 2 },
      },
    });

    await expect(
      api.tournaments({ search: "sand", mine: true, page: 2, per_page: 25 }),
    ).resolves.toEqual({
      data: [{ id: 7, name: "Sand Series" }],
      meta: { page: 2, per_page: 25, total: 26, total_pages: 2 },
    });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/tournaments?search=sand&mine=1&page=2&per_page=25");
  });

  it("serializes division arrays in Rails' permitted-array format and forwards cancellation", async () => {
    const controller = new AbortController();
    const fetchMock = mockFetchOnce({
      ok: true, status: 200,
      body: { tournaments: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 0 } },
    });

    await api.tournaments({ letter_levels: ["A", "AA"], division_numbers: [1, 2] }, { signal: controller.signal });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/tournaments?letter_levels%5B%5D=A&letter_levels%5B%5D=AA&division_numbers%5B%5D=1&division_numbers%5B%5D=2");
    expect(init.signal).toBe(controller.signal);
  });

  it("serializes multi-organisation filters in Rails' permitted-array format", async () => {
    const fetchMock = mockFetchOnce({
      ok: true, status: 200,
      body: { tournaments: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 0 } },
    });

    await api.tournaments({ organisation_ids: ["3", "8"] });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/tournaments?organisation_ids%5B%5D=3&organisation_ids%5B%5D=8");
  });

  it("serializes the radius filter for the calendar", async () => {
    const fetchMock = mockFetchOnce({
      ok: true, status: 200,
      body: { tournaments: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 0 } },
    });

    await api.tournaments({
      publication_state: "active",
      latitude: -33.9197,
      longitude: 151.2585,
      radius_km: 25,
    });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(
      "/api/v1/tournaments?publication_state=active&latitude=-33.9197&longitude=151.2585&radius_km=25",
    );
  });

  it("omits the radius filter when no location is being filtered", async () => {
    const fetchMock = mockFetchOnce({
      ok: true, status: 200,
      body: { tournaments: [], meta: { page: 1, per_page: 100, total: 0, total_pages: 0 } },
    });

    await api.tournaments({ publication_state: "active" });

    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/tournaments?publication_state=active");
  });
});

describe("postJSON (auth + mutations)", () => {
  it("creates a location proposal using the nested Rails payload", async () => {
    const location = { id: 42, name: "Coogee Beach" };
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { location },
    });

    await expect(api.createLocation({
      name: "Coogee Beach",
      location_type: "beach",
      locality: "Sydney",
      country_code: "AU",
    })).resolves.toEqual(location);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/locations");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({
      location: {
        name: "Coogee Beach",
        location_type: "beach",
        locality: "Sydney",
        country_code: "AU",
      },
    });
  });

  it("login stores the returned token and returns the user", async () => {
    const user = {
      id: 1,
      name: "Bea",
      email_address: "bea@example.com",
      roles: ["player"],
      token: "login-token",
    };
    mockFetchOnce({ ok: true, status: 200, body: user });
    await expect(api.login("bea@example.com", "password123")).resolves.toEqual(
      user
    );
    expect(localStorage.getItem(TOKEN_KEY)).toBe("login-token");
  });

  it("register stores the returned token", async () => {
    const user = {
      id: 2,
      name: "New",
      email_address: "new@example.com",
      roles: ["player"],
      token: "register-token",
    };
    mockFetchOnce({ ok: true, status: 201, body: user });
    await api.register("New", "User", "new@example.com", "password123", "password123");
    expect(localStorage.getItem(TOKEN_KEY)).toBe("register-token");
  });

  it("logout clears the stored token", async () => {
    setToken("old-token");
    // DELETE /sessions returns 204 with no body.
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 204,
      json: () => Promise.reject(new Error("No body")),
    });
    vi.stubGlobal("fetch", fetchMock);
    await api.logout();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it("surfaces backend validation errors joined into one message", async () => {
    mockFetchOnce({
      ok: false,
      status: 422,
      body: { errors: ["Title can't be blank", "Stage is invalid"] },
    });
    await expect(
      api.requestPasswordReset("x@example.com")
    ).rejects.toThrow("Title can't be blank. Stage is invalid");
  });

  it("surfaces a singular backend error message", async () => {
    mockFetchOnce({
      ok: false,
      status: 401,
      body: { error: "Invalid email address or password." },
    });
    await expect(api.login("a@b.c", "wrong")).rejects.toThrow(
      "Invalid email address or password."
    );
  });

  it("preserves protected-history blockers from a profile delete response", async () => {
    mockFetchOnce({
      ok: false,
      status: 422,
      body: {
        error: "Profile has protected history",
        blockers: ["person_assessments"],
      },
    });
    const rejection = await api.deletePlayer(7).catch((error: unknown) => error);

    expect(rejection).toBeInstanceOf(Error);
    expect((rejection as Error & { blockers?: string[] }).blockers).toEqual([
      "person_assessments",
    ]);
  });

  it("falls back to the HTTP status when the error body is empty", async () => {
    mockFetchOnce({ ok: false, status: 500 });
    await expect(api.account()).rejects.toThrow("API Error: 500");
  });
});

describe("ApiValidationError", () => {
  it("carries the individual error strings for structured mapping", async () => {
    const errors = ["Title can't be blank", "Definition schema: /side — bad"];
    mockFetchOnce({ ok: false, status: 422, body: { errors } });
    const rejection = await api.requestPasswordReset("x@example.com").catch(
      (e: unknown) => e
    );
    expect(rejection).toBeInstanceOf(ApiValidationError);
    expect((rejection as ApiValidationError).errors).toEqual(errors);
    expect((rejection as ApiValidationError).name).toBe("ApiValidationError");
  });

  it("joins the errors into the message for plain `String(err)` display", async () => {
    mockFetchOnce({
      ok: false,
      status: 422,
      body: { errors: ["A", "B"] },
    });
    await expect(api.requestPasswordReset("x@example.com")).rejects.toThrow("A. B");
  });

  it("is not thrown for a singular { error } body", async () => {
    mockFetchOnce({ ok: false, status: 404, body: { error: "Drill not found" } });
    const rejection = await api.drill("nope").catch((e: unknown) => e);
    expect(rejection).toBeInstanceOf(Error);
    expect(rejection).not.toBeInstanceOf(ApiValidationError);
  });
});

describe("admin drill definition payloads", () => {
  const definition = {
    version: 1 as const,
    side: { grid: { columns: 5, rows: 4 } },
    participants: [],
    balls: [],
    objects: [],
    steps: [],
  };

  it("includes the definition when creating a drill", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { id: 1, slug: "d" },
    });
    await api.adminCreateDrill({
      title: "Drill",
      training_stage: "warmup",
      difficulty_level: "beginner",
      min_players: 2,
      max_players: 4,
      ideal_num_players: 2,
      definition,
      skill_ids: [1],
    });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      drill: expect.objectContaining({ definition }),
    });
  });

  it("forwards a null definition as an explicit clear", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { id: 1, slug: "d" },
    });
    await api.adminUpdateDrill(1, { definition: null });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ drill: { definition: null } });
  });
});

describe("training sessions client", () => {
  const input = {
    title: "Morning Training",
    description: "Structured practice.",
    starts_at: "2026-10-01T09:00:00Z",
    ends_at: "2026-10-01T11:00:00Z",
    location: "Coogee Beach",
    status: "scheduled" as const,
    training_focuses_attributes: [
      { skill_id: 3, description: "Platform angle", position: 0 },
      { custom_focus: "Transition communication", position: 1 },
    ],
    training_session_drills_attributes: [
      { drill_id: 5, duration_minutes: 15, notes: "Round two harder", position: 0 },
    ],
  };

  it("lists sessions without query params by default", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.trainingSessions();
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions");
  });

  it("builds a date-range + status query for the calendar", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.trainingSessions({
      starts_at_from: "2026-10-01",
      starts_at_to: "2026-10-31",
      status: "scheduled",
    });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/training_sessions?");
    expect(url).toContain("starts_at_from=2026-10-01");
    expect(url).toContain("starts_at_to=2026-10-31");
    expect(url).toContain("status=scheduled");
  });

  it("fetches a single session by id", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { id: 7 } });
    await api.trainingSession(7);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions/7");
  });

  it("creates a session with nested focuses and drills", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 201, body: { id: 9 } });
    await api.createTrainingSession(input);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      training_session: input,
    });
  });

  it("updates a session with PATCH", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { id: 9 } });
    await api.updateTrainingSession(9, { title: "Evening Training" });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions/9");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      training_session: { title: "Evening Training" },
    });
  });

  it("deletes a session with DELETE", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 204 });
    await api.deleteTrainingSession(9);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions/9");
    expect(init.method).toBe("DELETE");
  });

  it("asks for the current player's own sessions with mine=1", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.trainingSessions({ mine: true });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/training_sessions?mine=1");
  });

  it("adds the radius triple to the session calendar query", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.trainingSessions({
      starts_at_from: "2026-10-01",
      starts_at_to: "2026-10-31",
      latitude: -33.9197,
      longitude: 151.2585,
      radius_km: 25,
    });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("latitude=-33.9197");
    expect(url).toContain("longitude=151.2585");
    expect(url).toContain("radius_km=25");
  });

  it("omits the radius parameters when no location filter is active", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.trainingSessions({ starts_at_from: "2026-10-01" });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("latitude");
    expect(url).not.toContain("radius_km");
  });

  it("sends the session visibility and its players", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 201, body: { id: 9 } });
    const payload = {
      title: "Private session",
      starts_at: "2026-10-01T09:00:00.000Z",
      ends_at: "2026-10-01T11:00:00.000Z",
      visibility: "private" as const,
      training_session_participants_attributes: [
        { player_profile_id: 12, status: "confirmed" as const },
        { person: { first_name: "Guest" }, status: "invited" as const },
      ],
    };
    await api.createTrainingSession(payload);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      training_session: payload,
    });
  });
});

describe("people, players and coaches", () => {
  it("searches people with name and email filters", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.people({ q: "pedro", email: "pedro@example.com" });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    // The typeahead returns a bare array for profile and roster pickers.
    expect(url).toBe("/api/v1/accounts/search?q=pedro&email=pedro%40example.com");
  });

  it("searches organisation member candidates", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { data: [] } });
    await api.organisationMemberCandidates(12, "A1");
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/organisations/12/member_candidates?q=A1");
  });

  it("updates and ends organisation memberships by membership id", async () => {
    let fetchMock = mockFetchOnce({ ok: true, status: 200, body: { id: 44 } });
    await api.updateOrganisationMembership(12, 44, { role: "coach" });
    let [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/organisations/12/memberships/44");
    expect(init.method).toBe("PATCH");

    fetchMock = mockFetchOnce({ ok: true, status: 200, body: { removed: false } });
    await api.endOrganisationMembership(12, 44);
    [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/organisations/12/memberships/44");
    expect(init.method).toBe("DELETE");
  });

  it("lists players with a search term", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.players({ q: "pedro" });
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/players?q=pedro");
  });

  it("searches player profile candidates through the claim endpoint", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: [{ id: 7, player_profile_id: 7, display_name: "John Smith", match_type: "exact_name", result_type: "candidate" }],
    });

    const candidates = await api.playerProfileCandidates();

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/player_claims/candidates?per_page=100");
    expect(candidates[0].result_type).toBe("candidate");
    expect(candidates[0].match_type).toBe("exact_name");
  });

  it("unwraps the paginated player catalogue", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: {
        data: [{ id: 1 }],
        meta: { page: 2, per_page: 20, total: 21, total_pages: 2 },
      },
    });

    const page = await api.players({ page: 2, per_page: 20 });

    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/players?page=2&per_page=20",
    );
    expect(page.data).toEqual([{ id: 1 }]);
    expect(page.meta).toEqual({
      page: 2,
      per_page: 20,
      total: 21,
      total_pages: 2,
    });
  });

  it("still accepts a bare array from the coaches endpoint", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: [] });

    const page = await api.coaches();

    expect(fetchMock.mock.calls[0][0]).toBe("/api/v1/coaches");
    expect(page.data).toEqual([]);
    expect(page.meta.page).toBe(1);
  });

  it("fetches a player by id", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { id: 3 } });
    await api.player(3);
    const [url] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/players/3");
  });

  it("records a new player without an account", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { id: 3, possible_duplicates: [] },
    });
    await api.createPlayer({
      person: { first_name: "Pedro", last_name: "Santos" },
      player_profile: { preferred_position: "setter" },
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/players");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      player: {
        person: { first_name: "Pedro", last_name: "Santos" },
        player_profile: { preferred_position: "setter" },
      },
    });
  });

  it("links a player profile to an existing person", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { id: 4, possible_duplicates: [] },
    });
    await api.createPlayer({ person_id: 42, player_profile: {} });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({
      player: { person_id: 42, player_profile: {} },
    });
  });

  it("lists and creates coaches", async () => {
    const listMock = mockFetchOnce({ ok: true, status: 200, body: [] });
    await api.coaches({ q: "olga" });
    expect(listMock.mock.calls[0][0]).toBe("/api/v1/coaches?q=olga");

    const createMock = mockFetchOnce({
      ok: true,
      status: 201,
      body: { id: 5, possible_duplicates: [] },
    });
    await api.createCoach({
      person: { first_name: "Olga" },
      coach_profile: { coaching_level: "state" },
    });
    const [url, init] = createMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/coaches");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      coach: {
        person: { first_name: "Olga" },
        coach_profile: { coaching_level: "state" },
      },
    });
  });

  it("updates a player with PATCH and no person_id", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { id: 12, possible_duplicates: [] },
    });
    await api.updatePlayer(12, {
      person: { first_name: "Pedro", last_name: "Santos", email: null, phone: null },
      player_profile: { preferred_position: "setter", self_reported_level: "advanced" },
    });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/players/12");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      player: {
        person: { first_name: "Pedro", last_name: "Santos", email: null, phone: null },
        player_profile: { preferred_position: "setter", self_reported_level: "advanced" },
      },
    });
  });

  it("updates a coach with PATCH", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { id: 3, possible_duplicates: [] },
    });
    await api.updateCoach(3, { coach_profile: { coaching_level: "national" } });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/coaches/3");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({
      coach: { coach_profile: { coaching_level: "national" } },
    });
  });

  it("adds an accountless profile to a group by memberable", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { group: {}, added: 1 } });
    await api.addGroupMember(7, { memberableType: "PlayerProfile", memberableId: 9 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/groups/7/members");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({
      memberable_type: "PlayerProfile",
      memberable_id: 9,
    });
  });

  it("adds a creator-managed profile through the scoped organisation endpoint", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 201, body: { id: 3 } });
    await api.addProfileToOrganisation(7, { type: "PlayerProfile", id: 9 });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/v1/organisations/7/memberships/profile");
    expect(JSON.parse(init.body as string)).toEqual({ memberable_type: "PlayerProfile", memberable_id: 9 });
  });

  it("adds accounts to a group by account id", async () => {
    const fetchMock = mockFetchOnce({ ok: true, status: 200, body: { group: {}, added: 1 } });
    await api.addGroupMember(7, { accountIds: [3, 4] });
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual({ account_ids: [3, 4] });
  });
});

describe("identity API contracts", () => {
  it("gets safe claim-invitation status by ID", async () => {
    const fetchMock = mockFetchOnce({
      ok: true,
      status: 200,
      body: { id: 9, status: "used" },
    });
    await api.playerClaimInvitation(9);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "/api/v1/player_claim_invitations/9",
    );
  });
});

describe("direct upload error messages", () => {
  it("translates a blocked upload (status 0) into actionable copy", () => {
    // Status 0 means the browser never got a response — the CORS/network
    // failure class (e.g. an R2 bucket without a CORS policy).
    expect(describeUploadError('Error storing "clip.mp4". Status: 0')).toMatch(
      /storage CORS problem/,
    );
  });

  it("keeps real HTTP upload failures verbatim", () => {
    expect(describeUploadError('Error storing "clip.mp4". Status: 401')).toBe(
      'Error storing "clip.mp4". Status: 401',
    );
    expect(describeUploadError(null)).toBe("Video upload failed");
  });
});
