import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { renameSync } from "node:fs";
import { join } from "node:path";
import type { Page, CDPSession } from "playwright";
import { find, type Session, type Step } from "../browser/session.js";
import { ffmpeg, encode, type Log } from "../renderer/index.js";
import type { Target } from "../schemas/index.js";
type Sample = Log["masks"][number]["samples"][number];
export class Recorder {
  start = 0;
  stream?: CDPSession;
  timer?: NodeJS.Timeout;
  page?: Page;
  frames: { at: number; data: Buffer }[] = [];
  masks = new Map<string, Target>();
  busy = false;
  log: Log;
  constructor(
    public s: Session,
    direct = false,
  ) {
    const p = s.p;
    this.log = {
      mode: direct ? "direct" : "replay",
      entries: [],
      pointer_path: [],
      line_times: [],
      video: { ...p.cfg.video, duration_ms: 1 },
      masks: [],
    };
    for (const m of p.read("requirements").mask_candidates)
      if (p.read("inputs").mask_ids.includes(m.id))
        this.masks.set(m.id, m.target);
  }
  now() {
    return Date.now() - this.start;
  }
  async sample() {
    if (this.busy) return;
    this.busy = true;
    try {
      await Promise.all(
        [...this.masks].map(async ([id, loc]) => {
          let mask = this.log.masks.find((x) => x.mask_id === id);
          if (!mask) {
            mask = { mask_id: id, samples: [] };
            this.log.masks.push(mask);
          }
          const sample: Sample = { t_ms: this.now(), box: null };
          const b = await find(this.s.page, loc)
            .evaluateAll((xs) => {
              const b = xs[0]?.getBoundingClientRect();
              return b && b.width && b.height
                ? { x: b.x, y: b.y, w: b.width, h: b.height }
                : null;
            })
            .catch(() => null);
          sample.box = b;
          mask.samples.push(sample);
        }),
      );
    } finally {
      this.busy = false;
    }
  }
  async attach() {
    if (this.page === this.s.page) return;
    await this.stream?.detach().catch(() => {});
    this.page = this.s.page;
    const stream = (this.stream = await this.page
      .context()
      .newCDPSession(this.page));
    stream.on("Page.screencastFrame", (f) => {
      void stream
        .send("Page.screencastFrameAck", { sessionId: f.sessionId })
        .catch(() => {});
      const at = Math.max(
        0,
        Math.round((f.metadata.timestamp ?? Date.now() / 1000) * 1000) -
          this.start,
      );
      this.frames.push({ at, data: Buffer.from(f.data, "base64") });
    });
    await stream.send("Page.startScreencast", {
      format: "jpeg",
      quality: 93,
      everyNthFrame: 1,
    });
  }
  async begin() {
    this.start = Date.now();
    await this.attach();
    await this.sample();
    this.timer = setInterval(() => void this.sample(), 100);
    for (let i = 0; i < 50 && !this.frames.length; i++) await delay(20);
  }
  async stop() {
    clearInterval(this.timer);
    await this.stream?.detach().catch(() => {});
    this.log.video.duration_ms = this.now();
  }
  async save() {
    const { p } = this.s;
    if (!this.frames.length) throw Error("녹화 장면 없음");
    const proc = spawn(
      ffmpeg(p),
      [
        "-v",
        "error",
        "-y",
        "-f",
        "mjpeg",
        "-framerate",
        "30",
        "-i",
        "pipe:0",
        "-vf",
        "scale=1920:1080",
        ...encode,
        "recording.mp4",
      ],
      { cwd: p.dir, windowsHide: true, stdio: ["pipe", "ignore", "ignore"] },
    );
    const done = once(proc, "close");
    let j = 0;
    for (let n = 0; (n * 1000) / 30 < this.log.video.duration_ms; n++) {
      while (
        j + 1 < this.frames.length &&
        this.frames[j + 1].at <= (n * 1000) / 30
      )
        j++;
      if (!proc.stdin.write(this.frames[j].data))
        await once(proc.stdin, "drain");
    }
    proc.stdin.end();
    if ((await done)[0] !== 0) throw Error("녹화 인코딩 실패");
    renameSync(join(p.dir, "recording.mp4"), p.path("raw.mp4"));
    p.write("action-log", this.log);
  }
  async action(step: Partial<Step> & Pick<Step, "action">, min = 0) {
    const s = this.s;
    if (
      step.target &&
      step.value_ref &&
      s.p
        .read("requirements")
        .inputs.some((i) => i.name === step.value_ref && i.sensitive)
    )
      this.masks.set("secret:" + step.value_ref, step.target);
    const entry: Log["entries"][number] = {
      action: step.action,
      step_id: step.id,
      value_ref: step.value_ref,
      keep: true,
      t_start_ms: this.now(),
      t_end_ms: 0,
    };
    this.log.entries.push(entry);
    try {
      const result = await s.perform(step, () => {
        entry.t_start_ms = this.now();
      });
      await this.attach();
      const b = result.box;
      if (b) {
        entry.target_box = { x: b.x, y: b.y, w: b.width, h: b.height };
        entry.pointer = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
        this.log.pointer_path.push({
          ...entry.pointer,
          t_ms: entry.t_start_ms,
        });
      }
      await delay(Math.max(0, min - (this.now() - entry.t_start_ms)));
      return result;
    } catch (e) {
      entry.keep = false;
      throw e;
    } finally {
      entry.t_end_ms = this.now();
    }
  }
  keep(ids: number[]) {
    let successful = 0;
    for (const e of this.log.entries) {
      if (!e.keep) continue;
      const index = ids.indexOf(++successful);
      e.keep = index >= 0;
      if (e.keep) e.step_id = "s" + (index + 1);
    }
    for (const [i, e] of this.log.entries.entries()) {
      if (!e.keep)
        e.t_end_ms =
          this.log.entries[i + 1]?.t_start_ms ?? this.log.video.duration_ms;
    }
  }
}
