import { describe, expect, it } from "vitest";
import { formatRoute, parseRoute, type Route } from "./route";

describe("screen addresses", () => {
  const routes: [Route, string][] = [
    [{ name: "record-list" }, "/record/list"],
    [{ name: "record-new", requestId: "r1" }, "/record/new/r1"],
    [{ name: "manage-list" }, "/manage/list"],
    [{ name: "manage-new-request" }, "/manage/new-request"],
    [{ name: "manage-new-target" }, "/manage/new-target"],
    [{ name: "review-list" }, "/review/list"],
    [{ name: "admin" }, "/admin"],
    [{ name: "profile" }, "/profile"],
  ];

  it.each(routes)("%j is %s, both ways", (route, path) => {
    expect(formatRoute(route)).toBe(path);
    expect(parseRoute(path)).toEqual(route);
  });

  it("ignores a trailing slash and decodes the request id", () => {
    expect(parseRoute("/record/list/")).toEqual({ name: "record-list" });
    const odd: Route = { name: "record-new", requestId: "a/b c" };
    expect(parseRoute(formatRoute(odd))).toEqual(odd);
  });

  it.each([
    "/",
    "/record",
    "/record/new",
    "/record/list/extra",
    "/manage",
    "/admin/list",
    "/nowhere",
    "/record/new/%E0%A4%A",
  ])("%s is not a screen", (path) => {
    expect(parseRoute(path)).toBeNull();
  });
});
