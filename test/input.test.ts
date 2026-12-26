import { test, expect } from "vitest";
import { cli, Run } from "../src/orchestrator";
import { Session } from "../src/browser/session";
import { requestInput } from "../src/tools/input";
import { fake } from "./data";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
test("input permission and masks", async () => {
  const base = mkdtempSync(join(tmpdir(), "inputs-")),
    url = "https://secret-test.invalid/";
  const secret = "TestValue12345";
  const target = { role: "textbox", scope: [], use_name: false, nth: 0 };
  const handlers = {
    ...fake,
    inputs: () => {},
    requirements: (p: Run) => {
      p.write("requirements", {
        inputs: ["token", "q"].map((name) => ({
          name,
          label: name,
          feature_id: "f1",
          sensitive: name === "token",
          description: name,
          required: true,
        })),
        mask_candidates: [{ id: "m1", target, reason: "a", description: "a" }],
        permissions_needed: [],
      });
    },
    scenario: async (p: Run) => {
      const s = await Session.start(p, "finder");
      try {
        await s.page.route(url, (r) =>
          r.fulfill({
            contentType: "text/html",
            body: '<input style="font-size:40px" oninput="document.querySelector(\'p\').textContent=this.value"><p style="font-size:40px"></p><button>delete</button>',
          }),
        );
        await s.perform({ action: "open", url });
        await s.perform({ action: "fill", target, value_ref: "token" });
        expect(await s.page.locator("input").inputValue()).toBe(secret);
        const shot = await s.observe();
        expect(shot.structure).not.toContain(secret);
        p.log("test", { value: secret });
        const file = join(base, "shot.png");
        writeFileSync(file, shot.screenshot);
        const text = execFileSync(
          "powershell.exe",
          [
            "-NoProfile",
            "-Command",
            readFileSync("test/ocr.ps1", "utf8").replace(
              "param($file)",
              "$file=$env:OCR_IMAGE",
            ),
          ],
          {
            encoding: "utf8",
            env: {
              ...process.env,
              OCR_IMAGE: file,
              ACETATE_SECRET_TOKEN: undefined,
            },
          },
        );
        expect(text.replaceAll(" ", "")).not.toContain(secret);
        await s.perform({
          action: "click",
          target: { ...target, role: "button" },
        });
        fake.scenario(p);
      } finally {
        await s.close();
      }
    },
  };
  const run = (...args: string[]) => cli(args, handlers, base);
  expect(await run("new", url)).toBe(0);
  expect(await run("select", "f1")).toBe(0);
  expect(await run("input", "--set", "token=" + secret)).toBe(1);
  expect(await run("input")).toBe(1);
  process.env.ACETATE_SECRET_TOKEN = secret;
  try {
    expect(await run("input", "--set", "q=abc")).toBe(2);
    const p = new Run(readFileSync(join(base, ".current"), "utf8"));
    expect(p.read("inputs").mask_ids).toEqual(["m1"]);
    expect(await requestInput(p, "q")).toBe("abc");
    expect(p.read("pending").kind).toBe("permission");
    p.write("permissions", {
      allowed_origins: [],
      allow: [
        {
          id: "p1",
          description: "test",
          granted_at: "now",
          granted_by: "file",
          name_pattern: "delete",
          actions: ["click"],
        },
      ],
    });
    expect(await run("run")).toBe(0);
    for (const item of readdirSync(p.dir, {
      recursive: true,
      withFileTypes: true,
    }))
      if (item.isFile())
        expect(
          readFileSync(join(item.parentPath, item.name), "utf8"),
        ).not.toContain(secret);
  } finally {
    delete process.env.ACETATE_SECRET_TOKEN;
  }
}, 60000);
