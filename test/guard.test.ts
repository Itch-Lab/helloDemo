import { test, expect } from "vitest";
import { stableStep } from "../src/stages/finder";
import { guard, inside } from "../src/guard";
import { schemas, Project, initial, config } from "../src/schemas";
import { Session, find, findMask, waitFor } from "../src/browser/session";
import { Run } from "../src/orchestrator";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const url = "https://test-guard.invalid/",
  perm = { allowed_origins: ["https://extra.invalid"], allow: [] };
test("guard", () => {
  const check = (
    action: string,
    el = {},
    actor: "finder" | "reverse" = "finder",
  ) => guard(actor, action, el, url, url, perm);
  for (const href of ["file:///a", "https://outside.org"])
    for (const action of ["click", "open"])
      expect(check(action, { href })).toBe("deny");
  for (const href of [
    "https://a.test-guard.invalid/",
    "https://extra.invalid/a",
  ])
    expect(inside(url, href, perm)).toBe(true);
  for (const a of ["observe", "hover", "scroll", "wait"])
    expect(check(a, {}, "reverse")).toBe("allow");
  for (const a of ["upload", "download"]) expect(check(a)).toBe("permission");
  for (const a of ["click", "press", "fill", "select", "submit"]) {
    expect(check(a, {}, "reverse")).toBe("deny");
    expect(check(a)).toBe("allow");
  }
  for (const e of [
    { role: "link", href: url },
    { expand: true },
    { role: "menu" },
    { role: "tab" },
  ])
    expect(check("click", e, "reverse")).toBe("allow");
  for (const text of [
    "결제",
    "PAY",
    "삭제",
    "delete",
    "게시",
    "post",
    "권한",
    "grant",
  ])
    expect(check("click", { text })).toBe("permission");
  expect(check("click", { text: "poster" })).toBe("allow");
  for (const e of [{ card: true }, { password: true, submit: true }])
    expect(check("click", e)).toBe("permission");
  const allow = [
    {
      id: "p1",
      actions: ["click"],
      description: "a",
      granted_at: "now",
      granted_by: "file",
    },
  ];
  expect(schemas.permissions.safeParse({ ...perm, allow }).success).toBe(false);
  expect(guard("replay", "click", {}, url, url, perm, "p1")).toBe("deny");
});
test("browser", async () => {
  const dir = new Project(mkdtempSync(join(tmpdir(), "guard-")));
  dir.write("config", config());
  dir.write("state", initial(url));
  dir.write("permissions", perm);
  const s = await Session.start(new Run(dir.dir), "reverse"),
    p = s.page;
  try {
    await p.context().route(url, (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<ul><li><a href="#1">a</a><li><a href="#2">b</a><li><a href="#3">c</a></ul><input><a href="https://outside.org">outside</a><p>x</p><button aria-expanded="false" onclick="alert(123)">ok</button>',
      }),
    );
    await s.perform({ action: "open", url });
    await s.observe();
    const links = s.refs.filter((t) => t.role === "link");
    await s.perform({ action: "click", target: links[2] });
    await p.evaluate(() =>
      document
        .querySelectorAll("a")
        .forEach((a, i) => (a.textContent = "new" + i)),
    );
    expect(await find(p, links[2]).textContent()).toBe("new2");
    await expect(
      s.perform({ action: "click", target: links[3] }),
    ).rejects.toThrow();
    expect(p.url()).toBe(url + "#3");
    await expect(
      s.perform({
        action: "fill",
        target: s.refs.find((t) => t.role === "textbox"),
        value: "a",
      }),
    ).rejects.toThrow();
    await p.evaluate(() => {
      for (let i = 1; i <= 4; i++)
        setTimeout(
          () => (document.querySelector("p")!.textContent += i),
          60 * i,
        );
    });
    await waitFor(p, {
      kind: "text_stable",
      target: s.refs.find((t) => t.role === "paragraph"),
      quiet_ms: 180,
      timeout_ms: 1500,
    });
    expect(await p.locator("p").textContent()).toBe("x1234");
    await s.perform({
      action: "click",
      target: s.refs.find((t) => t.role === "button"),
    });
    expect(s.dialogs).toContain("123");
    await p.evaluate(() => window.open("https://outside.org"));
    await p.waitForTimeout(300);
    await expect(s.verify()).rejects.toThrow();
    expect(p.context().pages()).toHaveLength(1);
    await p.evaluate(() => window.open(location.href, "_blank", "noopener"));
    await p.waitForTimeout(300);
    await s.verify();
    expect(s.page).not.toBe(p);
    await s.page.setContent(
      '<a href="#wrong">Other</a><a href="#correct">Show (full)<span aria-hidden="true" style="display:block;text-transform:uppercase">Beta</span></a>',
    );
    const target = {
      role: "link",
      name: "Show (full)\nBETA",
      scope: [],
      use_name: false,
      nth: 0,
    };
    const step = stableStep({
      id: "s1",
      feature_id: "f1",
      action: "click",
      target,
      content_varies: false,
      intent: "show",
    });
    expect(step.target?.use_name).toBe(true);
    expect(await find(s.page, step.target!).getAttribute("href")).toBe(
      "#correct",
    );
    const mask = {
      role: "link",
      name: "Other",
      use_name: true,
      nth: 1,
      scope: [],
    };
    expect(await find(s.page, mask).count()).toBe(0);
    expect(await findMask(s.page, mask).count()).toBe(1);
    const waiting = stableStep({
      ...step,
      action: "wait",
      until: { kind: "visible", target, timeout_ms: 1200 },
    });
    await waitFor(s.page, waiting.until);
    expect(
      stableStep({ ...step, target, content_varies: true }).target?.use_name,
    ).toBe(false);
  } finally {
    await s.close();
  }
});
