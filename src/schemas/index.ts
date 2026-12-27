import { z } from "zod";
import { existsSync, readFileSync, writeFileSync, renameSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const stages = {
  brief: [[], ["brief"]],
  "feature-map": [["brief"], ["feature-map"]],
  selection: [["feature-map"], ["selection"]],
  requirements: [["feature-map", "selection"], ["requirements"]],
  inputs: [["requirements"], ["inputs"]],
  scenario: [
    ["feature-map", "selection", "inputs", "permissions"],
    ["scenario"],
  ],
  script: [["scenario", "brief"], ["script"]],
  replay: [
    ["scenario", "script", "inputs"],
    ["raw.mp4", "action-log"],
  ],
  "edit-plan": [["raw.mp4", "action-log", "script", "brief"], ["edit-plan"]],
  render: [
    ["raw.mp4", "action-log", "edit-plan", "script", "brief"],
    ["final.mp4", "render-map"],
  ],
  review: [
    ["final.mp4", "render-map", "feature-map", "selection", "inputs", "script"],
    ["review"],
  ],
} as const;
export type Stage = keyof typeof stages;
export const ids = Object.keys(stages) as Stage[],
  stage = z.enum(ids);
const s = z.string(),
  t = s.min(1),
  b = z.boolean(),
  n = z.int().nonnegative(),
  pos = n.positive(),
  a = z.array,
  o = z.strictObject;
const url = z
  .url({ protocol: /^https?$/ })
  .refine((x) => !new URL(x).username && !new URL(x).password);
const fid = s.regex(/^f\d+$/),
  sid = s.regex(/^s\d+$/),
  lid = s.regex(/^l\d+$/),
  mid = s.regex(/^m\d+$/),
  pid = s.regex(/^p\d+$/),
  name = s
    .regex(/^[a-z_]+$/)
    .refine((x) => !Object.hasOwn(Object.prototype, x));
const mode = z.enum(["direct", "replay"]),
  pattern = t.refine((x) => {
    try {
      new RegExp(x);
      return true;
    } catch {
      return false;
    }
  });
export type Target = {
  role: string;
  name?: string;
  use_name: boolean;
  scope: Target[];
  nth: number;
};
export const locator: z.ZodType<Target> = o({
  role: t,
  name: s.optional(),
  use_name: b,
  get scope(): z.ZodArray<typeof locator> {
    return a(locator);
  },
  nth: n,
});
const timeout_ms = pos.max(120000);
export const condition = z.union([
  o({ kind: z.enum(["visible", "hidden"]), target: locator, timeout_ms }),
  o({
    kind: z.literal("text_stable"),
    target: locator,
    timeout_ms,
    quiet_ms: n,
  }),
  o({ kind: z.literal("idle"), timeout_ms, quiet_ms: n }),
  o({ kind: z.literal("url"), pattern, timeout_ms }),
]);
const point = { x: z.number(), y: z.number() },
  box = o({ ...point, w: z.number().positive(), h: z.number().positive() }),
  time = { t_start_ms: n, t_end_ms: n };
export const step = o({
  id: sid,
  feature_id: fid,
  action: z.enum([
    "open",
    "click",
    "fill",
    "press",
    "select",
    "hover",
    "scroll",
    "wait",
  ]),
  target: locator.optional(),
  url: url.optional(),
  value: s.optional(),
  value_ref: name.optional(),
  key: t.optional(),
  until: condition.optional(),
  intent: t,
  content_varies: b,
  permission_id: pid.optional(),
}).refine((x) => {
  if (x.content_varies && x.target?.use_name) return false;
  if (
    x.value_ref !== undefined &&
    (x.action !== "fill" || x.value !== undefined)
  )
    return false;
  switch (x.action) {
    case "open":
      return !!x.url;
    case "wait":
      return !!x.until;
    case "press":
      return !!x.key;
    case "fill":
      return !!x.target && (!!x.value_ref || x.value !== undefined);
    case "select":
      return !!x.target && x.value !== undefined;
    default:
      return !!x.target;
  }
});
const hashes = z.record(s, s.regex(/^[0-9a-f]{64}$/));
const status = o({
  status: z.enum(["pending", "running", "done", "failed", "waiting_user"]),
  attempts: n,
  error: s.optional(),
  input_hashes: hashes,
  output_hashes: hashes,
});
const unique = (xs: { id: string }[]) =>
  new Set(xs.map((x) => x.id)).size === xs.length;
export const schemas = {
  brief: o({
    url,
    goal: t,
    audience: t,
    language: t,
    tone: t,
    emphasis: a(s),
    avoid: a(s),
    notes: a(s),
    allow_zoom: b.optional(),
  }),
  "feature-map": o({
    url,
    features: a(
      o({
        id: fid,
        name: t,
        description: t,
        entry: o({ url, how: t }),
        needs_login: b,
        state_changing: b,
        evidence: t,
      }),
    ).refine(unique),
    unexplored: a(s),
  }),
  selection: o({ feature_ids: a(fid).min(1) }),
  requirements: o({
    inputs: a(
      o({
        name,
        label: t,
        description: t,
        feature_id: fid,
        sensitive: b,
        required: b,
        example: s.optional(),
      }),
    ).refine((xs) => new Set(xs.map((x) => x.name)).size === xs.length),
    mask_candidates: a(
      o({ id: mid, description: t, target: locator, reason: t }),
    ).refine(unique),
    permissions_needed: a(o({ description: t, reason: t })),
  }),
  inputs: o({
    values: z.record(name, s),
    sensitive_names: a(name),
    mask_ids: a(mid),
  }).refine((x) => x.sensitive_names.every((k) => !(k in x.values))),
  scenario: o({
    start_url: url,
    mode,
    mode_reason: s.optional(),
    steps: a(step).min(1).refine(unique),
    result_summary: t,
  }),
  script: o({
    language: t,
    title: t,
    lines: a(
      o({
        id: lid,
        step_ids: a(sid).min(1),
        text: t.refine((x) => [...x].length <= 40 && !x.includes("\n")),
      }),
    )
      .min(1)
      .refine(unique),
  }),
  "action-log": o({
    video: o({ width: pos, height: pos, fps: pos, duration_ms: pos }),
    mode,
    entries: a(
      o({
        ...time,
        step_id: sid.optional(),
        keep: b,
        action: t,
        pointer: o(point).optional(),
        target_box: box.optional(),
        value_ref: name.optional(),
      }),
    ),
    pointer_path: a(o({ t_ms: n, ...point })),
    masks: a(
      o({ mask_id: t, samples: a(o({ t_ms: n, box: box.nullable() })) }),
    ),
    line_times: a(o({ line_id: lid, ...time })),
  }),
  "edit-plan": o({
    ops: a(
      z.union([
        o({ type: z.literal("cut"), ...time, reason: t }),
        o({
          type: z.enum(["zoom", "highlight"]),
          ...time,
          region: box,
          reason: t,
        }),
      ]),
    ),
  }),
  "render-map": o({
    source_frames: pos,
    removed: a(o({ start_frame: n, end_frame: pos })),
  }).refine(({ source_frames, removed }) =>
    removed.every(
      ({ start_frame, end_frame }, i) =>
        start_frame >= (removed[i - 1]?.end_frame ?? 0) &&
        start_frame < end_frame &&
        end_frame < source_frames,
    ),
  ),
  review: o({
    verdict: z.enum(["pass", "fail"]),
    checks: a(
      o({
        id: z.enum(["feature_complete", "no_exposure", "subtitles_match"]),
        pass: b,
        evidence: t,
      }),
    )
      .length(3)
      .refine(unique),
    issues: a(o({ description: t, t_ms: a(n), rerun_from: stage })),
  }).refine((x) => (x.verdict === "pass") === x.checks.every((c) => c.pass)),
  state: o({
    url,
    created_at: z.iso.datetime(),
    force_direct: b,
    stages: z.record(stage, status),
  }),
  config: o({
    model: t,
    effort: t,
    video: o({
      width: z.literal(1920),
      height: z.literal(1080),
      fps: z.literal(30),
    }),
    headless: b,
    limits: o({
      tool_calls: o({
        communicator: pos,
        "reverse-engineer": pos,
        "scenario-finder": pos,
      }),
      stage_attempts: pos,
      replay_mismatches: pos,
      wait_timeout_ms: timeout_ms,
    }),
    pacing: o({ min_step_ms: n, type_ms_per_char: n, read_ms_per_char: n }),
    frames: o({ interval_ms: pos, width: pos }),
    subtitle_font: t,
    ffmpeg_path: t,
  }),
  permissions: o({
    allowed_origins: a(url.refine((x) => new URL(x).origin === x)),
    allow: a(
      o({
        id: pid,
        description: t,
        actions: a(t).min(1),
        name_pattern: pattern.optional(),
        url_pattern: pattern.optional(),
        granted_at: t,
        granted_by: z.enum(["file", "prompt"]),
      }).refine((x) => !!(x.name_pattern || x.url_pattern)),
    ).refine(unique),
  }),
  pending: o({
    stage,
    kind: z.enum(["input", "permission", "limit", "login", "blocked", "error"]),
    message: t,
    how_to_resume: t,
  }),
};
export type Key = keyof typeof schemas;
export type Data<K extends Key> = z.infer<(typeof schemas)[K]>;
export const brief = (url: string) =>
  schemas.brief.parse({
    url,
    goal: "서비스의 주요 기능 소개",
    audience: "처음 쓰는 사용자",
    language: "ko",
    tone: "간결한 설명체",
    emphasis: [],
    avoid: [],
    notes: [],
  });
export const config = () =>
  schemas.config.parse({
    model: "claude-opus-5-6",
    effort: "medium",
    video: { width: 1920, height: 1080, fps: 30 },
    headless: true,
    limits: {
      tool_calls: {
        communicator: 10,
        "reverse-engineer": 60,
        "scenario-finder": 80,
      },
      stage_attempts: 3,
      replay_mismatches: 2,
      wait_timeout_ms: 30000,
    },
    pacing: { min_step_ms: 800, type_ms_per_char: 40, read_ms_per_char: 70 },
    frames: { interval_ms: 2000, width: 1280 },
    subtitle_font: "C:/Windows/Fonts/malgun.ttf",
    ffmpeg_path: "tools/ffmpeg/bin/ffmpeg.exe",
  });
export const initial = (url: string) =>
  schemas.state.parse({
    url,
    created_at: new Date().toISOString(),
    force_direct: false,
    stages: Object.fromEntries(
      ids.map((i) => [
        i,
        { status: "pending", attempts: 0, input_hashes: {}, output_hashes: {} },
      ]),
    ),
  });
export const filename = (k: string) => (k.endsWith(".mp4") ? k : k + ".json");
export class Project {
  constructor(public dir: string) {}
  path(k: string) {
    return join(this.dir, filename(k));
  }
  has(k: string) {
    return existsSync(this.path(k));
  }
  read<K extends Key>(k: K): Data<K> {
    return schemas[k].parse(
      JSON.parse(readFileSync(this.path(k), "utf8").replace(/^\uFEFF/, "")),
    ) as Data<K>;
  }
  write<K extends Key>(k: K, data: unknown) {
    const x = schemas[k].parse(data) as Data<K>;
    this.check(k, x);
    const path = this.path(k);
    writeFileSync(path + ".tmp", JSON.stringify(x, null, 2) + "\n");
    renameSync(path + ".tmp", path);
    return x;
  }
  check(k: Key, x: Data<Key>) {
    if (k === "selection") {
      const features = this.read("feature-map").features;
      if (
        !(x as Data<"selection">).feature_ids.every((id) =>
          features.some((f) => f.id === id),
        )
      )
        throw Error("기능 id 오류");
    }
    if (k === "inputs") {
      const req = this.read("requirements"),
        v = x as Data<"inputs">;
      if (
        !v.mask_ids.every((id) =>
          req.mask_candidates.some((m) => m.id === id),
        ) ||
        !Object.keys(v.values).every((name) =>
          req.inputs.some((i) => i.name === name && !i.sensitive),
        ) ||
        !v.sensitive_names.every((name) =>
          req.inputs.some((i) => i.name === name && i.sensitive),
        ) ||
        req.inputs.some(
          (i) =>
            i.required &&
            !(i.sensitive
              ? v.sensitive_names.includes(i.name)
              : v.values[i.name]),
        )
      )
        throw Error("입력값 오류");
    }
    if (k === "script") {
      const steps = this.read("scenario").steps.map((x) => x.id);
      let last = -1;
      for (const line of (x as Data<"script">).lines)
        line.step_ids.forEach((id, i) => {
          const at = steps.indexOf(id);
          if (at <= last || (i && at !== last + 1))
            throw Error("대본 동작 순서 오류");
          last = at;
        });
    }
    if (k === "edit-plan") {
      const { video, entries } = this.read("action-log"),
        { ops } = x as Data<"edit-plan">;
      for (const op of ops) {
        const overlaps = (e: { t_start_ms: number; t_end_ms: number }) =>
          e.t_start_ms < op.t_end_ms && op.t_start_ms < e.t_end_ms;
        if (
          op.t_start_ms >= op.t_end_ms ||
          op.t_end_ms > video.duration_ms ||
          ops.some((e) => e !== op && op.type === e.type && overlaps(e))
        )
          throw Error("구간 오류");
        if (op.type === "cut") {
          if (entries.some(overlaps)) throw Error("동작 삭제 불가");
        } else {
          const { x, y, w, h } = op.region;
          if (x < 0 || y < 0 || x + w > video.width || y + h > video.height)
            throw Error("영역 오류");
        }
      }
    }
  }
  hashes(id: Stage, side: 0 | 1 = 0) {
    return Object.fromEntries(
      stages[id][side]
        .filter((k) => this.has(k))
        .map((k) => [
          filename(k),
          createHash("sha256")
            .update(
              id === "feature-map" && k === "brief"
                ? this.read(k).url
                : readFileSync(this.path(k)),
            )
            .digest("hex"),
        ]),
    );
  }
  rerun(state: Data<"state">, from: Stage) {
    for (const id of ids) {
      const st = state.stages[id];
      if (ids.indexOf(id) < ids.indexOf(from)) {
        st.input_hashes = this.hashes(id);
        // An explicit restart may reuse a previously successful output after
        // an interrupted review loop, but never skip a permission/input pause.
        if (
          (st.status === "running" || st.status === "pending") &&
          stages[id][1].every(
            (k) => st.output_hashes[filename(k)] && this.has(k),
          )
        ) {
          for (const key of stages[id][1])
            if (!key.endsWith(".mp4"))
              this.check(key as Key, this.read(key as Key));
          st.status = "done";
        }
      } else
        Object.assign(st, { status: "pending", attempts: 0, error: undefined });
    }
  }
  plan(state: Data<"state">) {
    const dirty = new Set<string>(),
      list: Stage[] = [];
    for (const id of ids) {
      const st = state.stages[id],
        h = this.hashes(id);
      if (
        st.status === "done" &&
        stages[id][1].every((k) => this.has(k)) &&
        stages[id][0].every(
          (k) =>
            !dirty.has(k) && h[filename(k)] === st.input_hashes[filename(k)],
        )
      )
        continue;
      if (
        (id === "selection" || id === "inputs") &&
        !dirty.has(stages[id][0][0])
      ) {
        if (this.has(id) && !(st.status === "waiting_user" && !st.error)) {
          try {
            this.check(id, this.read(id));
            Object.assign(st, {
              status: "done",
              input_hashes: h,
              output_hashes: this.hashes(id, 1),
            });
            continue;
          } catch {}
        }
        st.status = "waiting_user";
      }
      list.push(id);
      stages[id][1].forEach((k) => dirty.add(k));
    }
    return list;
  }
}
