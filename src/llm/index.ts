import { subscription } from "./subscription.js";
import Anthropic from "@anthropic-ai/sdk";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { Pause, type Run } from "../orchestrator/index.js";
const prompts = readFileSync(
  new URL("../../docs/agents.md", import.meta.url),
  "utf8",
)
  .replaceAll("\r", "")
  .split("**시스템 프롬프트**")
  .slice(1)
  .map((x) => x.split("\x60\x60\x60")[1].trim());
export type Tool = {
  schema: z.ZodType;
  description: string;
  call: (input: any) => unknown;
};
export type Request = Anthropic.Beta.Messages.MessageCreateParams;
type Client = (
  q: Request,
) => Promise<{ stop_reason: string | null; content: any[]; usage?: unknown }>;
const send: Client = async (q) => {
  try {
    return await new Anthropic().beta.messages.stream(q).finalMessage();
  } catch (e) {
    if (
      e instanceof Anthropic.AuthenticationError ||
      (e instanceof Error && /auth|credential|api.key|profile/i.test(e.message))
    )
      throw new Pause(
        "input",
        "Claude API 인증 필요",
        "ANTHROPIC_API_KEY 환경 변수 설정 또는 ant auth login 후 명령 재실행",
      );
    throw e;
  }
};
function format(schema: z.ZodType) {
  const raw = z.toJSONSchema(schema, { target: "draft-7" });
  return JSON.parse(
    JSON.stringify(raw, (k, v) =>
      typeof v === "object" && v !== null
        ? v
        : [
              "$schema",
              "minimum",
              "maximum",
              "minLength",
              "maxLength",
              "minItems",
              "maxItems",
              "pattern",
              "format",
              "exclusiveMinimum",
            ].includes(k)
          ? undefined
          : v,
    ),
  );
}
export async function generate<T>(
  p: Run,
  index: number,
  input: unknown,
  output: z.ZodType<T>,
  tools: Record<string, Tool> = {},
  validate?: (x: T) => void,
  client?: Client,
  images: any[] = [],
): Promise<T> {
  const limit =
    p.cfg.limits.tool_calls[
      index === 0
        ? "communicator"
        : index === 3
          ? "scenario-finder"
          : "reverse-engineer"
    ];
  const encode =
    !client && process.env.ACETATE_PROVIDER !== "api"
      ? (schema: z.ZodType) =>
          z.toJSONSchema(schema, { target: "draft-7" }) as any
      : format;
  const defs = Object.entries(tools).map(([name, x]) => ({
    name,
    description: x.description,
    input_schema: encode(x.schema),
    strict: true,
  }));
  const messages: Request["messages"] = [
    {
      role: "user",
      content: [
        { type: "text", text: p.redact(JSON.stringify(input)) },
        ...images,
      ],
    },
  ];
  const provider = process.env.ACETATE_PROVIDER ?? "subscription";
  if (!client && provider !== "api" && provider !== "subscription")
    throw new Pause(
      "input",
      "ACETATE_PROVIDER 값 오류",
      "subscription 또는 api 지정 후 다시 실행",
    );
  const session =
    !client && provider === "subscription"
      ? subscription(prompts[index], (state) => p.log("subscription", state))
      : undefined;
  const invoke = client ?? session?.send ?? send;
  try {
    let calls = 0,
      bad = 0;
    for (;;) {
      const reply = await invoke({
        model: p.cfg.model,
        system: prompts[index],
        messages: [...messages],
        thinking: { type: "adaptive" },
        fallbacks: "default",
        max_tokens: 16000,
        output_config: {
          effort: p.cfg.effort as "medium",
          format: { type: "json_schema", schema: encode(output) },
        },
        ...(defs.length
          ? {
              tools: defs,
              tool_choice: { type: "auto", disable_parallel_tool_use: true },
            }
          : {}),
      });
      p.log("usage", { usage: reply.usage, stop: reply.stop_reason });
      if (reply.stop_reason === "schema_enforcement_failed" && bad++ === 0)
        continue;
      if (!["end_turn", "tool_use"].includes(reply.stop_reason ?? ""))
        throw Error("Claude 응답 중단");
      messages.push({ role: "assistant", content: reply.content });
      if (reply.stop_reason === "tool_use") {
        const results: Anthropic.Beta.Messages.BetaToolResultBlockParam[] = [];
        for (const block of reply.content.filter(
          (x) => x.type === "tool_use",
        )) {
          if (++calls > limit) throw new Pause("limit", "도구 호출 상한");
          p.log("tool", { name: block.name });
          const tool = Object.hasOwn(tools, block.name)
            ? tools[block.name]
            : undefined;
          try {
            if (!tool) throw Error("허용되지 않은 도구");
            const result = await tool.call(tool.schema.parse(block.input));
            results.push({
              type: "tool_result",
              tool_use_id: block.id,
              content: Array.isArray(result)
                ? result
                : p.redact(JSON.stringify(result ?? "ok")),
            });
          } catch (e) {
            if (e instanceof Pause) throw e;
            results.push({
              type: "tool_result",
              tool_use_id: block.id,
              is_error: true,
              content: "도구 실행 거부 또는 실패. 대상과 입력을 확인하세요.",
            });
          }
        }
        messages.push({ role: "user", content: results });
      } else {
        try {
          const result = output.parse(
            JSON.parse(
              reply.content
                .filter((x) => x.type === "text")
                .map((x) => x.text)
                .join(""),
            ),
          );
          validate?.(result);
          return result;
        } catch (e) {
          if (e instanceof Pause) throw e;
          p.log("validation", {
            issues:
              e instanceof z.ZodError
                ? e.issues.slice(0, 12).map((x) => [x.path.join("."), x.code])
                : e instanceof SyntaxError
                  ? "json"
                  : "reference",
          });
          if (bad++ > 0) throw e;
          const reason =
            e instanceof z.ZodError
              ? e.issues.map((x) => x.path.join(".") + " " + x.code).join(",")
              : "필드 간 순서, 범위 또는 참조 오류";
          messages.push({
            role: "user",
            content: "JSON 검증 실패. 다시 제출하세요. " + reason,
          });
        }
      }
    }
  } finally {
    session?.close();
  }
}
