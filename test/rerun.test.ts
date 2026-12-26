import { test, expect, vi } from "vitest";
import { cli, Run } from "../src/orchestrator";
import { requestInput } from "../src/tools/input";
import { fake, url } from "./data";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("follow-up input and chat invalidate only affected stages", async () => {
  const base = mkdtempSync(join(tmpdir(), "rerun-"));
  const current = () => new Run(readFileSync(join(base, ".current"), "utf8"));
  const edit = vi.fn(fake["edit-plan"]),
    script = vi.fn(fake.script),
    replay = vi.fn(fake.replay);
  const handlers = {
    ...fake,
    script,
    replay,
    "edit-plan": edit,
    chat: (p: Run) => {
      p.write("brief", { ...p.read("brief"), notes: [p.message] });
      p.from = "edit-plan" as const;
    },
    scenario: async (p: Run) => {
      expect(await requestInput(p, "detail")).toBe("ok");
      fake.scenario(p);
    },
  };
  const run = (...args: string[]) => cli(args, handlers, base);
  await run("new", url);
  await run("select", "f1");
  expect(await run("input")).toBe(2);
  const p = current();
  expect(p.read("pending").kind).toBe("input");
  p.write("inputs", { ...p.read("inputs"), values: { detail: "ok" } });
  expect(await run("run")).toBe(0);
  expect(current().has("pending")).toBe(false);
  expect(await run("chat", "확대를 줄여 주세요")).toBe(0);
  expect(current().read("brief").notes).toHaveLength(1);
  expect(script).toHaveBeenCalledTimes(1);
  expect(replay).toHaveBeenCalledTimes(1);
  expect(edit).toHaveBeenCalledTimes(2);
});
