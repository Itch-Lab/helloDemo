import { test, expect, vi } from "vitest";
import { cli, Run } from "../src/orchestrator";
import { ids, stages } from "../src/schemas";
import { url, fake, data } from "./data";
import { mkdtempSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const temp = () => mkdtempSync(join(tmpdir(), "cli-"));
const project = (base: string) =>
  new Run(readFileSync(join(base, ".current"), "utf8"));
test("workflow", async () => {
  const base = temp(),
    run = (...args: string[]) => cli(args, fake, base);
  expect(await run("status")).toBe(1);
  expect(await run("new", url)).toBe(0);
  expect(project(base).state.stages.selection.status).toBe("waiting_user");
  expect(await run("select", "f1")).toBe(0);
  expect(project(base).state.stages.inputs.status).toBe("waiting_user");
  expect(await run("input")).toBe(0);
  const p = project(base);
  for (const id of ids) {
    expect(p.state.stages[id].status).toBe("done");
    for (const k of stages[id][1]) expect(p.has(k)).toBe(true);
  }
  p.write("script", { ...data.script, title: "b" });
  const out = vi.spyOn(console, "log").mockImplementation(() => {});
  expect(await run("run")).toBe(0);
  expect(out.mock.calls[0][0]).toContain("replay부터");
  out.mockClear();
  await run("status");
  expect(out.mock.calls.length).toBe(12);
  out.mockClear();
  await run("status", "--json");
  expect(out).toHaveBeenCalledTimes(1);
  expect(Object.keys(JSON.parse(out.mock.calls[0][0]).stages)).toEqual(ids);
  out.mockRestore();
});
test("limit", async () => {
  const base = temp(),
    fail = vi.fn(() => {
      throw Error();
    });
  expect(await cli(["new", url], { ...fake, brief: fail }, base)).toBe(2);
  expect(fail).toHaveBeenCalledTimes(3);
  expect(project(base).read("pending").kind).toBe("limit");
});
