import { test, expect, vi } from "vitest";
import { resolve } from "node:path";
import { mkdirSync } from "node:fs";
import { discover } from "../src/stages/finder";
import { Session } from "../src/browser/session";
import { Run } from "../src/orchestrator";
import { Project, initial, config } from "../src/schemas";
import { ff } from "../src/renderer";
import { contactRegions } from "../src/replay/recorder";
import { recordReplay } from "../src/replay";
import { data, fake } from "./data";
const url = "https://timing-test.invalid/";
test("actual click time, scrolling masks, pacing and recovery", async () => {
  const dir = resolve("projects/replay-test");
  mkdirSync(dir, { recursive: true });
  const d = new Project(dir);
  d.write("state", initial(url));
  d.write("config", config());
  d.write("permissions", data.permissions);
  const p = new Run(dir);
  const target = { role: "button", use_name: false, nth: 0, scope: [] };
  p.write("requirements", {
    ...data.requirements,
    mask_candidates: [{ id: "m1", description: "a", target, reason: "a" }],
  });
  p.write("inputs", { ...data.inputs, mask_ids: ["m1"] });
  const common = { feature_id: "f1", content_varies: false, intent: "a" };
  const scenario = p.write("scenario", {
    ...data.scenario,
    start_url: url,
    steps: [
      {
        ...common,
        id: "s1",
        action: "wait",
        until: { kind: "visible", target, timeout_ms: 3000 },
      },
      { ...common, id: "s2", action: "click", target },
    ],
  });
  p.write("script", {
    ...data.script,
    lines: [{ id: "l1", step_ids: ["s2"], text: "가".repeat(40) }],
  });
  const session = await Session.start(p, "replay");
  try {
    await session.page.setContent(
      '<canvas width="700" height="900"></canvas><span style="position:absolute;left:100px;top:180px">writer@example.org</span>',
    );
    const contacts = await contactRegions(session.page);
    expect(contacts).toHaveLength(1);
    expect(contacts[0].h).toBeLessThan(60);
    expect(contacts[0].x + contacts[0].w).toBeLessThanOrEqual(708);
    await session.page.route(url, (r) =>
      r.fulfill({
        contentType: "text/html",
        body: '<body style="margin:0;background:red;height:3000px"><button style="position:absolute;top:500px;left:100px;background:lime;width:200px;height:100px;border:none" onclick="document.body.style.background=\'blue\';scrollTo(0,200)">click</button>',
      }),
    );
    await recordReplay(p, session);
    const log = p.read("action-log"),
      click = log.entries[1].t_start_ms;
    expect(
      log.line_times[0].t_end_ms - log.line_times[0].t_start_ms,
    ).toBeGreaterThanOrEqual(2800);
    for (const offset of [-100, 200]) {
      const time = click + offset;
      const buf = ff(p, [
        "-ss",
        String(time / 1000),
        "-i",
        "raw.mp4",
        "-frames:v",
        "1",
        "-pix_fmt",
        "rgb24",
        "-f",
        "rawvideo",
        "-",
      ]);
      expect(buf[offset < 0 ? 0 : 2]).toBeGreaterThan(210);
      const sample = log.masks[0].samples.filter((x) => x.t_ms <= time).at(-1)!;
      let y = 0;
      while (y < 1080 && buf[(y * 1920 + 140) * 3 + 1] < 180) y++;
      expect(Math.abs(y - sample.box!.y)).toBeLessThanOrEqual(8);
    }
    const resume = vi.fn(async () => {});
    scenario.steps[1].target!.nth = 8;
    p.write("scenario", scenario);
    await recordReplay(p, session, resume);
    expect(resume).toHaveBeenCalledOnce();
    await recordReplay(p, session, resume);
    expect(p.state.force_direct).toBe(true);
    expect(p.from).toBe("scenario");
    scenario.steps[1] = {
      ...common,
      id: "s2",
      action: "open",
      url: "https://outside.org",
    };
    p.write("scenario", scenario);
    await expect(recordReplay(p, session, resume)).rejects.toThrow();
    expect(session.page.url()).toBe(url);
    const result = {
      outcome: "success",
      kept: [
        { log_id: 2, feature_id: "f1", intent: "확인", content_varies: false },
      ],
      repeatable: true,
      repeat_reason: "ok",
      result_summary: "ok",
    };
    fake["feature-map"](p);
    fake.selection(p);
    const replies = [1, 2].map((i) => ({
      stop_reason: "tool_use",
      content: [
        {
          type: "tool_use",
          name: "wait_until",
          id: String(i),
          input: { kind: "idle", quiet_ms: 100, timeout_ms: 2000 },
        },
      ],
    }));
    await discover(
      p,
      session,
      [],
      undefined,
      async () =>
        replies.shift() ?? {
          stop_reason: "end_turn",
          content: [{ type: "text", text: JSON.stringify(result) }],
        },
    );
    expect(p.read("scenario").mode).toBe("direct");
    expect(p.read("action-log").entries.map((e) => e.keep)).toEqual([
      false,
      true,
    ]);
  } finally {
    await session.close();
  }
}, 90000);
