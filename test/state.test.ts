import { test, expect } from "vitest";
import { Project, schemas, ids, initial, type Key } from "../src/schemas";
import { data, url, fake, feature } from "./data";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
for (const k of Object.keys(data) as Key[])
  test(k, () => {
    expect(schemas[k].parse(data[k])).toEqual(data[k]);
    expect(
      schemas[k].safeParse({ [Object.keys(data[k])[0]]: null }).success,
    ).toBe(false);
  });
function setup() {
  const p = new Project(mkdtempSync(join(tmpdir(), "acetate-"))),
    state = initial(url);
  p.write("permissions", data.permissions);
  for (const id of ids) {
    fake[id](p);
    Object.assign(state.stages[id], {
      status: "done",
      input_hashes: p.hashes(id),
      output_hashes: p.hashes(id, 1),
    });
  }
  return { p, state };
}
test("cross validation", () => {
  const { p } = setup();
  expect(() => p.write("selection", { feature_ids: ["f3"] })).toThrow();
  expect(() =>
    p.write("script", {
      ...data.script,
      lines: [{ ...data.script.lines[0], step_ids: ["s2"] }],
    }),
  ).toThrow();
  for (const [start, end] of [
    [0, 200],
    [800, 1200],
    [600, 550],
    [500, 600],
  ]) {
    const op = { type: "cut", t_start_ms: start, t_end_ms: end, reason: "a" };
    expect(() =>
      p.write("edit-plan", { ops: end === 600 ? [op, op] : [op] }),
    ).toThrow();
  }
});
test("explicit restart recovers valid output but honors an input pause", () => {
  const { p, state } = setup();
  state.stages.script.status = "running";
  state.stages.inputs.status = "waiting_user";
  p.rerun(state, "replay");
  expect(state.stages.script.status).toBe("done");
  expect(state.stages.inputs.status).toBe("waiting_user");
  state.stages.script.output_hashes = {};
  state.stages.script.status = "pending";
  p.rerun(state, "replay");
  expect(state.stages.script.status).toBe("pending");
});
test("invalidation", () => {
  const { p, state } = setup();
  expect(p.plan(state)).toEqual([]);
  p.write("edit-plan", {
    ops: [{ type: "cut", t_start_ms: 500, t_end_ms: 600, reason: "a" }],
  });
  expect(p.plan(state)[0]).toBe("render");
  p.write("script", { ...data.script, title: "b" });
  expect(p.plan(state)[0]).toBe("replay");
  p.write("brief", { ...data.brief, tone: "b" });
  expect(p.plan(state)[0]).toBe("script");
  p.write("selection", { feature_ids: ["f2"] });
  expect(p.plan(state)[0]).toBe("requirements");
  p.rerun(state, "edit-plan");
  expect(p.plan(state)).toEqual(["edit-plan", "render", "review"]);
  p.write("feature-map", { ...data["feature-map"], features: [feature] });
  expect(p.plan(state)[0]).toBe("selection");
  expect(state.stages.selection.status).toBe("waiting_user");
});
