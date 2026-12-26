import { test, expect, vi } from "vitest";
import { generate } from "../src/llm";
import { schemas, config } from "../src/schemas";
import { Run } from "../src/orchestrator";
import { data } from "./data";
test("narrator validation retry", async () => {
  const p = Object.assign(Object.create(Run.prototype), {
    cfg: config(),
    secrets: new Map(),
    log() {},
    read: () => ({ steps: [{ id: "s1" }, { id: "s2" }] }),
  });
  const line = data.script.lines[0];
  for (const lines of [
    [{ ...line, step_ids: ["s3"] }],
    [{ ...line, id: "l2", step_ids: ["s2"] }, line],
    [{ ...line, text: "가".repeat(41) }],
  ]) {
    const reply = (obj: unknown) => ({
      stop_reason: "end_turn",
      content: [{ type: "text", text: JSON.stringify(obj) }],
    });
    const client = vi
      .fn()
      .mockResolvedValueOnce(reply({ ...data.script, lines }))
      .mockResolvedValue(reply(data.script));
    expect(
      await generate(
        p,
        4,
        {},
        schemas.script,
        {},
        (x) => p.check("script", x),
        client,
      ),
    ).toEqual(data.script);
    expect(client).toHaveBeenCalledTimes(2);
  }
});
