import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { renameSync } from "node:fs";
import { join } from "node:path";
import type { Page, CDPSession } from "playwright";
import { find, findMask, type Session, type Step } from "../browser/session.js";
import { ffmpeg, encode, type Log } from "../renderer/index.js";
import type { Target } from "../schemas/index.js";
// Bound text by its visual line. In many PDF readers only the canvas is
// exposed, so cover the author/contact band while page one is in view.
export async function contactRegions(page: Page) {
  return page.evaluate(() => {
    const boxes: { x: number; y: number; w: number; h: number }[] = [];
    const add = (x: number, y: number, w: number, h: number) => {
      const right = Math.min(innerWidth, x + w),
        bottom = Math.min(innerHeight, y + h);
      x = Math.max(0, x);
      y = Math.max(0, y);
      if (right > x && bottom > y)
        boxes.push({
          x: Math.floor(x),
          y: Math.floor(y),
          w: Math.ceil(right - x),
          h: Math.ceil(bottom - y),
        });
    };
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
    );
    const range = document.createRange();
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = n.textContent ?? "";
      if (
        !text.includes("@") ||
        n.parentElement?.closest("script,style,noscript")
      )
        continue;
      for (const match of text.matchAll(/@/g)) {
        range.setStart(n, match.index);
        range.setEnd(n, match.index + 1);
        const r = range.getBoundingClientRect();
        if (r.width && r.height) {
          const page = Array.from(document.querySelectorAll("canvas"))
            .map((c) => c.getBoundingClientRect())
            .find(
              (c) =>
                c.left <= r.left &&
                c.right >= r.right &&
                c.top <= r.top &&
                c.bottom >= r.bottom,
            );
          const left = Math.max(page?.left ?? 0, r.left - 500);
          add(
            left,
            r.top - 2,
            Math.min(page?.right ?? innerWidth, r.right + 500) - left,
            r.height + 4,
          );
        }
      }
    }
    for (const canvas of document.querySelectorAll("canvas")) {
      const r = canvas.getBoundingClientRect();
      if (
        r.width < 480 ||
        r.height < r.width ||
        r.top < -r.height * 0.35 ||
        r.top >= innerHeight
      )
        continue;
      // Prefer the actual text layer to an estimated band.
      if (
        !boxes.some(
          (b) =>
            b.x < r.right &&
            b.x + b.w > r.left &&
            b.y > r.top &&
            b.y < r.bottom,
        )
      )
        add(r.left, r.top + r.height * 0.16, r.width, r.height * 0.1);
    }
    return boxes.slice(0, 32);
  });
}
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
      const at = this.now();
      const contacts = await contactRegions(this.s.page).catch(() => []);
      const count = Math.max(
        contacts.length,
        this.log.masks.filter((m) => m.mask_id.startsWith("contact-")).length,
      );
      for (let i = 0; i < count; i++) {
        const id = "contact-" + i;
        let mask = this.log.masks.find((m) => m.mask_id === id);
        if (!mask) {
          mask = { mask_id: id, samples: [] };
          this.log.masks.push(mask);
        }
        mask.samples.push({ t_ms: at, box: contacts[i] ?? null });
      }
      await Promise.all(
        [...this.masks].map(async ([id, loc]) => {
          let mask = this.log.masks.find((x) => x.mask_id === id);
          if (!mask) {
            mask = { mask_id: id, samples: [] };
            this.log.masks.push(mask);
          }
          const sample: Sample = { t_ms: this.now(), box: null };
          const b = await findMask(this.s.page, loc)
            .evaluateAll((xs) => {
              const boxes = xs
                .map((x) => x.getBoundingClientRect())
                .filter((b) => b.width && b.height);
              if (!boxes.length) return null;
              const x = Math.min(...boxes.map((b) => b.left)),
                y = Math.min(...boxes.map((b) => b.top));
              return {
                x,
                y,
                w: Math.max(...boxes.map((b) => b.right)) - x,
                h: Math.max(...boxes.map((b) => b.bottom)) - y,
              };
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
      if (step.action === "wait" && this.s.actor === "replay") {
        // A hidden condition can be true before a late loading indicator mounts.
        await delay(1100);
        if (step.until?.kind === "hidden") {
          await find(s.page, step.until.target).waitFor({
            state: "hidden",
            timeout: step.until.timeout_ms,
          });
        }
        const busy = s.page.locator(
          '[aria-busy="true"]:visible,[role="progressbar"]:visible,[role="status"]:visible',
        );
        const deadline = Date.now() + 9000;
        while (Date.now() < deadline && (await busy.count())) await delay(200);
        await delay(3000);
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
