import { createContext, useContext } from 'react';

interface TestAccessContextValue {
  /** Signed token from the API (sessionStorage). */
  token: string | null;
  /** True once the stored token has been verified against the API. */
  authenticated: boolean;
  /** True while the boot-time token verification is in flight. */
  verifying: boolean;
  /**
   * True when the user actually passed the private test-access gate, i.e. a
   * real signed token is stored and exiting would clear it.
   *
   * This is NOT the same as `authenticated`. While the server-side gate is
   * disabled (`TEST_ACCESS_PASSWORD` unset) the app is simply open: the boot
   * probe auto-unlocks it, there is no password to have entered, and "exit"
   * would clear nothing. Consumers that offer an exit control should key off
   * this flag rather than rendering unconditionally.
   */
  hasActiveSession: boolean;
  /** Exchanges the password for a signed token. Throws on invalid password. */
  submit: (password: string) => Promise<void>;
  /** Clears the token and returns the user to the gate. */
  exit: () => void;
}

export const TestAccessContext = createContext<TestAccessContextValue | undefined>(
  undefined,
);

export function useTestAccess(): TestAccessContextValue {
  const ctx = useContext(TestAccessContext);
  if (!ctx) {
    throw new Error('useTestAccess must be used within TestAccessProvider');
  }
  return ctx;
}
