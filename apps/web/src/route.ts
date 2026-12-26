import { useSyncExternalStore } from "react";
import type { Area } from "./api/types";

/**
 * The screens and their paths. The path is the address of a screen, so a page
 * can be reloaded, bookmarked or shared (a link opens that screen for anyone
 * who may see it).
 */
export type Route =
  | { name: "record-list" }
  | { name: "record-new"; requestId: string }
  | { name: "manage-list" }
  | { name: "manage-new-request" }
  | { name: "manage-new-target" }
  | { name: "review-list" }
  | { name: "admin-invitations" }
  | { name: "admin-reports" }
  | { name: "admin-agreement" }
  | { name: "profile-details" }
  | { name: "profile-agreement-choices" };

export const HOME: Route = { name: "record-list" };

/** Which tab a route belongs to; the profile screens belong to none. */
export function areaOfRoute(route: Route): Area | null {
  if (route.name.startsWith("profile")) return null;
  return route.name.split("-")[0] as Area;
}

/** The first screen of each tab. */
export function routeOfArea(area: Area): Route {
  switch (area) {
    case "record":
      return { name: "record-list" };
    case "manage":
      return { name: "manage-list" };
    case "review":
      return { name: "review-list" };
    case "admin":
      return { name: "admin-invitations" };
  }
}

export function formatRoute(route: Route): string {
  switch (route.name) {
    case "record-list":
      return "/record/list";
    case "record-new":
      return `/record/new/${encodeURIComponent(route.requestId)}`;
    case "manage-list":
      return "/manage/list";
    case "manage-new-request":
      return "/manage/new-request";
    case "manage-new-target":
      return "/manage/new-target";
    case "review-list":
      return "/review/list";
    case "admin-invitations":
      return "/admin/invitations";
    case "admin-reports":
      return "/admin/reports";
    case "admin-agreement":
      return "/admin/agreement";
    case "profile-details":
      return "/profile/details";
    case "profile-agreement-choices":
      return "/profile/agreement-choices";
  }
}

/** The route for a path, or null when no screen has that address. */
export function parseRoute(pathname: string): Route | null {
  const parts = pathname.replace(/\/+$/, "").split("/").slice(1);
  const [area, screen, id, ...rest] = parts;
  if (rest.length > 0) return null;
  if (area === "record" && screen === "list" && !id) return HOME;
  if (area === "record" && screen === "new" && id) {
    try {
      return { name: "record-new", requestId: decodeURIComponent(id) };
    } catch {
      return null;
    }
  }
  if (area === "manage" && !id) {
    if (screen === "list") return { name: "manage-list" };
    if (screen === "new-request") return { name: "manage-new-request" };
    if (screen === "new-target") return { name: "manage-new-target" };
  }
  if (area === "review" && screen === "list" && !id) {
    return { name: "review-list" };
  }
  // `/admin` alone is the first tab; the app then replaces it with its own path.
  if (area === "admin" && !id) {
    if (!screen || screen === "invitations") {
      return { name: "admin-invitations" };
    }
    if (screen === "reports") return { name: "admin-reports" };
    if (screen === "agreement") return { name: "admin-agreement" };
  }
  // `/profile` alone is the names; the app replaces it with the full path.
  if (area === "profile" && !id) {
    if (!screen || screen === "details") return { name: "profile-details" };
    if (screen === "agreement-choices") {
      return { name: "profile-agreement-choices" };
    }
  }
  return null;
}

const CHANGED = "route-changed";

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(CHANGED, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(CHANGED, listener);
  };
}

const pathname = () => window.location.pathname;

/** Moves to a screen. `replace` swaps the current history entry (redirects). */
export function navigate(route: Route, options: { replace?: boolean } = {}) {
  const path = formatRoute(route);
  if (path === window.location.pathname) return;
  if (options.replace) window.history.replaceState(null, "", path);
  else window.history.pushState(null, "", path);
  window.dispatchEvent(new Event(CHANGED));
}

/**
 * The current screen, read from the address bar. An address that is not a
 * screen (including "/") is the home screen.
 */
export function useRoute(): Route {
  const path = useSyncExternalStore(subscribe, pathname);
  return parseRoute(path) ?? HOME;
}

/**
 * The screen the address bar shows right now, or null when the path is not a
 * screen. Read at the moment of asking, so it is never a render's old copy.
 */
export function currentRoute(): Route | null {
  return parseRoute(pathname());
}
