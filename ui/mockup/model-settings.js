const panel = $("#profile"),
  providerList = $("#providers");
let draft,
  primary,
  busy = false,
  timer;
function persist() {
  localStorage.setItem(connectionsKey, JSON.stringify(connections));
}
function badge(c) {
  if (!c.linked) return '<span class="badge dot">미연결</span>';
  if (!c.test) return '<span class="badge warn dot">테스트 필요</span>';
  return c.test.ok
    ? '<span class="badge ok dot">연결됨</span>'
    : '<span class="badge err dot">테스트 실패</span>';
}
function list() {
  $("#count").textContent = connections.items.length;
  providerList.innerHTML =
    connections.items
      .map((c) => {
        const p = byId(c.provider);
        return `<button class="provider-link" data-id="${c.id}" aria-pressed="${c.id === draft?.id}">
   ${logo(p)}
   <span class="provider-info"><strong>${escapeText(c.label)}</strong><span>${escapeText(c.model)}</span></span>
   <span class="indicator" data-status="${usable(c) ? "ok" : c.linked ? "warn" : "off"}" title="${usable(c) ? "테스트 통과" : c.linked ? "확인 필요" : "미연결"}"></span>
   ${c.id === connections.defaultId ? '<span class="badge accent">기본</span>' : ""}
   </button>`;
      })
      .join("") || '<p class="simulation">저장한 연결이 없어요.</p>';
}
function openConnection(c) {
  clearTimeout(timer);
  busy = false;
  draft = c ? structuredClone(c) : null;
  primary =
    !!draft &&
    (connections.defaultId === draft.id || !connections.items.length);
  list();
  renderProfile();
}
function add() {
  modal(
    "연결 추가",
    `<div class="provider-grid">${Object.entries(kinds)
      .map(
        ([kind, k]) =>
          `<section><h2>${k.title}</h2><div class="grid-options">${providers
            .filter((p) => p.kind === kind)
            .map(
              (p) => `
   <label class="model-row">${logo(p)}<strong>${p.name}</strong>
   <span class="check"><input type="radio" name="service" value="${p.id}" ${p.id === "claude" ? "checked" : ""}></span></label>`,
            )
            .join("")}</div></section>`,
      )
      .join("")}</div>`,
    "다음",
    (data) => {
      const c = newConnection(byId(data.get("service")));
      const base = c.label;
      let n = 1;
      while (connections.items.some((item) => item.label === c.label))
        c.label = base + " " + ++n;
      openConnection(c);
      requestAnimationFrame(() => {
        $("#name").focus();
        $("#name").select();
      });
    },
  );
}
function field(id, label, value, max = 64) {
  return `<div class="field"><label for="${id}">${label}</label><div class="input">
  <input id="${id}" autocomplete="off" maxlength="${max}" required value="${escapeText(value)}"></div></div>`;
}
function connectFields(p) {
  const account =
    p.kind === "account"
      ? `<div class="row">${icon("console")}${p.source}</div>`
      : "";
  const server = p.url ? field("endpoint", "서버 주소", draft.url, 240) : "";
  const api = p.env
    ? `<div class="field"><label for="env">API 키 환경 변수</label>
 <label class="select"><select id="env">${[p.env, "DEMO_API_KEY", "WORKSPACE_API_KEY"].map((name) => `<option ${name === draft.env ? "selected" : ""}>${name}</option>`).join("")}</select>${icon("down")}</label></div>`
    : "";
  return (
    server +
    api +
    `<div class="row spread account-row">
 ${account || '<span class="row">' + icon(p.kind === "api" ? "cloud" : "device") + (p.env ? "API 사용량 별도 과금" : "로컬 서버") + "</span>"}
 <button type="button" id="link" class="btn sm"></button></div>`
  );
}
function renderProfile() {
  if (!draft) {
    panel.innerHTML =
      '<div class="stack empty-profile"><h2>모델 연결</h2><button type="button" class="btn primary" id="first">연결 추가</button></div>';
    $("#first").onclick = add;
    return;
  }
  const p = byId(draft.provider),
    existing = getConnection(draft.id);
  const custom = !p.models.includes(draft.model);
  panel.innerHTML = `
 <header class="row profile-header">
   ${logo(p)}<div class="provider-info"><h2>${p.name}</h2><span>${kinds[p.kind].title}</span></div>
   <span id="status"></span>
 </header>
 <div class="stack profile-body">
   <div class="pair">
     ${field("name", "연결 이름", draft.label, 36)}
     <div class="field"><label for="model-name">모델</label>
       <label class="select"><select id="model-name">${p.models.map((name) => `<option ${draft.model === name ? "selected" : ""}>${name}</option>`).join("")}
       <option value="" ${custom ? "selected" : ""}>직접 입력</option></select>${icon("down")}</label>
     </div>
   </div>
   <div id="custom" ${custom ? "" : "hidden"}>${field("model-id", "모델 ID", custom ? draft.model : "", 80)}</div>
   <div class="stack auth">${connectFields(p)}</div>
   <div class="row spread test-area">
     <div class="provider-info" role="status" id="feedback"></div>
     <button type="button" class="btn" id="simulate">${icon("play")}연결 테스트</button>
   </div>
   ${toggle("default-model", "기본 모델로 사용", primary)}
 </div>
 <footer class="row profile-footer">
   ${existing ? `<button type="button" class="btn ghost" id="remove">${icon("trash")}삭제</button>` : ""}
   <span id="change-status" class="simulation"></span>
   <button type="button" class="btn" id="cancel">취소</button>
   <button class="btn primary" type="submit">저장</button>
 </footer>`;
  $("#model-id").disabled = !custom;
  $("#link").onclick = link;
  $("#simulate").onclick = test;
  $("#cancel").onclick = () =>
    openConnection(
      existing || getConnection(connections.defaultId) || connections.items[0],
    );
  if (existing)
    $("#remove").onclick = () =>
      modal(
        "연결 삭제",
        `<span>${escapeText(existing.label)} 연결을 삭제할까요?</span>`,
        "삭제",
        () => {
          connections.items = connections.items.filter(
            (c) => c.id !== existing.id,
          );
          if (existing.id === connections.defaultId)
            connections.defaultId = null;
          persist();
          openConnection(
            getConnection(connections.defaultId) || connections.items[0],
          );
          notify("연결을 삭제했어요");
        },
        true,
      );
  update();
}
function isDirty() {
  if (!draft) return false;
  const original = getConnection(draft.id);
  return (
    !original ||
    JSON.stringify(draft) !== JSON.stringify(original) ||
    primary !== (draft.id === connections.defaultId)
  );
}
function changes() {
  $("#change-status").textContent = isDirty() ? "저장 전" : "";
}
function update() {
  changes();
  const p = byId(draft.provider);
  $("#status").innerHTML = badge(draft);
  $("#link").textContent = draft.linked
    ? "연결 해제"
    : p.kind === "account"
      ? "계정 연결"
      : p.kind === "api"
        ? "API 연결"
        : "서버 연결";
  $("#link").disabled = busy;
  $("#simulate").disabled = busy || !draft.linked;
  $(".profile-footer [type=submit]").disabled = busy;
  const feedback = $("#feedback"),
    result = draft.test;
  const makeDefault = $("[data-option=default-model]");
  makeDefault.disabled = !usable(draft) || busy;
  makeDefault.setAttribute("aria-checked", primary && usable(draft));
  if (busy) {
    feedback.innerHTML =
      '<span class="row"><i class="spin"></i>응답 확인 중</span>';
    return;
  }
  if (!draft.linked) {
    feedback.innerHTML =
      "<strong>연결 대기</strong><span>연결 후 테스트할 수 있어요.</span>";
    return;
  }
  if (!result) {
    feedback.innerHTML =
      "<strong>테스트 대기</strong><span>모델 응답을 확인해 주세요.</span>";
    return;
  }
  const stamp = new Date(result.at).toLocaleString("ko-KR", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  feedback.innerHTML = `<strong class="${result.ok ? "passed" : "failed"}">${result.ok ? "응답 확인 완료" : "응답 실패 · 연결 정보를 확인하세요"}</strong><span>${stamp}</span>`;
}
function sync() {
  draft.label = $("#name").value.trim();
  draft.model = $("#model-name").value || $("#model-id").value.trim();
  if ($("#endpoint")) draft.url = $("#endpoint").value.trim();
  if ($("#env")) draft.env = $("#env").value;
}
function valid() {
  sync();
  const duplicate = connections.items.some(
    (c) =>
      c.id !== draft.id && draft.label.toLowerCase() === c.label.toLowerCase(),
  );
  $("#name").setCustomValidity(
    duplicate
      ? "이미 사용 중인 이름입니다."
      : draft.label
        ? ""
        : "연결 이름을 입력하세요.",
  );
  $("#model-id").setCustomValidity(draft.model ? "" : "모델 ID를 입력하세요.");
  if ($("#endpoint")) {
    let ok = false;
    try {
      const url = new URL(draft.url);
      ok =
        ["http:", "https:"].includes(url.protocol) &&
        !url.username &&
        !url.password &&
        !url.search &&
        !url.hash;
    } catch {}
    $("#endpoint").setCustomValidity(
      ok ? "" : "인증 정보가 없는 HTTP 또는 HTTPS 주소를 입력하세요.",
    );
  }
  return panel.reportValidity();
}
panel.oninput = (e) => {
  const el = e.target;
  el.setCustomValidity("");
  if (el.id === "name") {
    sync();
    changes();
    return;
  }
  if (el.id === "model-name") {
    $("#custom").hidden = $("#model-id").disabled = !!el.value;
  }
  if (["endpoint", "env"].includes(el.id)) draft.linked = false;
  sync();
  clearTimeout(timer);
  busy = false;
  draft.test = null;
  update();
};
function link() {
  if (!draft.linked && !valid()) return;
  draft.linked = !draft.linked;
  draft.test = null;
  update();
  notify(
    draft.linked
      ? "연결했어요. 응답을 테스트해 보세요."
      : "연결을 해제했어요. 저장하면 반영돼요.",
  );
}
function test() {
  if (!draft.linked || !valid()) return;
  const ok = $("#scenario").value === "ok";
  busy = true;
  update();
  timer = setTimeout(() => {
    busy = false;
    draft.test = { ok, at: Date.now() };
    update();
  }, 650);
}
panel.onsubmit = (e) => {
  e.preventDefault();
  if (!draft || busy || !valid()) return;
  const existing = getConnection(draft.id);
  if (existing) Object.assign(existing, draft);
  else connections.items.push(structuredClone(draft));
  if (option("default-model") && usable(draft))
    connections.defaultId = draft.id;
  else if (connections.defaultId === draft.id) connections.defaultId = null;
  persist();
  openConnection(draft);
  notify(
    usable(draft)
      ? "연결을 저장했어요"
      : "설정을 저장했어요. 테스트 통과 후 사용할 수 있어요.",
  );
};
panel.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-option=default-model]");
  if (btn) {
    primary = btn.getAttribute("aria-checked") !== "true";
    changes();
  }
});
$("#add").onclick = () => {
  if (isDirty())
    modal(
      "연결 추가",
      "저장하지 않은 변경 사항을 버릴까요?",
      "버리고 추가",
      () => requestAnimationFrame(add),
      true,
    );
  else add();
};
providerList.onclick = (e) => {
  const button = e.target.closest("[data-id]");
  if (!button || button.dataset.id === draft?.id) return;
  const select = () => openConnection(getConnection(button.dataset.id));
  if (isDirty())
    modal(
      "다른 연결 열기",
      "저장하지 않은 변경 사항을 버릴까요?",
      "버리고 열기",
      select,
      true,
    );
  else select();
};
openConnection(getConnection(connections.defaultId) || connections.items[0]);
