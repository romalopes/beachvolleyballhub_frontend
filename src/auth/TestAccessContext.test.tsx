import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TestAccessProvider } from "./TestAccessProvider";
import { useTestAccess } from "./TestAccessContext";
import {
  testAccessApi,
  getTestAccessToken,
  setTestAccessToken,
} from "../api";

vi.mock("../api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../api")>();
  return {
    ...actual,
    testAccessApi: {
      submit: vi.fn(),
      verify: vi.fn(),
    },
  };
});

const mockedSubmit = vi.mocked(testAccessApi.submit);
const mockedVerify = vi.mocked(testAccessApi.verify);

// Probe component: exposes the current context state to assertions.
function Probe() {
  const { authenticated, verifying, hasActiveSession, exit, submit } =
    useTestAccess();
  return (
    <div>
      <span data-testid="authenticated">{String(authenticated)}</span>
      <span data-testid="verifying">{String(verifying)}</span>
      <span data-testid="hasActiveSession">{String(hasActiveSession)}</span>
      <button onClick={() => exit()}>exit</button>
      <button onClick={() => submit("pw").catch(() => {})}>submit</button>
    </div>
  );
}

function renderProvider() {
  return render(
    <TestAccessProvider>
      <Probe />
    </TestAccessProvider>,
  );
}

describe("TestAccessContext", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
  });

  it("probes the API on boot and auto-unlocks while the gate is disabled", async () => {
    // Server-side gate disabled: verification succeeds without any token.
    mockedVerify.mockResolvedValue({ authenticated: true, disabled: true });

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("true"),
    );
    expect(mockedVerify).toHaveBeenCalledTimes(1);
  });

  it("stays gated when the API rejects the boot probe (gate enabled)", async () => {
    mockedVerify.mockRejectedValue(
      Object.assign(new Error("401"), {
        code: "test_access_required",
        status: 401,
      }),
    );

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("false"),
    );
    expect(getTestAccessToken()).toBeNull();
  });

  it("stores the token and unlocks after a successful submit", async () => {
    mockedSubmit.mockResolvedValue({
      authenticated: true,
      token: "signed-token",
    });

    renderProvider();

    await userEvent.click(screen.getByText("submit"));

    expect(screen.getByTestId("authenticated").textContent).toBe("true");
    expect(getTestAccessToken()).toBe("signed-token");
  });

  it("clears the token when exit is called", async () => {
    setTestAccessToken("signed-token");
    mockedVerify.mockResolvedValue({ authenticated: true });

    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("true"),
    );

    await userEvent.click(screen.getByText("exit"));
    expect(getTestAccessToken()).toBeNull();
    expect(screen.getByTestId("authenticated").textContent).toBe("false");
  });

  it("clears an expired token after a failed boot-time verification", async () => {
    setTestAccessToken("expired-token");
    mockedVerify.mockRejectedValue(
      Object.assign(new Error("401"), { code: "test_access_required" }),
    );

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("false"),
    );
    expect(getTestAccessToken()).toBeNull();
  });

  it("keeps access when verification fails with a transient (network) error", async () => {
    setTestAccessToken("valid-token");
    // Simulate a network failure WITHOUT the gate 401 marker.
    mockedVerify.mockRejectedValue(new TypeError("Network failure"));

    renderProvider();

    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("true"),
    );
    expect(getTestAccessToken()).toBe("valid-token");
  });
  // `hasActiveSession` drives whether the sidebar offers "Exit Test Mode", so
  // it must distinguish a real gate session from the open-gate case.
  it("reports no active session while the gate is disabled", async () => {
    mockedVerify.mockResolvedValue({ authenticated: true, disabled: true });

    renderProvider();

    // Unlocked, but there is no gate session to leave.
    await waitFor(() =>
      expect(screen.getByTestId("authenticated").textContent).toBe("true"),
    );
    expect(screen.getByTestId("hasActiveSession").textContent).toBe("false");
  });

  it("reports an active session for a real signed token on boot", async () => {
    // A returning gate user: a signed token in sessionStorage that verifies.
    setTestAccessToken("signed-token");
    mockedVerify.mockResolvedValue({ authenticated: true });

    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("hasActiveSession").textContent).toBe("true"),
    );
  });

  it("reports an active session after submitting the gate password", async () => {
    mockedVerify.mockRejectedValue(
      Object.assign(new Error("401"), {
        code: "test_access_required",
        status: 401,
      }),
    );
    mockedSubmit.mockResolvedValue({
      authenticated: true,
      token: "signed-token",
    });

    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("hasActiveSession").textContent).toBe("false"),
    );

    await userEvent.click(screen.getByText("submit"));
    await waitFor(() =>
      expect(screen.getByTestId("hasActiveSession").textContent).toBe("true"),
    );
  });

  it("reports no active session for a stored gate-disabled sentinel", async () => {
    // The sentinel persists in sessionStorage across reloads, so a returning
    // user with the gate off must not be offered an exit either.
    setTestAccessToken("gate-disabled");
    mockedVerify.mockResolvedValue({ authenticated: true, disabled: true });

    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("hasActiveSession").textContent).toBe("false"),
    );
  });

  it("clears hasActiveSession when exit is called", async () => {
    setTestAccessToken("signed-token");
    mockedVerify.mockResolvedValue({ authenticated: true });

    renderProvider();
    await waitFor(() =>
      expect(screen.getByTestId("hasActiveSession").textContent).toBe("true"),
    );

    await userEvent.click(screen.getByText("exit"));
    expect(screen.getByTestId("hasActiveSession").textContent).toBe("false");
  });
});
