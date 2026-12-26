import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { Recorder } from "../replay/recorder.js";
import { z } from "zod";
import { Session, type Step } from "../browser/session.js";
import { browserTools, selected, type RecordStep } from "./explore.js";
import { generate } from "../llm/index.js";
import { schemas, type Data } from "../schemas/index.js";
import { Pause, type Run } from "../orchestrator/index.js";
export const outcome = z.strictObject({
  outcome: z.enum(["success", "failed"]),
  kept: z.array(
    z.strictObject({
      log_id: z.int().positive(),
      feature_id: z.string(),
      intent: z.string(),
      content_varies: z.boolean(),
    }),
  ),
  repeatable: z.boolean(),
  repeat_reason: z.string(),
  result_summary: z.string(),
  failure_reason: z.string().optional(),
});
// Named controls can move when a sibling (e.g. a history entry) is inserted.
export function stableStep(step: Step): Step {
  const useLabel = (target: Step["target"]) => {
    if (
      !target?.name ||
      target.use_name ||
      step.content_varies ||
      !["button", "link"].includes(target.role) ||
      /[0-9]/.test(target.name) ||
      target.name.length > 80
    )
      return target;
    return { ...target, use_name: true, nth: 0 };
  };
  const copy = structuredClone(step);
  if (copy.action === "click") copy.target = useLabel(copy.target);
  if (copy.until && "target" in copy.until)
    copy.until.target = useLabel(copy.until.target)!;
  return copy;
}
export function assemble(
  start_url: string,
  history: RecordStep[],
  result: z.infer<typeof outcome>,
  prefix: Step[] = [],
  direct = false,
) {
  let last = 0;
  const steps = [
    ...prefix,
    ...result.kept.map(({ log_id, ...fields }, i) => {
      const record = history[log_id - 1];
      if (!record || log_id <= last) throw Error("기록 번호 오류");
      last = log_id;
      return {
        ...record,
        ...fields,
        id: "s" + (prefix.length + i + 1),
        target: record.target && {
          ...record.target,
          use_name: fields.content_varies ? false : record.target.use_name,
        },
      };
    }),
  ];
  if (steps.at(-1)?.action !== "wait") throw Error("마지막 대기 누락");
  return schemas.scenario.parse({
    start_url,
    steps: steps.map((s) => stableStep(s as Step)),
    mode: direct || !result.repeatable ? "direct" : "replay",
    mode_reason: result.repeat_reason,
    result_summary: result.result_summary,
  });
}
export async function discover(
  p: Run,
  s: Session,
  prefix: Step[] = [],
  mismatch?: string,
  client?: Parameters<typeof generate>[6],
) {
  s.actor = "finder";
  const history: RecordStep[] = [],
    features = selected(p),
    inputs = p.read("inputs"),
    start_url = p.state.url;

  if (!mismatch) await s.perform({ action: "open", url: start_url });
  const rec = new Recorder(s, true);
  await rec.begin();
  let result: z.infer<typeof outcome>;
  try {
    result = await generate(
      p,
      3,
      {
        features,
        inputs,
        start_url,
        prefix,
        mismatch,
        request: p.has("brief") ? p.read("brief") : undefined,
        instructions:
          "이미 시작 화면에 있으므로 observe부터 시작합니다. 선택 순서의 각 기능에 해당하는 log_id를 구분하세요. 주어진 요청의 흐름과 입력값만 사용하고 각 요청을 한 번만 보내세요. 이전 답에서 나온 항목은 해당 화면에서 클릭하고 content_varies를 true로 표시하세요. 외부 이동은 하지 마세요. 답변 완료를 확인할 때 wait_until에 quiet_ms와 충분한 timeout_ms를 주세요. 화면이 바뀐 후에는 새 id를 확인하세요. 필수 대기도 kept에 포함하세요.",
      },
      outcome,
      browserTools(s, history, rec),
      (x) => {
        if (x.outcome === "failed")
          throw new Pause(
            "error",
            p.redact(x.failure_reason || "시나리오 탐색 실패"),
          );
        const scenario = assemble(
          start_url,
          history,
          x,
          prefix,
          p.state.force_direct,
        );
        const ordered = scenario.steps
          .map((t) => t.feature_id)
          .filter((v, i, x) => v !== x[i - 1]);
        if (ordered.join() !== features.map((f) => f.id).join()) throw Error();
      },
      client,
    );
  } finally {
    await rec.stop();
  }
  const scenario = assemble(
    start_url,
    history,
    result,
    prefix,
    p.state.force_direct,
  );
  if (scenario.mode === "direct") {
    if (prefix.length) {
      p.state.force_direct = true;
      p.from = "scenario";
      return result;
    }
    rec.keep(result.kept.map((k) => k.log_id));
    await rec.save();
  }
  const finalScreen = await s.observe();
  writeFileSync(join(p.dir, "scenario-end.png"), finalScreen.screenshot);
  p.log("outcome", {
    outcome: result.outcome,
    actions: history.length,
    kept: result.kept.length,
  });
  p.write("scenario", scenario);
  return result;
}
export async function scenario(p: Run) {
  const s = await Session.start(p, "finder");
  try {
    await discover(p, s);
  } finally {
    await s.close();
  }
}
