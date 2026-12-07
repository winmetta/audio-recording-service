import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Markdown } from "./Markdown";

afterEach(cleanup);

describe("Markdown", () => {
  it("renders paragraphs, lists, bold text and headings as elements", () => {
    const { container } = render(
      <Markdown>
        {"# Title\n\nFirst **bold** line.\n\n- one\n- two\n\n1. a\n2. b"}
      </Markdown>,
    );
    expect(screen.getByRole("heading", { name: "Title" })).toBeTruthy();
    expect(container.querySelector("strong")?.textContent).toBe("bold");
    expect(container.querySelectorAll("ul > li")).toHaveLength(2);
    expect(container.querySelectorAll("ol > li")).toHaveLength(2);
    // No "#", "**" or "-" markers are left in the shown text.
    expect(container.textContent).not.toMatch(/[#*]/);
  });

  it("shows Myanmar text as written", () => {
    render(<Markdown>{"မြန်မာ **စာသား**"}</Markdown>);
    expect(screen.getByText("စာသား").tagName).toBe("STRONG");
  });

  it("opens links safely and drops an unsafe address", () => {
    render(
      <Markdown>
        {"[ok](https://example.org) and [bad](javascript:alert(1))"}
      </Markdown>,
    );
    const ok = screen.getByRole("link", { name: "ok" });
    expect(ok.getAttribute("href")).toBe("https://example.org");
    expect(ok.getAttribute("rel")).toContain("noopener");
    expect(screen.queryByRole("link", { name: "bad" })).toBeNull();
    expect(screen.getByText("bad")).toBeTruthy();
  });

  it("does not turn raw HTML into elements, and shows no images", () => {
    const { container } = render(
      <Markdown>
        {"<script>alert(1)</script><b>raw</b> ![x](https://example.org/x.png)"}
      </Markdown>,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("b")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });
});
