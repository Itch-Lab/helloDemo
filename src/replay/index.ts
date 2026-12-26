import { Session, type Step } from "../browser/session.js";
import { Recorder } from "./recorder.js";
import { Pause, type Run } from "../orchestrator/index.js";
import { discover, stableStep } from "../stages/finder.js";
import type { Log } from "../renderer/index.js";
function times(p: Run, log: Log) {
  log.line_times = p.read("script").lines.map((line) => {
    const entries = log.entries.filter(
      (e) => e.keep && e.step_id && line.step_ids.includes(e.step_id),
    );
    return {
      line_id: line.id,
      t_start_ms: entries[0].t_start_ms,
      t_end_ms: entries.at(-1)!.t_end_ms,
    };
  });
}
export async function recordReplay(
  p: Run,
  s: Session,
  resume: (
    p: Run,
    s: Session,
    prefix: Step[],
    reason: string,
  ) => Promise<unknown> = discover,
) {
  const scenario = p.read("scenario"),
    { pacing } = p.cfg;
  await s.perform({ action: "open", url: scenario.start_url });
  const recorder = new Recorder(s),
    lines = p.read("script").lines;
  await recorder.begin();
  const prefix: Step[] = [];
  try {
    for (const recorded of scenario.steps) {
      const step = stableStep(recorded);
      const line = lines.find((l) => l.step_ids.at(-1) === step.id);
      const start =
        recorder.log.entries.find((e) => e.step_id === line?.step_ids[0])
          ?.t_start_ms ?? recorder.now();
      const min = Math.max(
        pacing.min_step_ms,
        line
          ? [...line.text].length * pacing.read_ms_per_char -
              (recorder.now() - start)
          : 0,
      );
      await recorder.action(step, min);
      if (prefix.length === scenario.steps.length - 1) {
        await s.page.waitForTimeout(2500);
        recorder.log.entries.at(-1)!.t_end_ms = recorder.now();
      }
      prefix.push(step);
      p.log("replayed", { step: step.id });
    }
  } catch (e) {
    clearInterval(recorder.timer);
    p.log("mismatch", {
      index: prefix.length,
      reason: e instanceof Error ? e.name : "unknown",
    });
    if (
      e instanceof Pause ||
      !(e instanceof Error) ||
      !/Timeout|시간 초과|찾지 못/.test(e.message)
    )
      throw e;
    if (++p.mismatches >= p.cfg.limits.replay_mismatches) {
      p.state.force_direct = true;
      p.from = "scenario";
      p.save();
    } else {
      await resume(
        p,
        s,
        prefix,
        "대상 또는 대기 조건 불일치 " + scenario.steps[prefix.length].id,
      );
      p.from ??= "script";
    }
    return;
  } finally {
    await recorder.stop();
  }
  times(p, recorder.log);
  await recorder.save();
}
export async function replay(p: Run) {
  if (p.read("scenario").mode === "direct") {
    const log = p.read("action-log");
    if (log.mode !== "direct" || !p.has("raw.mp4"))
      throw Error("직접 녹화 누락");
    times(p, log);
    p.write("action-log", log);
    return;
  }
  const s = await Session.start(p, "replay");
  try {
    await recordReplay(p, s);
  } finally {
    await s.close();
  }
}
