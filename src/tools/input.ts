import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { Invalid, Pause, type Run } from "../orchestrator/index.js";
import type { Info } from "../guard/index.js";
const tty = () => process.stdin.isTTY && process.stdout.isTTY;
async function ask(label: string, hidden = false) {
  const rl = createInterface({
    input: process.stdin,
    terminal: true,
    output: hidden
      ? new Writable({
          write(_c, _e, cb) {
            cb();
          },
        })
      : process.stderr,
  });
  process.stderr.write(label + " ");
  try {
    return await rl.question("");
  } finally {
    rl.close();
    if (hidden) process.stderr.write("\n");
  }
}
async function secret(p: Run, name: string) {
  const key = "ACETATE_SECRET_" + name.toUpperCase();
  const value =
    p.secrets.get(name) ||
    process.env[key] ||
    (tty() ? await ask(key, true) : "");
  if (!value)
    throw new Pause(
      "input",
      key + " 필요",
      key + " 환경 변수 설정 후 acetate run",
    );
  p.secrets.set(name, value);
}
export async function collect(p: Run, sets: string[] = [], mask?: string) {
  const req = p.read("requirements"),
    values: Record<string, string> = {};
  for (const pair of sets) {
    const i = pair.indexOf("="),
      name = pair.slice(0, i);
    if (i < 1 || !req.inputs.some((x) => x.name === name && !x.sensitive))
      throw new Invalid("--set 이름 오류 또는 민감한 항목");
    values[name] = pair.slice(i + 1);
  }
  const sensitive_names: string[] = [];
  for (const x of req.inputs) {
    if (x.sensitive) {
      if (x.required || process.env["ACETATE_SECRET_" + x.name.toUpperCase()])
        sensitive_names.push(x.name);
    } else if (x.required && !values[x.name]) {
      if (!tty()) throw new Invalid("필수 입력 누락 " + x.name);
      values[x.name] = await ask(x.label);
    }
  }
  const all = req.mask_candidates.map((x) => x.id);
  if (mask === undefined && all.length && tty())
    mask = await ask("가림 id 목록 또는 all / none");
  const mask_ids =
    !mask || mask === "all" ? all : mask === "none" ? [] : mask.split(",");
  p.write("inputs", { values, mask_ids, sensitive_names });
  for (const name of sensitive_names) await secret(p, name);
}
export async function requestInput(
  p: Run,
  name: string,
  label = name,
  sensitive = false,
) {
  const req = p.read("requirements"),
    input = p.read("inputs");
  let field = req.inputs.find((x) => x.name === name);
  if (!field) {
    field = {
      name,
      label,
      description: label,
      feature_id: p.read("selection").feature_ids[0],
      required: true,
      sensitive,
    };
    req.inputs.push(field);
    p.write("requirements", req);
  }
  if (field.sensitive) {
    await secret(p, name);
    if (!input.sensitive_names.includes(name)) {
      input.sensitive_names.push(name);
      p.write("inputs", input);
    }
    return { value_ref: name };
  }
  if (!input.values[name]) {
    if (!tty())
      throw new Pause(
        "input",
        name + " 필요",
        "inputs.json values에 " + name + " 추가 후 acetate run",
      );
    input.values[name] = await ask(label);
    p.write("inputs", input);
  }
  return input.values[name];
}
export async function authorize(
  p: Run,
  action: string,
  info: Info,
  url: string,
) {
  const name = p.redact(info.name || info.text || "");
  const description = action + " " + name;
  if (!tty())
    throw new Pause(
      "permission",
      description + " 허가 필요",
      "permissions.json allow에 actions=[" +
        action +
        "] 및 name_pattern 또는 url_pattern 추가 후 acetate run",
    );
  const answer = await ask(description + " (1 이번만, 2 계속, 그 외 거부)");
  if (answer === "1") return;
  if (answer !== "2" || !name) throw Error("거부");
  const exact = (s: string) =>
    "^" + s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "$";
  const perms = p.read("permissions"),
    id =
      "p" + (1 + Math.max(0, ...perms.allow.map((x) => Number(x.id.slice(1)))));
  perms.allow.push({
    id,
    description,
    actions: [action],
    name_pattern: exact(name),
    url_pattern: exact(url),
    granted_at: new Date().toISOString(),
    granted_by: "prompt",
  });
  p.write("permissions", perms);
  return id;
}
