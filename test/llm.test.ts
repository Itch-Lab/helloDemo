import { test, expect, vi } from "vitest";
import { z } from "zod";
import { generate } from "../src/llm";
import { Run } from "../src/orchestrator";
import { config } from "../src/schemas";
const p = Object.assign(Object.create(Run.prototype), {
  cfg: config(),
  secrets: new Map(),
  log: vi.fn(),
});
const tool = {
  stop_reason: "tool_use",
  content: [
    { type: "thinking", thinking: "x" },
    { type: "tool_use", name: "act", input: {}, id: "1" },
  ],
};
const end = (text: string) => ({
  stop_reason: "end_turn",
  content: [{ type: "text", text }],
});
const run = (client: any) =>
  generate(
    p,
    0,
    Date.now(),
    z.number(),
    {
      act: {
        schema: z.object({}),
        description: "act",
        call() {
          throw Error();
        },
      },
    },
    undefined,
    client,
  );
test("loop", async () => {
  const client = vi
    .fn()
    .mockResolvedValueOnce(tool)
    .mockResolvedValue(end("1"));
  expect(await run(client)).toBe(1);
  const [a, b] = client.mock.calls.map((x) => x[0]);
  expect(a.system).toContain("Acetate");
  expect(a.system).toEqual(b.system);
  expect(b.messages[1].content).toBe(tool.content);
  expect(b.messages[2].content[0].is_error).toBe(true);
  await expect(run(async () => tool)).rejects.toMatchObject({ kind: "limit" });
});
test("retry once", async () => {
  const client = vi
    .fn()
    .mockResolvedValueOnce(end("{}"))
    .mockResolvedValue(end("2"));
  expect(await run(client)).toBe(2);
  const invalid = vi.fn().mockResolvedValue(end("{}"));
  await expect(run(invalid)).rejects.toThrow();
  expect(invalid).toHaveBeenCalledTimes(2);
});
