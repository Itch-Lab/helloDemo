import { brief, config, initial, ids, stages, Project } from "../src/schemas";
import { writeFileSync } from "node:fs";
export const url = "https://example.org",
  feature = {
    id: "f1",
    name: "a",
    description: "a",
    entry: { url, how: "a" },
    needs_login: false,
    state_changing: false,
    evidence: "a",
  };
export const data = {
  brief: brief(url),
  "feature-map": {
    url,
    features: [feature, { ...feature, id: "f2" }],
    unexplored: [],
  },
  selection: { feature_ids: ["f1"] },
  requirements: { inputs: [], mask_candidates: [], permissions_needed: [] },
  inputs: { values: {}, sensitive_names: [], mask_ids: [] },
  scenario: {
    start_url: url,
    mode: "replay",
    steps: [
      {
        id: "s1",
        feature_id: "f1",
        action: "open",
        url,
        intent: "a",
        content_varies: false,
      },
    ],
    result_summary: "a",
  },
  script: {
    language: "ko",
    title: "a",
    lines: [{ id: "l1", step_ids: ["s1"], text: "a" }],
  },
  "action-log": {
    video: { ...config().video, duration_ms: 1000 },
    mode: "replay",
    entries: [
      {
        step_id: "s1",
        keep: true,
        action: "open",
        t_start_ms: 0,
        t_end_ms: 500,
      },
    ],
    pointer_path: [],
    masks: [],
    line_times: [],
  },
  "edit-plan": { ops: [] },
  "render-map": { source_frames: 30, removed: [] },
  review: {
    verdict: "pass",
    checks: ["no_exposure", "subtitles_match", "feature_complete"].map(
      (id) => ({ id, pass: true, evidence: "0" }),
    ),
    issues: [],
  },
  state: initial(url),
  config: config(),
  permissions: { allowed_origins: [], allow: [] },
  pending: {
    kind: "login",
    stage: "scenario",
    message: "a",
    how_to_resume: "a",
  },
};
export const fake = Object.fromEntries(
  ids.map((id) => [
    id,
    (p: Project) => {
      for (const k of stages[id][1])
        if (k === "raw.mp4" || k === "final.mp4")
          writeFileSync(p.path(k), "test");
        else p.write(k, data[k]);
    },
  ]),
);
