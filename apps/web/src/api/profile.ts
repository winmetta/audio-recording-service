import { useCallback, useEffect, useState } from "react";
import { useApi } from "./client";
import type { Profile } from "./types";

/** The signed-in person's names, shared by the account menu and the Profile screen. */
export function useProfile(userId: string | null) {
  const api = useApi();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    const res = await api.request<Profile>("/profile");
    if (res.ok && res.data) setProfile(res.data);
    else setFailed(true);
  }, [api]);

  useEffect(() => {
    // Never show one person's names to the next one signing in on this page.
    setProfile(null);
    if (userId !== null) void load();
  }, [userId, load]);

  return { profile, failed, reload: load, saved: setProfile };
}
