import { test, expect } from "vitest";
import { generate } from "../src/llm";
import { outcome, assemble } from "../src/stages/finder";
import { config } from "../src/schemas";
import { url } from "./data";
import { Run } from "../src/orchestrator";
test("keep only selected real records", async () => {
  const p = Object.assign(Object.create(Run.prototype), {
    cfg: config(),
    log() {},
    secrets: new Map(),
  });
  const history = [
    { action: "open", url },
    { action: "open", url },
    {
      action: "wait",
      until: { kind: "idle", quiet_ms: 100, timeout_ms: 5000 },
    },
  ] as const;
  const submit = (id: number) =>
    generate(
      p,
      3,
      {},
      outcome,
      {},
      (x) => assemble(url, [...history], x),
      async () => ({
        stop_reason: "end_turn",
        content: [
          {
            type: "text",
            text: JSON.stringify({
              outcome: "success",
              kept: [1, id].map((log_id) => ({
                log_id,
                feature_id: "f1",
                intent: "a",
                content_varies: false,
              })),
              repeatable: true,
              repeat_reason: "ok",
              result_summary: "ok",
            }),
          },
        ],
      }),
    );
  await expect(submit(4)).rejects.toThrow();
  expect(assemble(url, [...history], await submit(3)).steps).toHaveLength(2);
});
