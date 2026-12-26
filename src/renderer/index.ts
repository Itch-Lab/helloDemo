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
export function ff(p: Run, args: string[]) {
  return execFileSync(ffmpeg(p), ["-v", "error", "-y", ...args], {
    cwd: p.dir,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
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
function masking(log: Log) {
  let graph = "[0:v]null";
  let i = 0;
  for (const { samples } of log.masks) {
    for (let j = 0; j < samples.length; j++) {
      const { t_ms, box } = samples[j];
      if (!box) continue;
      while (
        j + 1 < samples.length &&
        JSON.stringify(box) === JSON.stringify(samples[j + 1].box)
      )
        j++;
      const x = Math.max(0, Math.floor((box.x - 8) / 2) * 2),
        y = Math.max(0, Math.floor((box.y - 8) / 2) * 2);
      const w =
          Math.min(log.video.width, Math.ceil((box.x + box.w + 8) / 2) * 2) - x,
        h =
          Math.min(log.video.height, Math.ceil((box.y + box.h + 8) / 2) * 2) -
          y;
      if (w < 2 || h < 2) continue;
      const time = on(
        Math.max(0, t_ms - 100),
        samples[j + 1]?.t_ms ?? log.video.duration_ms,
      );
      graph +=
        ",split[a" +
        i +
        "][b" +
        i +
        "];[b" +
        i +
        "]crop=" +
        [w, h, x, y].join(":") +
        ",gblur=sigma=24:steps=3[c" +
        i +
        "];[a" +
        i +
        "][c" +
        i +
        "]overlay=" +
        x +
        ":" +
        y +
        time;
      i++;
    }
  }
  return graph;
}
function runGraph(p: Run, input: string, graph: string, args: string[]) {
  writeFileSync(join(p.dir, "filters.txt"), graph + "[out]");
  ff(p, [
    "-i",
    input,
    "-filter_complex_threads",
    "4",
    "-/filter_complex",
    "filters.txt",
    "-map",
    "[out]",
    ...args,
  ]);
}
export function render(p: Run) {
  const log = p.read("action-log"),
    plan = p.read("edit-plan"),
    script = p.read("script");
  p.check("edit-plan", plan);
  const ranges = cuts(log, plan);
  let g = masking(log);
  const path = log.pointer_path;
  for (const [i, pt] of path.entries()) {
    const time = on(pt.t_ms, path[i + 1]?.t_ms ?? log.video.duration_ms);
    g +=
      ",drawbox=" +
      [pt.x - 5, pt.y - 5, 12, 12, "black", "fill"].join(":") +
      time +
      ",drawbox=" +
      [pt.x - 3, pt.y - 3, 8, 8, "white", "fill"].join(":") +
      time;
  }
  for (const e of log.entries)
    if (e.pointer && e.action === "click") {
      const { x, y } = e.pointer;
      g +=
        ",drawbox=" +
        [x - 18, y - 18, 36, 36, "0x23ceff", 4].join(":") +
        on(e.t_start_ms, e.t_start_ms + 350);
    }
  for (const [i, op] of plan.ops.entries()) {
    if (op.type === "cut") continue;
    const { x, y, w, h } = op.region,
      time = on(op.t_start_ms, op.t_end_ms);
    if (op.type === "highlight")
      g += ",drawbox=" + [x, y, w, h, "yellow", 6].join(":") + time;
    else {
      const scale = Math.min(1, Math.max(w / 1920, h / 1080));
      const W = Math.max(2, Math.round(960 * scale) * 2),
        H = Math.max(2, Math.round(540 * scale) * 2);
      const crop = [
        W,
        H,
        Math.max(0, Math.min(1920 - W, x + (w - W) / 2)),
        Math.max(0, Math.min(1080 - H, y + (h - H) / 2)),
      ];
      g +=
        ",split[u" +
        i +
        "][v" +
        i +
        "];[v" +
        i +
        "]crop=" +
        crop.join(":") +
        ",scale=1920:1080[z" +
        i +
        "];[u" +
        i +
        "][z" +
        i +
        "]overlay=0:0" +
        time;
    }
  }
  if (ranges.length)
    g +=
      ",select='not(" +
      ranges.map((r) => between(r.t_start_ms, r.t_end_ms)).join("+") +
      ")',setpts=N/(" +
      log.video.fps +
      "*TB)";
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
    runGraph(p, "raw.mp4", g, [...encode, "rendering.mp4"]);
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
  const duration = finalTime(log.video.duration_ms, ranges);
  const times = new Set<number>();
  for (let t = 0; t < duration; t += interval_ms) times.add(t);
  for (const e of log.entries)
    if (e.keep)
      times.add(Math.min(duration - 1, finalTime(e.t_end_ms, ranges)));
  const groups = new Map<number, number[]>();
  for (const t of [...times].sort((a, b) => a - b)) {
    const n = Math.min(
      Math.ceil((duration * log.video.fps) / 1000) - 1,
      Math.ceil((t * log.video.fps) / 1000),
    );
    groups.set(n, [...(groups.get(n) ?? []), t]);
  }
  const g =
    (raw ? masking(log) : "[0:v]null") +
    ",select='" +
    [...groups.keys()].map((n) => "eq(n," + n + ")").join("+") +
    "',scale=" +
    width +
    ":-2";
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
