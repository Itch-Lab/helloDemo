import type { Recorder } from "../replay/recorder.js";
import { z } from "zod";
import { PNG } from "pngjs";
import { Session, find, type Step } from "../browser/session.js";
import { generate, type Tool } from "../llm/index.js";
import { condition, schemas, type Target } from "../schemas/index.js";
import type { Run } from "../orchestrator/index.js";
import { requestInput } from "../tools/input.js";
export function resize(input: Buffer) {
  const src = PNG.sync.read(input),
    width = 1280,
    height = Math.round((src.height * width) / src.width);
  const dst = new PNG({ width, height });
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i =
        (Math.floor((y * src.height) / height) * src.width +
          Math.floor((x * src.width) / width)) *
        4;
      dst.data.writeUInt32LE(src.data.readUInt32LE(i), 4 * (y * width + x));
    }
  return PNG.sync.write(dst).toString("base64");
}
export type RecordStep = Partial<Step> & Pick<Step, "action">;
const flat = z.strictObject({
  role: z.string(),
  name: z.string().optional(),
  use_name: z.boolean(),
  nth: z.int().nonnegative(),
});
const target = flat.extend({
  scope: z.array(flat.extend({ scope: z.array(flat).max(0) })),
});
export function browserTools(
  s: Session,
  history: RecordStep[] = [],
  recorder?: Recorder,
) {
  const p = s.p;
  const observe = async (log_id?: number) => {
    const { structure, screenshot } = await s.observe();
    return [
      {
        type: "text",
        text: JSON.stringify({ log_id, screen: compact(structure) }),
      },
      {
        type: "image",
        source: {
          type: "base64",
          media_type: "image/png",
          data: resize(screenshot),
        },
      },
    ];
  };
  async function execute(x: RecordStep) {
    const { permission_id } = await (recorder
      ? recorder.action(x)
      : s.perform(x));
    return observe(history.push({ ...x, permission_id }));
  }
  const tools: Record<string, Tool> = {
    open_page: {
      description: "주소를 열고 화면과 log_id 반환",
      schema: z.strictObject({ url: z.string() }),
      call: ({ url }) => execute({ action: "open", url }),
    },
    observe: {
      description: "화면 구조와 이미지, 현재 요소 id 조회",
      schema: z.strictObject({}),
      call: () => observe(),
    },
    act: {
      description:
        "최근 화면의 요소 id를 조작하고 화면 및 log_id 반환. 민감한 입력은 value_ref만 사용",
      schema: z.strictObject({
        action: z.enum(["click", "fill", "select", "press", "scroll", "hover"]),
        id: z.int().optional(),
        value: z.string().optional(),
        key: z.string().optional(),
        value_ref: z.string().optional(),
      }),
      call: ({ id, ...x }) => {
        if (
          (id !== undefined && !s.refs[id]) ||
          (x.action !== "press" && id === undefined) ||
          (x.value_ref && x.value !== undefined)
        )
          throw Error();
        return execute({ ...x, target: s.refs[id] });
      },
    },
    wait_until: {
      description:
        "조건이 될 때까지 기다린 뒤 화면과 log_id 반환. 동적 응답이 끝나면 나타나는 요소를 visible로 확인하고 생성 응답 대기는 timeout_ms 120000을 사용하세요. 이미 발생한 변화도 이전 log_id만 재생할 때 충분히 기다릴 수 있어야 합니다.",
      schema: z.strictObject({
        kind: z.enum(["visible", "hidden", "text_stable", "idle", "url"]),
        id: z.int().optional(),
        pattern: z.string().optional(),
        quiet_ms: z.int().optional(),
        timeout_ms: z.int().optional(),
      }),
      call: ({ id, ...c }) =>
        execute({
          action: "wait",
          until: condition.parse({
            ...(["idle", "text_stable"].includes(c.kind)
              ? { quiet_ms: 1200 }
              : {}),
            timeout_ms: p.cfg.limits.wait_timeout_ms,
            ...c,
            ...(id === undefined || ["idle", "url"].includes(c.kind)
              ? {}
              : { target: s.refs[id] }),
          }),
        }),
    },
  };
  if (s.actor === "finder")
    tools.request_input = {
      description: "필요한 정보 요청",
      schema: z.strictObject({
        name: z.string().regex(/^[a-z_]+$/),
        label: z.string(),
        sensitive: z.boolean(),
      }),
      call: (x) => requestInput(p, x.name, x.label, x.sensitive),
    };
  return tools;
}
export function selected(p: Run) {
  const map = p.read("feature-map");
  return p
    .read("selection")
    .feature_ids.map((id) => map.features.find((f) => f.id === id)!);
}
export async function explore(p: Run, requirements = false) {
  const s = await Session.start(p, "reverse");
  try {
    const tools = browserTools(s);
    if (!requirements) {
      const url = p.read("brief").url;
      const map = await generate(
        p,
        1,
        { url },
        schemas["feature-map"],
        tools,
        (x) => {
          if (
            new URL(x.url).href !== new URL(url).href ||
            !s.refs.length ||
            !x.features.length ||
            x.features.some((f) => !s.allowed(f.entry.url))
          )
            throw Error();
        },
      );
      p.write("feature-map", map);
    } else {
      const schema = schemas.requirements.extend({
        mask_candidates: z.array(
          schemas.requirements.shape.mask_candidates.element.extend({ target }),
        ),
      });
      const features = selected(p);
      const result = await generate(
        p,
        2,
        {
          features,
          url: p.state.url,
          request: p.read("brief"),
          guidance:
            "기능이 여러 번 선택되면 요청 흐름에 따라 각 입력의 이름을 분리하세요. 이전 화면의 결과에서 고를 대상은 미리 입력받지 않습니다. 가림 대상은 관찰한 role을 사용합니다. use_name=false일 때만 관찰의 nth를 씁니다. use_name=true이면 같은 이름 안의 순번이므로 유일할 때는 nth=0입니다. 범위가 없으면 scope: []입니다.",
        },
        schema,
        tools,
        (x) => {
          if (
            !s.refs.length ||
            x.inputs.some((i) => !features.some((f) => f.id === i.feature_id))
          )
            throw Error();
        },
      );
      p.write("requirements", result);
    }
  } finally {
    await s.close();
  }
}

export function compact(structure: string) {
  const screen = JSON.parse(structure);
  // Preserve the element numbers used by act, including useful scroll targets.
  const out = screen.out as {
    id: number;
    role: string;
    name: string;
    text: string;
    nth: number;
    box: { x: number; y: number; w: number; h: number };
    state: { disabled: boolean; expanded: string | null; checked?: boolean };
  }[];
  const visible = out.filter(
    ({ box: b }) => b.x + b.w > 0 && b.y + b.h > 0 && b.x < 1920 && b.y < 1080,
  );
  const controls = out.filter((r) =>
    ["textbox", "searchbox", "combobox", "tab", "menuitem"].includes(r.role),
  );
  const rows = [
    ...new Set([
      ...visible,
      ...controls,
      ...out.slice(0, 10),
      ...out.slice(-8),
    ]),
  ].slice(0, 130);
  return {
    ...screen,
    text: screen.text.slice(0, 4500),
    out: rows.map(({ id, role, name, text, nth, box, state }) => ({
      id,
      role,
      nth,
      name: name.slice(0, 110),
      text: text !== name ? text.slice(0, 160) : undefined,
      box: Object.values(box).map(Math.round),
      disabled: state.disabled || undefined,
      expanded: state.expanded ?? undefined,
      checked: state.checked,
    })),
  };
}
