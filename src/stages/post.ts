import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generate } from "../llm/index.js";
import { schemas } from "../schemas/index.js";
import { selected } from "./explore.js";
import { applyZoomPreference } from "../renderer/motion.js";
import { frames } from "../renderer/index.js";
import type { Run } from "../orchestrator/index.js";
function images(p: Run, kind: "raw" | "final") {
  const discarded =
    kind === "raw" ? p.read("action-log").entries.filter((e) => !e.keep) : [];
  return frames(p, kind)
    .filter((t) => !discarded.some((e) => e.t_start_ms <= t && t < e.t_end_ms))
    .flatMap((t) => [
      { type: "text", text: t + " ms" },
      {
        type: "image",
        source: {
          type: "base64",
          media_type: "image/jpeg",
          data: readFileSync(join(p.dir, "frames", kind, t + ".jpg"), "base64"),
        },
      },
    ]);
}
export async function edit(p: Run) {
  const { entries, line_times, video } = p.read("action-log");
  const brief = p.read("brief");
  const input = {
    entries,
    constraints:
      "cut은 wait을 포함한 모든 entries 구간과 조금도 겹칠 수 없습니다. 아래 cut_windows에 나열된 구간 안에서만 가능합니다. 빈 목록이면 cut은 사용하지 마세요. 같은 종류끼리 겹치지 않고 영역은 원본 픽셀 기준 화면 내부여야 합니다. 기록된 마지막 동작의 결과가 충분히 보이게 합니다.",
    cut_windows: entries.flatMap((e, i) => {
      const start = i === 0 ? 0 : entries[i - 1].t_end_ms;
      return e.t_start_ms - start >= 500 ? [{ start, end: e.t_start_ms }] : [];
    }),
    line_times,
    video,
    brief,
    zoom_allowed: brief.allow_zoom === true,
    script: p.read("script"),
  };
  const plan = await generate(
    p,
    5,
    input,
    schemas["edit-plan"],
    {},
    (x) => p.check("edit-plan", x),
    undefined,
    images(p, "raw"),
  );
  p.write("edit-plan", applyZoomPreference(plan, brief));
}
export async function review(p: Run) {
  const { mask_ids, sensitive_names } = p.read("inputs");
  const masks = p
    .read("requirements")
    .mask_candidates.filter((x) => mask_ids.includes(x.id))
    .map((x) => x.description);
  const features = selected(p).map(({ name, description }) => ({
    name,
    description,
  }));
  const result = await generate(
    p,
    6,
    {
      masks: [...masks, "화면의 이메일 주소와 문서 연락처"],
      features,
      sensitive_names,
      script: p.read("script"),
      request: p.read("brief"),
      goals: p
        .read("scenario")
        .steps.map(({ feature_id, intent }) => ({ feature_id, intent })),
      scope:
        "요청서에서 지정한 각 기능의 사용 목적과 순서가 실제 영상에 모두 보이는지 확인하세요. 기능 지도 설명에 나온 부가 기능 중 요청하지 않은 기능은 수행하지 않습니다. 장면 파일의 실제 시각을 각 근거에 명시하세요.",
    },
    schemas.review,
    {},
    (x) => {
      if (x.verdict === "fail" && !x.issues.length)
        throw Error("검수 문제 누락");
    },
    undefined,
    images(p, "final"),
  );
  p.write("review", result);
}
