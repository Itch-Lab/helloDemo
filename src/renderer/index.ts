import { execFileSync } from "node:child_process";
import {
  existsSync,
  writeFileSync,
  readdirSync,
  unlinkSync,
  mkdirSync,
  renameSync,
  copyFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Run } from "../orchestrator/index.js";
import type { Data } from "../schemas/index.js";
import {
  applyZoomPreference,
  cursorFilter,
  cursorStrip,
  sumFilters,
  zoomFilter,
} from "./motion.js";
import { detectStills, renderMap, trimStills, trimmedTime } from "./still.js";
export { sumFilters };
export type Log = Data<"action-log">;
type Range = { t_start_ms: number; t_end_ms: number };
export function verifyBuild(version: string) {
  const line = version.split("\n").find((x) => x.startsWith("configuration:"));
  if (!line || /--enable-(gpl|nonfree)/.test(line))
    throw Error("LGPL 빌드 필요");
}
export function ffmpeg(p: Run) {
  const path = resolve(
    fileURLToPath(new URL("../../", import.meta.url)),
    p.cfg.ffmpeg_path,
  );
  verifyBuild(
    execFileSync(path, ["-version"], { encoding: "utf8", windowsHide: true }),
  );
  return path;
}
export function ff(p: Run, args: string[], input?: Buffer) {
  return execFileSync(ffmpeg(p), ["-v", "error", "-y", ...args], {
    cwd: p.dir,
    windowsHide: true,
    input,
    stdio: [input ? "pipe" : "ignore", "pipe", "pipe"],
    maxBuffer: 64 * 1024 * 1024,
  });
}
export const encode = [
  "-an",
  "-pix_fmt",
  "yuv420p",
  "-c:v",
  "libopenh264",
  "-b:v",
  "12M",
  "-movflags",
  "+faststart",
];
export function cuts(log: Log, plan: Data<"edit-plan">) {
  const sorted = [
    ...log.entries.filter((x) => !x.keep),
    ...plan.ops.filter((x) => x.type === "cut"),
  ].sort((a, b) => a.t_start_ms - b.t_start_ms);
  const result: Range[] = [];
  for (const { t_start_ms, t_end_ms } of sorted) {
    const last = result.at(-1);
    if (last && last.t_end_ms >= t_start_ms)
      last.t_end_ms = Math.max(last.t_end_ms, t_end_ms);
    else result.push({ t_start_ms, t_end_ms });
  }
  return result;
}
export function finalTime(t: number, ranges: Range[]) {
  return (
    t -
    ranges.reduce(
      (sum, r) => sum + Math.max(0, Math.min(r.t_end_ms, t) - r.t_start_ms),
      0,
    )
  );
}
const between = (a: number, b: number) =>
  "gte(t," + a / 1000 + ")*lt(t," + b / 1000 + ")";
