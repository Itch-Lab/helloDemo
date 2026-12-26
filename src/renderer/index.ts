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
      sumFilters(ranges.map((r) => between(r.t_start_ms, r.t_end_ms))) +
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
// FFmpeg rejects very deep left-associated sums on long recordings.
export function sumFilters(terms: string[]): string {
  if (terms.length < 2) return terms[0] ?? "0";
  const mid = Math.floor(terms.length / 2);
  return (
    "(" +
    sumFilters(terms.slice(0, mid)) +
    "+" +
    sumFilters(terms.slice(mid)) +
    ")"
  );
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
  // A short caption can fit entirely between two regular samples.
  if (!raw)
    for (const line of log.line_times) {
      const start = finalTime(line.t_start_ms, ranges),
        end = finalTime(line.t_end_ms, ranges);
      if (end > start && ![...times].some((t) => t >= start && t + 100 < end))
        times.add(Math.floor((start + end) / 2));
    }
  const groups = new Map<number, number[]>();
  for (const t of [...times].sort((a, b) => a - b)) {
    const n = Math.min(
      Math.ceil((duration * log.video.fps) / 1000) - 1,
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
