import { PNG } from "pngjs";
import type { Data } from "../schemas/index.js";

type Log = Data<"action-log">;
type Point = Log["pointer_path"][number];
type Plan = Data<"edit-plan">;
const size = 112,
  center = size / 2,
  pulseFrames = 15;

export function applyZoomPreference(plan: Plan, brief: Data<"brief">) {
  return brief.allow_zoom === true
    ? plan
    : { ops: plan.ops.filter((op) => op.type !== "zoom") };
}

// The arrow's tip is the hotspot. Draw one strip of sprites for the whole video.
const arrow = [
  [0, 0],
  [3, 35],
  [11, 27],
  [19, 44],
  [27, 40],
  [19, 24],
  [31, 23],
];
function arrowDistance(x: number, y: number) {
  let inside = false,
    d = Infinity;
  for (const [i, [ax, ay]] of arrow.entries()) {
    const [bx, by] = arrow[(i + 1) % arrow.length];
    if (ay > y !== by > y && x < ax + ((bx - ax) * (y - ay)) / (by - ay))
      inside = !inside;
    const u = bx - ax,
      v = by - ay;
    const k = Math.max(
      0,
      Math.min(1, ((x - ax) * u + (y - ay) * v) / (u * u + v * v)),
    );
    d = Math.min(d, Math.hypot(x - ax - u * k, y - ay - v * k));
  }
  return inside ? -d : d;
}
export function cursorStrip() {
  const image = new PNG({ width: size * (pulseFrames + 1), height: size });
  for (let y = -center; y < center; y++)
    for (let x = -center; x < center; x++) {
      const r = Math.hypot(x, y),
        d = arrowDistance(x, y);
      for (let frame = 0; frame <= pulseFrames; frame++) {
        const i = 4 * ((y + center) * image.width + frame * size + x + center);
        const f = (frame - 1) / pulseFrames;
        const edge = Math.abs(r - (14 + 34 * (1 - (1 - f) ** 2)));
        let rgba = [28, 157, 255, r < 24 ? 38 : 0];
        if (frame && edge < 3.5)
          rgba =
            edge < 2.3
              ? [0, 139, 255, 255 * (1 - f * f)]
              : [255, 255, 255, 210 * (1 - f)];
        if (d < 5) rgba = [5, 22, 43, (95 * (5 - d)) / 5];
        if (d < 3) rgba = [255, 255, 255, Math.round(255 * Math.min(1, 3 - d))];
        if (d < 0.5) {
          const a = Math.max(0, d + 0.5);
          rgba = [18 + 237 * a, 29 + 226 * a, 46 + 209 * a, 255];
        }
        image.data.set(rgba, i);
      }
    }
  return PNG.sync.write(image);
}

// Ease between recorded targets, keeping the pointer still during long pauses.
function axis(points: Point[], key: "x" | "y") {
  const terms = [String(points[0][key] - center)];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i];
    const distance = Math.hypot(b.x - a.x, b.y - a.y);
    const ms = Math.min(
      b.t_ms - a.t_ms,
      Math.round(250 + Math.min(360, distance * 0.36)),
    );
    const delta = b[key] - a[key];
    if (!delta) continue;
    const ease =
      ms > 0
        ? "(1-cos(PI*clip((t*1000-" + (b.t_ms - ms) + ")/" + ms + ",0,1)))/2"
        : "gte(t," + b.t_ms / 1000 + ")";
    terms.push("(" + delta + "*" + ease + ")");
  }
  return sumFilters(terms);
}
export function cursorFilter(log: Log, time: (ms: number) => number) {
  const entries = log.entries.filter((e) => e.keep && e.pointer);
  const points: Point[] = [];

  const path = log.pointer_path.length
    ? log.pointer_path
    : entries.map((e) => ({ ...e.pointer!, t_ms: e.t_start_ms }));
  for (const p of path) {
    const t_ms = time(p.t_ms);
    if (time(p.t_ms + 1) === t_ms) continue;
    if (!points.length && t_ms > 0) {
      points.push({
        x: Math.min(log.video.width - 45, p.x + 110),
        y: Math.min(log.video.height - 48, p.y + 75),
        t_ms: 0,
      });
    }
    const action = entries.find((e) => e.t_start_ms === p.t_ms);
    // Allow the viewer to see the target before a click replaces the page.
    const available = t_ms - (points.at(-1)?.t_ms ?? 0);
    if (action?.action === "click" && available >= 250) {
      points.push({
        ...p,
        t_ms: t_ms - Math.min(200, Math.floor(available / 3)),
      });
    }
    points.push({ ...p, t_ms });
    if (action?.action === "fill" && time(action.t_end_ms) - t_ms >= 1100) {
      // Park just below the text field while typing.
      points.push(
        { ...p, t_ms: t_ms + 160 },
        {
          x: p.x + 30,
          y: Math.min(
            log.video.height - 50,
            p.y + (action.target_box?.h ?? 44) / 2 + 22,
          ),
          t_ms: t_ms + 500,
        },
      );
    }
  }
  if (!points.length) return "";
  const clicks = entries
    .filter((e) => e.action === "click")
    .map((e) => Math.ceil((time(e.t_start_ms) * log.video.fps) / 1000));
  // Reset the pulse when a second click lands before the previous one ends.
  const frame = sumFilters(
    clicks.map((start, i) => {
      const end = Math.min(start + pulseFrames, clicks[i + 1] ?? Infinity) - 1;
      return "if(between(n," + start + "," + end + "),n-" + start + "+1,0)";
    }),
  );
  return (
    "[scene];[1:v]loop=loop=-1:size=1:start=0,crop=" +
    size +
    ":" +
    size +
    ":x='" +
    size +
    "*(" +
    frame +
    ")':y=0[mouse];[scene][mouse]overlay=shortest=1:x='" +
    axis(points, "x") +
    "':y='" +
    axis(points, "y") +
    "'"
  );
}

export function zoomFilter(plan: Plan, time: (ms: number) => number) {
  const zooms: string[] = [],
    xs: string[] = [],
    ys: string[] = [];
  for (const op of plan.ops) {
    if (op.type !== "zoom") continue;
    const start = time(op.t_start_ms),
      end = time(op.t_end_ms);
    if (end - start < 800) continue;
    const { x, y, w, h } = op.region;
    const factor = Math.min(1.35, 1920 / w, 1080 / h);
    if (factor <= 1) continue;
    const ramp = Math.min(550, Math.floor((end - start) / 3));
    const phase =
      "clip(min(it*1000-" + start + "," + end + "-it*1000)/" + ramp + ",0,1)";
    const progress = "((1-cos(PI*" + phase + "))/2)";
    zooms.push(factor - 1 + "*" + progress);
    // Move towards the center of the requested region without cropping its edges.
    const offset = (side: number, mid: number) =>
      Math.max(0, Math.min(side - side / factor, mid - side / factor / 2));
    xs.push(offset(1920, x + w / 2) + "*" + progress);
    ys.push(offset(1080, y + h / 2) + "*" + progress);
  }
  if (!zooms.length) return "";
  return (
    ",zoompan=z='1+" +
    sumFilters(zooms) +
    "':x='" +
    sumFilters(xs) +
    "':y='" +
    sumFilters(ys) +
    "':d=1:s=1920x1080:fps=30"
  );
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
