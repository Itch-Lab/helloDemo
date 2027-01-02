// Example profiles only. No authentication, network requests or credential storage.
const kinds = {
  account: { label: "구독", title: "구독 계정", icon: "console" },
  api: { label: "API", title: "클라우드 API", icon: "cloud" },
  local: { label: "로컬", title: "로컬 서버", icon: "device" },
};
const providers = [
  {
    id: "claude",
    name: "Claude Code",
    kind: "account",
    source: "Claude 개인 구독",
    models: ["Claude Opus", "Claude Sonnet", "Claude Haiku"],
  },
  {
    id: "codex",
    name: "Codex",
    kind: "account",
    source: "ChatGPT 개인 구독",
    models: ["GPT Codex", "GPT"],
  },
  {
    id: "anthropic",
    name: "Anthropic",
    kind: "api",
    env: "ANTHROPIC_API_KEY",
    models: ["Claude Sonnet", "Claude Opus", "Claude Haiku"],
  },
  {
    id: "openai",
    name: "OpenAI",
    kind: "api",
    env: "OPENAI_API_KEY",
    models: ["GPT-4.1", "GPT-4.1 mini", "GPT-4o"],
  },
  {
    id: "google",
    name: "Google",
    kind: "api",
    env: "GEMINI_API_KEY",
    models: ["Gemini Pro", "Gemini Flash"],
  },
  {
    id: "compatible",
    name: "OpenAI 호환",
    kind: "api",
    env: "CUSTOM_API_KEY",
    url: "https://models.example/v1",
    models: ["custom-model"],
  },
  {
    id: "ollama",
    name: "Ollama",
    kind: "local",
    url: "http://localhost:11434",
    models: ["Qwen3", "Llama 3.2", "Gemma 3"],
  },
  {
    id: "lmstudio",
    name: "LM Studio",
    kind: "local",
    url: "http://localhost:1234/v1",
    models: ["Gemma 3", "Qwen3", "Mistral"],
  },
];
const byId = (id) => providers.find((p) => p.id === id);
const logo = (p) =>
  `<span class="provider-mark mark-${p.id}" aria-hidden="true">${icon(kinds[p.kind].icon)}</span>`;
const connectionsKey = "acetate-mock-connections-v1";
function newConnection(provider) {
  return {
    id: crypto.randomUUID(),
    provider: provider.id,
    label: provider.name,
    model: provider.models[0],
    url: provider.url,
    env: provider.env,
    linked: false,
    test: null,
  };
}
function usable(c) {
  return c?.linked && c.test?.ok === true;
}
function loadConnections() {
  const existing = localStorage.getItem(connectionsKey);
  if (existing) return JSON.parse(existing);
  // Retain profiles from the first version. Seed only fictional examples.
  const primary = state.defaultProvider || "claude";
  const ids = new Set([
    primary,
    ...Object.keys(state.profiles || {}),
    "claude",
    "openai",
    "ollama",
  ]);
  const items = [...ids].map((id, index) => {
    const p = byId(id),
      previous = state.profiles?.[id];
    const c = newConnection(p);
    c.label =
      { claude: "개인 Claude", openai: "OpenAI API", ollama: "로컬 Ollama" }[
        id
      ] || p.name;
    c.model = previous?.name || c.model;
    c.url = previous?.url || c.url;
    if (previous || id === primary || id === "openai") {
      c.linked = true;
      c.test = { ok: true, at: Date.now() - (2 + index * 18) * 60000 };
    }
    return c;
  });
  const initial = { items, defaultId: items[0].id };
  localStorage.setItem(connectionsKey, JSON.stringify(initial));
  return initial;
}
let connections = loadConnections();
const getConnection = (id) => connections.items.find((c) => c.id === id);
let picked = connections.defaultId;
const picker = $("#model-choice");
function selectedModel() {
  const c = getConnection(picked);
  if (!usable(c)) return null;
  const p = byId(c.provider);
  return {
    name: c.model,
    provider: p.name,
    type: kinds[p.kind].label,
    connection: c.label,
  };
}
function modelSummary() {
  const m = selectedModel();
  if (!m) return "";
  return `<div class="row spread chosen"><span>${escapeText(m.connection)} · ${escapeText(m.name)}</span><span class="badge ${m.type === "API" ? "warn" : "accent"}">${m.type === "API" ? "API · 별도 과금" : m.type}</span></div>`;
}
function displayModel() {
  const m = selectedModel();
  picker.innerHTML =
    icon("cube") +
    `<span>${m ? escapeText(m.name) : "모델 선택"}</span>` +
    (m ? "<small>" + m.type + "</small>" : "") +
    icon("down");
  picker.title = m
    ? [m.connection, m.name, m.type].join(" · ")
    : "저장한 모델 선택";
  picker.setAttribute("aria-label", "모델 선택 · " + picker.title);
}
function chooseModel() {
  connections = loadConnections();
  const ready = connections.items.filter(usable);
  const items = ready
    .map((c) => {
      const p = byId(c.provider);
      return `<label class="model-row">${logo(p)}<span class="provider-info"><strong>${escapeText(c.label)}</strong><span>${escapeText(c.model)} · ${kinds[p.kind].label}</span></span>
   ${connections.defaultId === c.id ? '<span class="badge accent">기본</span>' : ""}
   <span class="check"><input type="radio" required name="connection" value="${escapeText(c.id)}" ${c.id === picked ? "checked" : ""}></span></label>`;
    })
    .join("");
  modal(
    "모델 선택",
    `<div class="row spread"><span>테스트 통과 · ${ready.length}</span><a class="row manage" href="models.html">${icon("settings")}모델 관리</a></div>
 <div id="choices">${items || "모델 관리에서 연결 테스트를 완료해 주세요."}</div>
 <span id="picker-note">이번 데모에만 적용돼요.</span>`,
    ready.length ? "적용" : "모델 관리",
    (data) => {
      if (!ready.length) {
        location.href = "models.html";
        return;
      }
      picked = data.get("connection");
      displayModel();
    },
  );
}
function ensureModel() {
  if (selectedModel()) return true;
  chooseModel();
  return false;
}
if (picker) {
  displayModel();
  picker.onclick = chooseModel;
  window.addEventListener("storage", (e) => {
    if (e.key !== connectionsKey) return;
    const wasDefault = picked === connections.defaultId;
    connections = loadConnections();
    if (wasDefault) picked = connections.defaultId;
    displayModel();
    if (!$(".modal-bg").hidden) $(".modal-head [data-close]").click();
  });
}
