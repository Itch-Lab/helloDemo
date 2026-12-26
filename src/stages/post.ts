import { readFileSync } from "node:fs";
import { join } from "node:path";
import { generate } from "../llm/index.js";
import { schemas } from "../schemas/index.js";
import { selected } from "./explore.js";
import { frames } from "../renderer/index.js";
import type { Run } from "../orchestrator/index.js";
function images(p: Run, kind: "raw" | "final") {
  return frames(p, kind).flatMap((t) => [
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
  const input = {
    entries,
    line_times,
    video,
    brief: p.read("brief"),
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
  p.write("edit-plan", plan);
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
    { masks, features, sensitive_names, script: p.read("script") },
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
