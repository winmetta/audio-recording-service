import { useCallback, useEffect, useState } from "react";
import { jsonInit, useApi } from "./client";
import type { SessionUser } from "./types";

export type SessionState =
  | { status: "loading" }
  | { status: "out" }
  | { status: "in"; user: SessionUser };

/** Who is signed in, read from the server's session cookie (never stored in the page). */
export function useSession() {
  const api = useApi();
  const [state, setState] = useState<SessionState>({ status: "loading" });

  const refresh = useCallback(async () => {
    const res = await api.request<{ user?: SessionUser } | null>(
      "/auth/get-session",
    );
    setState(
      res.ok && res.data?.user
        ? { status: "in", user: res.data.user }
        : { status: "out" },
    );
  }, [api]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  /** Returns false when the server did not confirm: the session may still be valid. */
  const signOut = useCallback(async () => {
    const res = await api.request("/auth/sign-out", jsonInit("POST", {}));
    if (res.ok) setState({ status: "out" });
    return res.ok;
  }, [api]);

  return { state, refresh, signOut };
}
