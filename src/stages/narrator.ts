import { generate } from "../llm/index.js";
import { schemas } from "../schemas/index.js";
import type { Run } from "../orchestrator/index.js";
import { selected } from "./explore.js";
export async function script(p: Run) {
  const { steps, result_summary } = p.read("scenario"),
    brief = p.read("brief");
  const input = {
    steps: steps.map(({ id, feature_id, action, intent, content_varies }) => ({
      id,
      feature_id,
      action,
      intent,
      content_varies,
    })),
    result_summary,
    brief,
    features: selected(p).map(({ name, description }) => ({
      name,
      description,
    })),
  };
  const result = await generate(p, 4, input, schemas.script, {}, (x) => {
    if (x.language !== brief.language) throw Error("자막 언어 오류");
    p.check("script", x);
  });
  p.write("script", result);
}