const on = (a: number, b: number) => ":enable='" + between(a, b) + "'";
function masking(log: Log, input = "[0:v]null") {
  let graph = "";
  const bands = log.masks
    .filter((m) => m.mask_id.startsWith("contact-"))
    .flatMap((m) => m.samples.filter((s) => s.box && s.box.h >= 100));
  for (const { samples, mask_id } of log.masks) {
    for (let j = 0; j < samples.length; j++) {
      let { t_ms, box } = samples[j];
      if (!box) continue;
      while (
        j + 1 < samples.length &&
        JSON.stringify(box) === JSON.stringify(samples[j + 1].box)
      )
        j++;
      // Do not let a contact line inside a document extend into another pane.
      if (mask_id.startsWith("contact-") && box.h < 100) {
        const line = box;
        const band = bands.find(
          (s) =>
            Math.abs(s.t_ms - t_ms) < 200 &&
            s.box &&
            line.y >= s.box.y &&
            line.y + line.h <= s.box.y + s.box.h &&
            line.x + line.w / 2 >= s.box.x &&
            line.x + line.w / 2 <= s.box.x + s.box.w,
        )?.box;
        if (band)
          box = {
            ...line,
            x: Math.max(line.x, band.x),
            w:
              Math.min(line.x + line.w, band.x + band.w) -
              Math.max(line.x, band.x),
          };
      }
      const x = Math.max(0, Math.floor((box.x - 8) / 2) * 2),
        y = Math.max(0, Math.floor((box.y - 8) / 2) * 2);
      const w =
          Math.min(log.video.width, Math.ceil((box.x + box.w + 8) / 2) * 2) - x,
        h =
          Math.min(log.video.height, Math.ceil((box.y + box.h + 8) / 2) * 2) -
          y;
      if (w < 2 || h < 2) continue;
      const time = on(
        Math.max(0, t_ms - (mask_id.startsWith("contact-") ? 175 : 450)),
        (samples[j + 1]?.t_ms ?? log.video.duration_ms) +
          (samples[j + 1]?.box ? 0 : 550),
      );
      graph += ",drawbox=" + [x, y, w, h, "white", "fill"].join(":") + time;
    }
  }
  if (!graph) return input;
  // Construct one binary mask for all samples. Chaining split/overlay per
  // rectangle causes an exponential number of frame requests in FFmpeg.
  return (
    input +
    ",format=yuv420p,split=3[base][soft][map];" +
    "[soft]scale=240:136,gblur=sigma=3:steps=2,scale=1920:1080[blur];" +
    "[map]lutyuv=y=0:u=0:v=0" +
    graph +
    ",lutyuv=y=val*2:u=val*2:v=val*2[mask];" +
    "[base][blur][mask]maskedmerge"
  );
}
function runGraph(
  p: Run,
  input: string,
  graph: string,
  args: string[],
  cursor = false,
) {
  writeFileSync(join(p.dir, "filters.txt"), graph + "[out]");
  return ff(
    p,
    [
      "-i",
      input,
      ...(cursor
        ? [
            "-f",
            "image2pipe",
            "-framerate",
            "30",
            "-c:v",
            "png",
            "-i",
            "pipe:0",
          ]
        : []),
      "-filter_complex_threads",
      "4",
      "-/filter_complex",
      "filters.txt",
      "-map",
      "[out]",
      ...args,
    ],
    cursor ? cursorStrip() : undefined,
  );
}
export function render(p: Run) {
  const log = p.read("action-log"),
    plan = applyZoomPreference(p.read("edit-plan"), p.read("brief")),
    script = p.read("script");
  p.check("edit-plan", plan);
  const ranges = cuts(log, plan);
  let g = masking(log);

  for (const op of plan.ops) {
    if (op.type !== "highlight") continue;
    const { x, y, w, h } = op.region;
    g +=
      ",drawbox=" +
      [x, y, w, h, "yellow", 6].join(":") +
      on(op.t_start_ms, op.t_end_ms);
  }
  if (ranges.length)
    g +=
      ",select='not(" +
      sumFilters(ranges.map((r) => between(r.t_start_ms, r.t_end_ms))) +
      ")',setpts=N/(" +
      log.video.fps +
      "*TB)";
  const time = (ms: number) => finalTime(ms, ranges);
  const pointer = cursorFilter(log, time);
  g += pointer + zoomFilter(plan, time);
  copyFileSync(p.cfg.subtitle_font, join(p.dir, "subtitle.ttf"));
  try {
    for (const l of log.line_times) {
      const text = script.lines.find((x) => x.id === l.line_id)?.text;
      if (!text) throw Error("자막 id 오류");
      writeFileSync(join(p.dir, l.line_id + ".txt"), text);
      g +=
        ",drawtext=fontfile=subtitle.ttf:textfile=" +
        l.line_id +
        ".txt:expansion=none:fontsize=42:fontcolor=white:box=1:boxcolor=black@0.80:boxborderw=18:x=(w-text_w)/2:y=h-130" +
        on(finalTime(l.t_start_ms, ranges), finalTime(l.t_end_ms, ranges));
    }
    // Measure the composed scene, then drop frames after all time-based effects.
    const metadata = runGraph(
      p,
      "raw.mp4",
      g + detectStills,
      ["-an", "-f", "null", "-"],
      !!pointer,
    );
    const map = renderMap(metadata.toString("utf8"), log.video.fps);
    runGraph(
      p,
      "raw.mp4",
      g + trimStills(map, log.video.fps),
      [...encode, "rendering.mp4"],
      !!pointer,
    );
    p.write("render-map", map);
    renameSync(join(p.dir, "rendering.mp4"), p.path("final.mp4"));
  } finally {
    unlinkSync(join(p.dir, "subtitle.ttf"));
    for (const l of log.line_times) {
      const file = join(p.dir, l.line_id + ".txt");
      if (existsSync(file)) unlinkSync(file);
    }
  }
}
export function frames(p: Run, kind: "raw" | "final") {
  const log = p.read("action-log"),
    raw = kind === "raw",
    ranges = raw ? [] : cuts(log, p.read("edit-plan"));
  const dir = join(p.dir, "frames", kind),
    { width, interval_ms } = p.cfg.frames;
  mkdirSync(dir, { recursive: true });
  for (const file of readdirSync(dir))
    if (/^\d+\.jpg$/.test(file)) unlinkSync(join(dir, file));
  const map = raw ? undefined : p.read("render-map");
  const time = (t: number) =>
    map ? trimmedTime(map, log.video.fps, finalTime(t, ranges)) : t;
  const duration = map
    ? trimmedTime(map, log.video.fps)
    : log.video.duration_ms;
  const times = new Set<number>();
  for (let t = 0; t < duration; t += interval_ms) times.add(t);
  for (const e of log.entries)
    if (e.keep) times.add(Math.min(duration - 1, time(e.t_end_ms)));
  // A short caption can fit entirely between two regular samples.
  if (!raw)
    for (const line of log.line_times) {
      const start = time(line.t_start_ms),
        end = time(line.t_end_ms);
      if (end > start && ![...times].some((t) => t >= start && t + 100 < end))
        times.add(Math.floor((start + end) / 2));
    }
  const groups = new Map<number, number[]>();
  for (const t of [...times].sort((a, b) => a - b)) {
    const n = Math.min(
      (map ? Math.round : Math.ceil)((duration * log.video.fps) / 1000) - 1,
      Math.ceil((t * log.video.fps) / 1000),
    );
    groups.set(n, [...(groups.get(n) ?? []), t]);
  }
  const selected =
    "[0:v]select='" +
    sumFilters([...groups.keys()].map((n) => "eq(n," + n + ")")) +
    "'";
  const g =
    (raw ? masking(log, selected) : selected) + ",scale=" + width + ":-2";
  runGraph(p, kind + ".mp4", g, [
    "-fps_mode",
    "vfr",
    "-q:v",
    "3",
    "frames/" + kind + "/tmp%d.jpg",
  ]);
  let index = 0;
  for (const group of groups.values()) {
    const temp = join(dir, "tmp" + ++index + ".jpg");
    for (const t of group) copyFileSync(temp, join(dir, t + ".jpg"));
    unlinkSync(temp);
  }
  return [...times].sort((a, b) => a - b);
}
