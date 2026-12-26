import { test, expect, vi } from "vitest";
import { generate } from "../src/llm";
import { schemas, config } from "../src/schemas";
import { cli, Run } from "../src/orchestrator";
import { data, fake, url } from "./data";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
test("invalid plans get a second request", async () => {
  const log = {
    ...data["action-log"],
    entries: [
      ...data["action-log"].entries,
      { keep: false, t_start_ms: 700, t_end_ms: 750 },
    ],
  };
  const p = Object.assign(Object.create(Run.prototype), {
    cfg: config(),
    secrets: new Map(),
    log() {},
    read: () => log,
  });
  const cut = { type: "cut", t_start_ms: 500, t_end_ms: 600, reason: "test" };
  for (const ops of [
    [{ ...cut, t_end_ms: 1100 }],
    [cut, cut],
    [{ ...cut, t_start_ms: 100 }],
    [{ ...cut, t_end_ms: 800 }],
    [{ ...cut, type: "zoom", region: { x: -1, y: 2, w: 4, h: 4 } }],
  ]) {
    const reply = (obj: unknown) => ({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(obj) }],
    });
    const client = vi
      .fn()
      .mockResolvedValueOnce(reply({ ops }))
      .mockResolvedValue(reply({ ops: [] }));
    await generate(
      p,
      5,
      {},
      schemas["edit-plan"],
      {},
      (x) => p.check("edit-plan", x),
      client,
    );
    expect(client).toHaveBeenCalledTimes(2);
  }
});
test("review reruns script up to limit", async () => {
  const base = mkdtempSync(join(tmpdir(), "review-"));
  const checks = data.review.checks.map((x, i) => ({ ...x, pass: i > 0 }));
  expect(schemas.review.safeParse({ ...data.review, checks }).success).toBe(
    false,
  );
  const script = vi.fn(fake.script),
    scenario = vi.fn(fake.scenario);
  const run = (...args: string[]) =>
    cli(
      args,
      {
        ...fake,
        scenario,
        script,
        review: (p: Run) => {
          p.write("review", {
            verdict: "fail",
            checks,
            issues: [{ description: "a", t_ms: [0], rerun_from: "script" }],
          });
        },
      },
      base,
    );
  await run("new", url);
  await run("select", "f1");
  expect(await run("input")).toBe(2);
  expect(scenario).toHaveBeenCalledTimes(1);
  expect(script).toHaveBeenCalledTimes(3);
  const p = new Run(readFileSync(join(base, ".current"), "utf8"));
  expect(p.read("pending").kind).toBe("limit");
});
