import {
  appendFileSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import {
  Project,
  ids,
  stages,
  stage,
  initial,
  config,
  brief,
  filename,
  type Stage,
  type Data,
  type Key,
} from "../schemas/index.js";
import { collect } from "../tools/input.js";
import { login } from "../browser/profile.js";
export class Pause extends Error {
  constructor(
    public kind: Data<"pending">["kind"],
    message: string,
    public resume = "문제를 해결한 뒤 acetate run",
  ) {
    super(message);
  }
}
export class Invalid extends Error {}
export class Run extends Project {
  state = this.read("state");
  cfg = this.read("config");
  secrets = new Map<string, string>();
  logfile = "";
  message = "";
  from?: Stage;
  mismatches = 0;
  say = (...msg: unknown[]) => console.log(...msg);
  redact(s: string) {
    for (const [k, v] of this.secrets)
      if (v) s = s.replaceAll(v, "[secret:" + k + "]");
    return s;
  }
  log(event: string, info: object = {}) {
    mkdirSync(join(this.dir, "logs"), { recursive: true });
    if (!this.logfile) {
      this.logfile = join(this.dir, "logs", stamp() + ".jsonl");
      if (existsSync(this.logfile))
        this.logfile = this.logfile.replace(
          ".jsonl",
          "-" + Date.now() + ".jsonl",
        );
    }
    appendFileSync(
      this.logfile,
      JSON.stringify({ time: new Date(), event, ...info }, (_, v) =>
        typeof v === "string" ? this.redact(v) : v,
      ) + "\n",
    );
  }
  save() {
    this.write("state", this.state);
  }
}
export type Handler = (p: Run) => Promise<void> | void;
export type Registry = Partial<Record<Stage | "chat", Handler>>;
function stamp() {
  return new Date(Date.now() - new Date().getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 19)
    .replace(/[-:]/g, "")
    .replace("T", "-");
}
const labels = [
  "Communicator",
  "Reverse Engineer 기능 분석",
  "기능 선택",
  "Reverse Engineer 필요 정보",
  "정보 입력",
  "Scenario Finder",
  "Narrator",
  "Replay",
  "Editor",
  "렌더러",
  "Reviewer",
];
export async function cli(
  args: string[],
  registry: Registry = {},
  base = resolve("projects"),
) {
  const json = args.includes("--json");
  const say = (...x: unknown[]) => {
    if (!json) console.log(...x);
  };
  let project = "",
    current: Stage = "brief";
  function finish(code: number, next: string, extra: object = {}) {
    if (json)
      console.log(
        JSON.stringify({
          status: ["ok", "error", "paused"][code],
          stage: current,
          next,
          project,
          ...extra,
        }),
      );
    else say("다음: " + next);
    return code;
  }
  try {
    const {
      values: v,
      positionals: [cmd, ...rest],
    } = parseArgs({
      args,
      allowPositionals: true,
      options: {
        json: { type: "boolean" },
        project: { type: "string" },
        from: { type: "string" },
        mask: { type: "string" },
        set: { type: "string", multiple: true },
        help: { type: "boolean" },
        version: { type: "boolean" },
      },
    });
    if (v.help || v.version) {
      console.log(
        v.help
          ? "acetate login <url> | new <url> [메시지] | select <id...> | input [--set 이름=값] [--mask all] | run [--from 단계] | chat <메시지> | status [--project 폴더] [--json]"
          : "0.1.0",
      );
      return 0;
    }
    if (cmd === "login" && rest.length === 1) {
      await login(rest[0]);
      return finish(0, "acetate new <url>");
    }
    if (
      !["new", "select", "input", "run", "chat", "status"].includes(cmd) ||
      (v.from && cmd !== "run")
    )
      throw new Invalid("명령 오류");
    const pointer = join(base, ".current");
    if (cmd === "new") {
      const { url } = brief(rest[0]);
      project = resolve(
        v.project ??
          join(
            base,
            new URL(url).hostname.replaceAll(":", "_") + "-" + stamp(),
          ),
      );
      mkdirSync(base, { recursive: true });
      mkdirSync(project);
      const dir = new Project(project);
      dir.write("state", initial(url));
      dir.write("config", config());
      dir.write("permissions", { allowed_origins: [], allow: [] });
    } else project = resolve(v.project ?? readFileSync(pointer, "utf8").trim());
    const p = new Run(project),
      state = p.state;
    mkdirSync(base, { recursive: true });
    writeFileSync(pointer, project);
    p.say = say;
    current = ids.find((i) => state.stages[i].status !== "done") ?? "review";
    if (cmd === "status") {
      const pending = p.has("pending") ? p.read("pending") : undefined;
      for (const i of ids)
        say(
          i,
          state.stages[i].status,
          state.stages[i].attempts,
          stages[i][1].map(filename).join(","),
        );
      if (pending) say(pending);
      return finish(
        0,
        pending?.how_to_resume ??
          (current === "selection"
            ? "acetate select <기능 id...>"
            : current === "inputs"
              ? "acetate input"
              : "acetate run"),
        { stages: state.stages, pending },
      );
    }
    p.log("command", { cmd });
    try {
      if (cmd === "new") p.message = rest.slice(1).join(" ");
      if (cmd === "chat") {
        p.message = rest.join(" ");
        if (!p.message || !registry.chat)
          throw new Invalid("메시지 필요 또는 구현되지 않음");
        await registry.chat(p);
        if (!p.from) return finish(0, "acetate status");
      }
      if (v.from) p.from = stage.parse(v.from);
      if (p.from) {
        const from = p.from;
        p.rerun(state, from);
        p.from = undefined;
        if (from === "selection" || from === "inputs") {
          state.stages[from].status = "waiting_user";
          p.save();
          return finish(
            0,
            from === "selection"
              ? "acetate select <기능 id...>"
              : "acetate input",
          );
        }
      }
      if (
        cmd === "run" &&
        p.has("pending") &&
        p.read("pending").stage === "brief" &&
        !p.has("brief") &&
        p.read("pending").message.includes("Claude API")
      )
        throw new Pause(
          "input",
          "Claude API 인증 후 원래 메시지로 새 프로젝트가 필요합니다",
          'acetate new <url> "<메시지>"',
        );
      const user =
        cmd === "input" ? "inputs" : cmd === "select" ? "selection" : undefined;
      if (user) {
        current = user;
        if (user === "selection") p.write("selection", { feature_ids: rest });
        else await collect(p, v.set, v.mask);
        state.stages[user].status = "pending";
        await registry[user]?.(p);
      }
      let announced = false,
        failures = 0;
      for (;;) {
        const [id] = p.plan(state);
        p.save();
        if (!id) break;
        current = id;
        const st = state.stages[id];
        if (id === "selection") {
          for (const f of p.read("feature-map").features)
            say(f.id, f.name, f.description, f.needs_login);
          rmSync(p.path("pending"), { force: true });
          return finish(0, "acetate select <기능 id...>");
        }
        if (id === "inputs") {
          const req = p.read("requirements");
          say(req.inputs, req.mask_candidates, req.permissions_needed);
          rmSync(p.path("pending"), { force: true });
          return finish(
            0,
            "acetate input " +
              req.inputs
                .filter((x) => x.required && !x.sensitive)
                .map((x) => "--set " + x.name + "=값")
                .join(" "),
          );
        }
        if (!announced && st.status === "done") {
          const hash = p.hashes(id);
          const changed = Object.keys(hash).find(
            (k) => hash[k] !== st.input_hashes[k],
          );
          if (changed)
            say(changed + "이 바뀌어 " + id + "부터 다시 실행합니다");
          announced = true;
        }
        for (const k of stages[id][0]) {
          if (k.endsWith(".mp4")) continue;
          const key = k as Key;
          p.check(key, p.read(key));
        }
        const fn = registry[id];
        if (!fn) throw new Invalid(id + " 구현되지 않음");
        if (st.status === "done" || st.status === "waiting_user")
          st.attempts = 0;
        const prefix =
          "[" + (ids.indexOf(id) + 1) + "/11] " + labels[ids.indexOf(id)];
        for (;;) {
          const start = Date.now();
          st.status = "running";
          st.attempts++;
          p.save();
          p.log("start", { id, attempt: st.attempts });
          say(prefix + " ...");
          try {
            await fn(p);
            if (p.from) {
              p.rerun(state, p.from);
              p.from = undefined;
              p.save();
              break;
            }
            for (const k of stages[id][1]) {
              if (!p.has(k)) throw Error();
              if (!k.endsWith(".mp4")) p.check(k as Key, p.read(k as Key));
            }
            if (id === "review") {
              const review = p.read("review");
              if (review.verdict === "fail") {
                const from = ids.find((i) =>
                  review.issues.some((issue) => issue.rerun_from === i),
                );
                if (!from) throw Error("재실행 단계 누락");
                if (++failures >= p.cfg.limits.stage_attempts)
                  throw new Pause("limit", "검수 실패 시도 상한");
                p.rerun(state, from);
                if (from === "inputs" || from === "selection") {
                  state.stages[from].status = "waiting_user";
                  p.save();
                  return finish(
                    0,
                    from === "inputs"
                      ? "acetate input --mask all"
                      : "acetate select <기능 id...>",
                  );
                }
                p.save();

                break;
              }
            }
            Object.assign(st, {
              status: "done",
              error: undefined,
              input_hashes: p.hashes(id),
              output_hashes: p.hashes(id, 1),
            });
            p.save();
            p.log("done", { id });
            say(
              prefix +
                " 완료 (" +
                Math.round((Date.now() - start) / 1000) +
                "초)",
            );
            break;
          } catch (e) {
            if (e instanceof Pause || e instanceof Invalid) throw e;
            st.status = "failed";
            st.error = id + " 실행 실패";
            p.save();
            p.log("failure", { id });
            if (st.attempts >= p.cfg.limits.stage_attempts)
              throw new Pause("limit", st.error + " 시도 상한");
          }
        }
      }
      rmSync(p.path("pending"), { force: true });
      say(p.path("final.mp4"));
      return finish(0, '영상을 확인하세요. 고칠 점은 acetate chat "<요청>"');
    } catch (e) {
      if (!(e instanceof Pause)) throw e;
      const st = state.stages[current];
      st.status = "waiting_user";
      st.error = p.redact(e.message);
      p.save();
      p.write("pending", {
        stage: current,
        kind: e.kind,
        message: st.error,
        how_to_resume: e.resume,
      });
      console.error(st.error);
      return finish(2, e.resume);
    }
  } catch (e) {
    console.error(
      e instanceof Invalid ? e.message : "인자 또는 프로젝트 파일을 확인하세요",
    );
    return finish(1, "acetate --help");
  }
}
