import { chromium } from "playwright";
import { homedir } from "node:os";
import { join } from "node:path";

export function profile(url: string) {
  const u = new URL(url);
  if (
    !/^https?:$/.test(u.protocol) ||
    u.password ||
    u.username ||
    !u.hostname.replaceAll(".", "")
  )
    throw Error("HTTP(S) URL 필요");
  return join(
    homedir(),
    ".acetate",
    "profiles",
    u.hostname.replaceAll(":", "_"),
  );
}
export function openProfile(url: string, headless = true) {
  return chromium.launchPersistentContext(profile(url), {
    channel: "chrome",
    headless,
    viewport: { width: 1920, height: 1080 },
    acceptDownloads: false,
  });
}
export async function login(url: string) {
  const ctx = await openProfile(url, false);
  try {
    const page = ctx.pages()[0] ?? (await ctx.newPage());
    const closed = ctx.waitForEvent("close", { timeout: 0 });
    await page.goto(url, { waitUntil: "commit" });
    await closed;
  } finally {
    await ctx.close();
  }
}
