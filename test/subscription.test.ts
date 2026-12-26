import { test, expect, vi, afterEach } from "vitest";
import { PassThrough } from "node:stream";
import { EventEmitter } from "node:events";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cli, Run } from "../src/orchestrator";
import { communicate } from "../src/stages/communicator";
import {
  cleanEnv,
  verifyAccount,
  verifyLimit,
  userBlocks,
} from "../src/llm/subscription";
import { fake, url } from "./data";

const mocks = vi.hoisted(() => ({
  spawn: vi.fn(),
  exec: vi.fn(),
  stream: vi.fn(),
}));
vi.mock("node:child_process", async (importOriginal) => ({
  ...(await importOriginal<typeof import("node:child_process")>()),
  spawn: mocks.spawn,
  execFileSync: mocks.exec,
}));
vi.mock("@anthropic-ai/sdk", () => ({
  default: class {
    beta = { messages: { stream: mocks.stream } };
  },
}));
const account = {
  loggedIn: true,
  authMethod: "claude.ai",
  apiProvider: "firstParty",
  subscriptionType: "pro",
};
const allowed = {
  status: "allowed",
  overageStatus: "rejected",
  isUsingOverage: false,
  unifiedWindows: { five_hour: { status: "allowed", utilization: 0.15 } },
};
const base = () => mkdtempSync(join(tmpdir(), "sub-"));
const project = (d: string) =>
  new Run(readFileSync(join(d, ".current"), "utf8"));
function host(outputs: unknown[], limit: any = allowed) {
  const proc = Object.assign(new EventEmitter(), {
    exitCode: null,
    kill: vi.fn(),
    stdin: new PassThrough(),
    stdout: new PassThrough(),
  });
  const inputs: any[] = [];
  proc.stdin.on("data", (chunk) => {
    inputs.push(JSON.parse(chunk.toString()));
    const events = [
      { type: "system", subtype: "init", tools: [], apiKeySource: "none" },
      { type: "rate_limit_event", rate_limit_info: limit },
      {
        type: "result",
        subtype: "success",
        result: JSON.stringify(outputs.shift()),
        usage: { output_tokens: 5 },
      },
    ];
    for (const e of events) proc.stdout.write(JSON.stringify(e) + "\n");
  });
  mocks.exec.mockReturnValue(JSON.stringify(account));
  mocks.spawn.mockReturnValue(proc);
  return { proc, inputs };
}
afterEach(() => {
  vi.resetAllMocks();
  vi.unstubAllEnvs();
});
test("reject non-personal or API credentials before sending a prompt", async () => {
  vi.stubEnv("ACETATE_PROVIDER", "subscription");
  for (const entry of [
    { subscriptionType: "team" },
    { subscriptionType: "enterprise" },
    { authMethod: "apiKey" },
    { loggedIn: false },
    { apiKeySource: "apiKeyHelper" },
    { apiProvider: "bedrock" },
  ])
    expect(() => verifyAccount({ ...account, ...entry })).toThrow();
  const env = cleanEnv({
    Path: "bin",
    ANTHROPIC_API_KEY: "private",
    CLAUDE_CODE_OAUTH_TOKEN: "private",
    ACETATE_SECRET_TEST: "private",
    ANTHROPIC_BASE_URL: "private",
  });
  expect(JSON.stringify(env)).not.toContain("private");
  mocks.exec.mockReturnValue(
    JSON.stringify({ ...account, subscriptionType: "team" }),
  );
  const dir = base();
  expect(await cli(["new", url, "request"], { brief: communicate }, dir)).toBe(
    2,
  );
  expect(project(dir).read("pending").kind).toBe("input");
  expect(mocks.spawn).not.toHaveBeenCalled();
  expect(mocks.stream).not.toHaveBeenCalled();
});
test("tool responses are passed by stdin, and model output goes through the orchestrator", async () => {
  vi.stubEnv("ACETATE_PROVIDER", "subscription");
  const { proc, inputs } = host([
    { tool: "update_brief", input: { language: "en" } },
    { output: { answer: "updated" } },
  ]);
  const dir = base();
  expect(
    await cli(
      ["new", url, "example request"],
      { ...fake, brief: communicate },
      dir,
    ),
  ).toBe(0);
  expect(project(dir).read("brief").language).toBe("en");
  expect(inputs).toHaveLength(2);
  expect(JSON.stringify(inputs[1])).toContain("turn-1");
  const args = mocks.spawn.mock.calls[0][1];
  expect(args[args.indexOf("--tools") + 1]).toBe("");
  expect(args).toContain("--no-session-persistence");
  expect(JSON.stringify(args)).not.toContain("example request");
  expect(proc.kill).toHaveBeenCalledOnce();
  expect(mocks.stream).not.toHaveBeenCalled();
});
test("usage restriction interrupts before tool dispatch with no retry or paid fallback", async () => {
  vi.stubEnv("ACETATE_PROVIDER", "subscription");
  for (const state of [
    {},
    { isUsingOverage: true },
    { overageStatus: "allowed" },
    { status: "allowed_warning" },
    { status: "rejected" },
    { unifiedWindows: { seven_day: { status: "allowed", utilization: 0.95 } } },
  ]) {
    expect(() =>
      verifyLimit(
        Object.keys(state).length ? { ...allowed, ...state } : undefined,
      ),
    ).toThrow();
  }
  const { inputs } = host(
    [{ tool: "update_brief", input: { language: "en" } }],
    { ...allowed, overageStatus: "allowed" },
  );
  const dir = base();
  expect(await cli(["new", url, "request"], { brief: communicate }, dir)).toBe(
    2,
  );
  expect(project(dir).read("pending").kind).toBe("limit");
  expect(project(dir).has("brief")).toBe(false);
  expect(inputs).toHaveLength(1);
  expect(mocks.stream).not.toHaveBeenCalled();
});
test("image tool results remain image blocks", () => {
  const image = {
    type: "image",
    source: { type: "base64", media_type: "image/png", data: "AAAA" },
  };
  const blocks = userBlocks({
    messages: [
      {
        role: "user",
        content: [{ type: "tool_result", tool_use_id: "x", content: [image] }],
      },
    ],
  } as any);
  expect(blocks[1]).toEqual(image);
});
test("explicit api uses the existing SDK alone", async () => {
  vi.stubEnv("ACETATE_PROVIDER", "api");
  mocks.stream.mockReturnValue({
    finalMessage: async () => ({
      content: [{ type: "text", text: '{"answer":"ok"}' }],
      stop_reason: "end_turn",
    }),
  });
  const dir = base();
  expect(
    await cli(["new", url, "request"], { ...fake, brief: communicate }, dir),
  ).toBe(0);
  expect(mocks.stream).toHaveBeenCalledOnce();
  expect(mocks.spawn).not.toHaveBeenCalled();
});
