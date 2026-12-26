import { z } from "zod";
import { generate } from "../llm/index.js";
import { brief, schemas, stage } from "../schemas/index.js";
import type { Run } from "../orchestrator/index.js";
export async function communicate(p: Run) {
  let current = p.has("brief") ? p.read("brief") : brief(p.state.url);
  if (!p.message) {
    p.write("brief", current);
    return;
  }
  let changed = false;
  const result = await generate(
    p,
    0,
    { message: p.message, brief: current, url: p.state.url },
    z.strictObject({ answer: z.string() }),
    {
      update_brief: {
        schema: schemas.brief.omit({ url: true }).partial(),
        description: "요청서 수정, notes 추가",
        call: (x) => {
          current = schemas.brief.parse({
            ...current,
            ...x,
            notes: [...current.notes, ...(x.notes ?? [])],
          });
          changed = true;
          return current;
        },
      },
      get_status: {
        schema: z.strictObject({}),
        description: "진행 단계 조회",
        call: () => p.state.stages,
      },
      rerun_from: {
        schema: z.strictObject({ stage, reason: z.string() }),
        description: "재실행 시작 단계 지정",
        call: (x) => {
          if (p.from) throw Error();
          p.from = x.stage;
        },
      },
    },
  );
  if (changed || !p.has("brief")) p.write("brief", current);
  p.say(result.answer);
}
