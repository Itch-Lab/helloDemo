import { test, expect } from "vitest";
import { execFileSync } from "node:child_process";
import { join, dirname, resolve } from "node:path";
import { mkdirSync, writeFileSync, readdirSync } from "node:fs";
import { Project, initial, config } from "../src/schemas";
import { Run } from "../src/orchestrator";
import {
  ffmpeg,
  ff,
  sumFilters,
  verifyBuild,
  render,
  frames,
  encode,
} from "../src/renderer";
import { url, data } from "./data";
test("reject GPL and nonfree", () => {
  for (const flag of ["gpl", "nonfree"])
    expect(() => verifyBuild("configuration: --enable-" + flag)).toThrow();
});
test("H264 render", () => {
  const dir = resolve("projects", "render-test");
  mkdirSync(dir, { recursive: true });
  const d = new Project(dir);
  d.write("state", initial(url));
  d.write("config", config());
  const p = new Run(dir);
  const longList = sumFilters(
    Array.from({ length: 180 }, (_, i) => "eq(n," + i * 2 + ")"),
  );
  const picked = ff(p, [
    "-f",
    "lavfi",
    "-i",
    "color=s=16x16:r=30:d=12",
    "-vf",
    "select='" + longList + "'",
    "-fps_mode",
    "vfr",
    "-pix_fmt",
    "gray",
    "-f",
    "rawvideo",
    "-",
  ]);
  expect(picked.length).toBe(180 * 16 * 16);
  const probe = () =>
    JSON.parse(
      execFileSync(
        join(dirname(ffmpeg(p)), "ffprobe.exe"),
        ["-v", "error", "-show_streams", "-of", "json", p.path("final.mp4")],
        { encoding: "utf8" },
      ),
    ).streams[0];
  ff(p, [
    "-f",
    "lavfi",
    "-i",
    "color=c=0x183050:s=1920x1080:r=30,drawgrid=width=20:height=20:color=white:thickness=3",
    "-t",
    "10",
    ...encode,
    "raw.mp4",
  ]);
  p.write("scenario", data.scenario);
  p.write("script", {
    ...data.script,
    lines: [
      { ...data.script.lines[0], text: "화면에서 필요한 정보를 찾습니다" },
    ],
  });
  const log = p.write("action-log", {
    ...data["action-log"],
    video: { ...config().video, duration_ms: 10000 },
    entries: [
      { keep: false, action: "hover", t_start_ms: 1000, t_end_ms: 3000 },
      {
        keep: true,
        step_id: "s1",
        action: "click",
        pointer: { x: 466, y: 466 },
        t_start_ms: 4000,
        t_end_ms: 4500,
      },
    ],
  });
  p.write("edit-plan", { ops: [] });
  render(p);
  expect(Math.abs(Number(probe().duration) - 8)).toBeLessThan(0.1);
  log.entries.shift();
  log.masks = [
    {
      mask_id: "m1",
      samples: [
        { t_ms: 0, box: { x: 100, y: 100, w: 100, h: 100 } },
        { t_ms: 4000, box: { x: 300, y: 100, w: 100, h: 100 } },
        { t_ms: 4300, box: null },
      ],
    },
  ];
  log.pointer_path = [{ x: 466, y: 466, t_ms: 4000 }];
  log.line_times = [{ line_id: "l1", t_start_ms: 6100, t_end_ms: 7000 }];
  p.write("action-log", log);
  const region = { x: 500, y: 500, w: 960, h: 540 };
  p.write("edit-plan", {
    ops: [
      { type: "cut", t_start_ms: 1000, t_end_ms: 3000, reason: "a" },
      { type: "zoom", t_start_ms: 5000, t_end_ms: 6000, region, reason: "a" },
      {
        type: "highlight",
        t_start_ms: 7000,
        t_end_ms: 8000,
        region,
        reason: "a",
      },
    ],
  });
  render(p);
  const meta = probe();
  expect(meta).toMatchObject({ codec_name: "h264", width: 1920, height: 1080 });
  expect(Math.abs(Number(meta.duration) - 8)).toBeLessThan(0.1);
  const frame = (t: number, file = "final.mp4") =>
    ff(p, [
      "-ss",
      String(t),
      "-i",
      file,
      "-frames:v",
      "1",
      "-pix_fmt",
      "gray",
      "-f",
      "rawvideo",
      "-",
    ]);
  const ref = frame(0, "raw.mp4"),
    a = frame(0),
    b = frame(2.1),
    c = frame(3.4),
    sub = frame(4.5),
    hi = frame(5.4),
    out = frame(7);
  const at = (x: number, y: number) => y * 1920 + x;
  for (const [img, x] of [
    [a, 100],
    [b, 300],
    [frame(2.5), 300], // Last visible frame can outlive its DOM node.
  ] as const) {
    expect(Math.abs(img[at(x + 40, 150)] - img[at(x + 50, 150)])).toBeLessThan(
      20,
    );
    expect(
      Math.abs(img[at(x + 40, 150)] - ref[at(x + 40, 150)]),
    ).toBeGreaterThan(70);
    expect(
      Math.abs(img[at(x + 120, 150)] - ref[at(x + 120, 150)]),
    ).toBeLessThan(15);
  }
  expect(b[at(466, 466)]).toBeGreaterThan(180);
  expect(hi[at(504, 510)]).toBeGreaterThan(160);
  expect(out[at(504, 510)]).toBeLessThan(100);
  const diff = (img: Buffer, y: number) =>
    img
      .subarray(y * 1920, (y + 60) * 1920)
      .reduce((n, v, i) => n + Number(Math.abs(v - ref[y * 1920 + i]) > 50), 0);
  expect(diff(c, 300)).toBeGreaterThan(5000);
  expect(diff(out, 300)).toBeLessThan(500);
  expect(diff(sub, 950)).toBeGreaterThan(3000);
  expect(diff(out, 950)).toBeLessThan(500);
  ff(p, [
    "-ss",
    "4.5",
    "-i",
    "final.mp4",
    "-frames:v",
    "1",
    "-vf",
    "crop=880:150:520:900",
    "subtitle.png",
  ]);
  expect(frames(p, "raw")).toEqual([0, 2000, 4000, 4500, 6000, 8000]);
  expect(frames(p, "final")).toEqual([0, 2000, 2500, 4000, 4550, 6000]);
  expect(readdirSync(join(dir, "frames/final")).sort()).toEqual([
    "0.jpg",
    "2000.jpg",
    "2500.jpg",
    "4000.jpg",
    "4550.jpg",
    "6000.jpg",
  ]);
}, 180000);
