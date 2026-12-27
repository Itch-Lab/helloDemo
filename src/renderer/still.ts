import type { Data } from "../schemas/index.js";
import { sumFilters } from "./motion.js";

type RenderMap = Data<"render-map">;
// Leave a little headroom for adjacent frames with tiny encoding differences.
const holdSeconds = 2.9;
export const detectStills =
  ",scale=480:270:flags=area,format=yuv420p,freezedetect=n=0.0001:d=" +
  holdSeconds +
  // Count every frame, including a freeze with no end marker at EOF.
  ",metadata=mode=add:key=sample:value=1,metadata=mode=print:file=-";

export function renderMap(metadata: string, fps: number): RenderMap {
  const keep = Math.floor(holdSeconds * fps);
  const removed: RenderMap["removed"] = [];
  let count = 0,
    start: number | undefined;
  function finish(end: number) {
    if (start !== undefined && end - start > keep)
      removed.push({
        start_frame: start + Math.ceil(keep / 2),
        end_frame: end - Math.floor(keep / 2),
      });
    start = undefined;
  }
  for (const line of metadata.split(/\r?\n/)) {
    if (line.startsWith("frame:")) count++;
    const event = /^lavfi\.freezedetect\.freeze_(start|end)=(.+)$/.exec(line);
    if (!event) continue;
    const frame = Math.round(Number(event[2]) * fps);
    if (event[1] === "start") start = frame;
    else finish(frame);
  }
  finish(count);
  return { source_frames: count, removed };
}

export function trimStills({ removed }: RenderMap, fps: number) {
  if (!removed.length) return "";
  const spans = removed.map(
    ({ start_frame, end_frame }) =>
      "between(n," + start_frame + "," + (end_frame - 1) + ")",
  );
  return ",select='not(" + sumFilters(spans) + ")',setpts=N/(" + fps + "*TB)";
}

export function trimmedTime(map: RenderMap, fps: number, ms = Infinity) {
  const frame = Math.min(map.source_frames, (ms * fps) / 1000);
  const skipped = map.removed.reduce(
    (total, r) =>
      total + Math.max(0, Math.min(frame, r.end_frame) - r.start_frame),
    0,
  );
  return Math.round(((frame - skipped) * 1000) / fps);
}
