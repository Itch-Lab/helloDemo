import { test, expect } from "vitest";
import { openProfile, profile } from "../src/browser/profile";
import { join } from "node:path";
import { homedir } from "node:os";
test("Chrome profile persists", async () => {
  const url = "https://profile-test.invalid/";
  expect(profile(url)).toBe(
    join(homedir(), ".acetate", "profiles", "profile-test.invalid"),
  );
  const value = String(Date.now());
  for (const write of [true, false]) {
    const c = await openProfile(url);
    try {
      await c.route(url, (r) =>
        r.fulfill({ contentType: "text/html", body: "<p>test</p>" }),
      );
      const p = c.pages()[0];
      await p.goto(url);
      if (write)
        await p.evaluate((v) => localStorage.setItem("test", v), value);
      else
        expect(await p.evaluate(() => localStorage.getItem("test"))).toBe(
          value,
        );
    } finally {
      await c.close();
    }
  }
});
