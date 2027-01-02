const $ = (selector, base = document) => base.querySelector(selector);
const all = (selector, base = document) => [...base.querySelectorAll(selector)];
const paths = {
  cube: "m12 2 9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10",
  console: "m5 6 6 6-6 6m8 0h6",
  cloud: "M7 18a5 5 0 0 1-1-10 6 6 0 0 1 11 2 4 4 0 0 1 0 8Z",
  device: "M3 4h18v13H3zM12 17v3M8 20h8",
  arrow: "M9 6l6 6-6 6",
  home: "M3 10 12 3l9 7v10h-6v-6H9v6H3z",
  spark:
    "M10 4c0 5.3 2.7 8 8 8-5.3 0-8 2.7-8 8 0-5.3-2.7-8-8-8 5.3 0 8-2.7 8-8ZM19 2v6m-3-3h6",
  chart: "M3 3v18h18M8 15v-4m5 4V5m5 10V9",
  calendar: "M4 5h16v16H4zM4 10h16M8 3v4m8-4v4m-7 8h6",
  compass: "M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0ZM16 8l-2 6-6 2 2-6Z",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  list: "M8 5h13M8 12h13M8 19h13M3 5h.5M3 12h.5M3 19h.5",
  star: "M12 3l2.85 5.86 6.45.93-4.66 4.54 1.1 6.42L12 17.72l-5.74 3.03 1.1-6.42L2.7 9.8l6.45-.93Z",
  trash: "M3 6h18M9 6V3h6v3M5.5 6l1 15h11l1-15M10 10v7m4-7v7",
  folder:
    "M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5v8A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5z",
  sun: "M12 2v2M12 20v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  moon: "M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z",
  plus: "M12 5v14M5 12h14",
  search: "M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM20.5 20.5l-5-5",
  close: "M6 6l12 12M18 6 6 18",
  back: "M20 12H4m7-7-7 7 7 7",
  next: "M4 12h16m-7-7 7 7-7 7",
  down: "m7 10 5 5 5-5",
  check: "m5 12 4 4L19 6",
  more: "M5 12h.3M12 12h.3M19 12h.3",
  edit: "M5 19h3.5L19 8.5a2.5 2.5 0 0 0-3.5-3.5L5 15.5z",
  copy: "M9 9h12v12H9zM15 6V3H3v12h3",
  settings:
    "M4 7h10M18 7h2M4 17h4M12 17h8M18 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  link: "M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1",
  play: "M6 4v16l14-8Z",
  pause: "M8 5v14m8-14v14",
  full: "M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5",
  download: "M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4",
  undo: "M4 11h10a5 5 0 0 1 0 10h-3M9 6l-5 5 5 5",
};
const icon = (key) =>
  `<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[key]}"${key === "more" ? ' stroke-width="3"' : ""}/></svg>`;
const escapeText = (value) =>
  String(value).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
const clock = (sec) =>
  [Math.floor(sec / 60), Math.floor(sec % 60)]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const key = "acetate-mockup-v1";
const samples = [
  [
    "방문자 분석 대시보드",
    "orbitly.example",
    43,
    0,
    0,
    "대시보드 열기|기간 선택|방문자 추이 확인|보고서 내보내기",
  ],
  [
    "팀 일정 관리",
    "daywave.example",
    32,
    1,
    1,
    "주간 일정 열기|시간대 선택|회의 제목 입력|일정 저장",
  ],
  [
    "여행지 탐색과 예약",
    "roamly.example",
    56,
    2,
    0,
    "여행지 검색|지역 선택|일정 확인|예약 화면 열기",
  ],
  [
    "3D 오브젝트 편집",
    "forma.example",
    38,
    3,
    2,
    "편집기 열기|모양 선택|재질 변경|작업 저장",
  ],
  [
    "문서 작성과 공유",
    "leafnote.example",
    24,
    4,
    1,
    "문서 열기|본문 작성|목차 확인|링크 복사",
  ],
  [
    "프로젝트 보드 만들기",
    "stackit.example",
    47,
    5,
    2,
    "보드 생성|작업 추가|상태 변경|완료 확인",
  ],
];
const state = JSON.parse(localStorage.getItem(key) || "null") || {
  theme: "dark",
  layout: "grid",
  sort: "recent",
  folders: ["제품 소개", "튜토리얼", "기능 업데이트"],
  zoom: false,
  mask: true,
  projects: samples.map(([title, host, length, art, folder, lines], i) => ({
    id: i + 1,
    title,
    host,
    length,
    art,
    folder,
    scenes: lines.split("|"),
    star: [0, 3].includes(i),
    modified: Date.now() - [3, 48, 180, 1440, 2880, 5760][i] * 60000,
  })),
};
function save() {
  localStorage.setItem(key, JSON.stringify(state));
}
document.documentElement.dataset.theme = state.theme;
function notify(message) {
  const box = $(".toasts");
  box.innerHTML = `<div class="toast">${icon("check")}${escapeText(message)}<button class="toast-act">닫기</button></div>`;
  const toast = box.firstChild;
  $("button", toast).onclick = () => toast.remove();
  setTimeout(() => toast.remove(), 2700);
}
function modal(title, html, confirm, action, danger = false) {
  const bg = $(".modal-bg"),
    form = $("form", bg),
    previous = document.activeElement;
  $("#m-title").textContent = title;
  $(".modal-body").innerHTML = html;
  const button = $("[type=submit]", form);
  button.disabled = false;
  button.textContent = confirm;
  button.className = "btn " + (danger ? "danger" : "primary");
  bg.hidden = false;
  $(".layout").inert = true;
  function close() {
    bg.hidden = true;
    $(".layout").inert = false;
    previous?.focus();
  }
  bg.onclick = (e) => {
    if (e.target === bg || e.target.closest("[data-close]")) close();
  };
  bg.onkeydown = (e) => {
    if (e.key === "Escape") close();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (action(new FormData(form)) !== false) close();
  };
  ($("input,select,textarea", $(".modal-body")) || button).focus();
}
function textField(name, label, value = "") {
  return `<div class="field"><label for="m-${name}">${label}</label><div class="input"><input id="m-${name}" name="${name}" maxlength="64" required pattern=".*\\S.*" value="${escapeText(value)}"></div></div>`;
}
function toggle(name, label, value) {
  return `<div class="row spread"><span>${label}</span><button type="button" data-option="${name}" class="switch" role="switch" aria-label="${label}" aria-checked="${value}"></button></div>`;
}
function option(name) {
  return (
    $('[data-option="' + name + '"]').getAttribute("aria-checked") === "true"
  );
}
const sections = [
  ["all", "grid", "프로젝트"],
  ["star", "star", "즐겨찾기"],
  ["trash", "trash", "휴지통"],
];
function sidebar() {
  const library = document.body.dataset.screen === "library";
  const active = library
    ? location.hash.slice(1) || "all"
    : document.body.dataset.screen;
  function item(id, symbol, label, count) {
    return `<a class="sb-item" href="${library ? "" : "projects.html"}#${id}" ${active === id ? 'aria-current="page"' : ""} title="${escapeText(label)}">${icon(symbol)}<span class="sb-label">${escapeText(label)}</span>${count !== undefined ? '<span class="sb-count">' + count + "</span>" : ""}</a>`;
  }
  const visible = state.projects.filter((p) => !p.trash);
  $(".sb").innerHTML = `
 <div class="sb-top"><a class="sb-ws" href="index.html"><span class="mark"><svg viewBox="0 0 16 16"><path d="M8 2.5 13.5 12.5h-11z"/></svg></span><span class="sb-label">Acetate</span></a></div>
 <a class="sb-item" href="index.html" ${active === "home" ? 'aria-current="page"' : ""} title="홈">${icon("home")}<span class="sb-label">홈</span></a>
 ${sections.map(([id, symbol, name]) => item(id, symbol, name, id === "all" ? visible.length : undefined)).join("")}
 <hr class="sb-sep">
 <div class="folder-head row spread"><span class="sb-label">폴더</span><button class="btn ghost icon sm" id="folder-add" aria-label="새 폴더" title="새 폴더">${icon("plus")}</button></div>
 ${state.folders.map((label, i) => item("folder-" + i, "folder", label)).join("")}
 <div class="sb-end">
 <a class="sb-item" href="models.html" ${active === "models" ? 'aria-current="page"' : ""} title="모델 관리">${icon("cube")}<span class="sb-label">모델 관리</span></a>
 <button class="sb-item" id="theme" title="테마 전환">${icon(state.theme === "dark" ? "sun" : "moon")}<span class="sb-label">${state.theme === "dark" ? "라이트" : "다크"} 모드</span></button>
 <button class="sb-item" id="settings" title="설정">${icon("settings")}<span class="sb-label">설정</span></button>
 </div>`;
  $("#theme").onclick = () => {
    state.theme = state.theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = state.theme;
    save();
    sidebar();
  };
  $("#settings").onclick = () =>
    modal(
      "데모 기본 설정",
      toggle("zoom", "자동 확대", state.zoom) +
        toggle("mask", "개인정보 가리기", state.mask),
      "저장",
      () => {
        state.zoom = option("zoom");
        state.mask = option("mask");
        save();
        notify("설정을 저장했어요");
      },
    );
  $("#folder-add").onclick = () =>
    modal("새 폴더", textField("folder", "폴더 이름"), "만들기", (data) => {
      state.folders.push(data.get("folder").trim());
      save();
      sidebar();
      location.href =
        (library ? "" : "projects.html") +
        "#folder-" +
        (state.folders.length - 1);
    });
}
document.addEventListener("click", (e) => {
  const target = e.target.closest(".switch");
  if (target)
    target.setAttribute(
      "aria-checked",
      target.getAttribute("aria-checked") !== "true",
    );
});
all("[data-icon]").forEach(
  (el) => (el.innerHTML = icon(el.dataset.icon) + el.innerHTML),
);
sidebar();

const requests = [
  "최근 30일간 방문자 추이를 보여 주고 보고서를 내보내 줘.",
  "주간 일정에서 팀 회의를 추가해 줘.",
  "여행지를 검색하고 예약 화면까지 보여 줘.",
  "3D 오브젝트의 모양과 재질을 바꿔 줘.",
  "문서 작성부터 공유 링크 복사까지 보여 줘.",
  "보드에 작업을 추가하고 완료로 옮겨 줘.",
];
function serviceHost(input) {
  const addr = input.value.trim();
  try {
    const parsed = new URL(addr.includes("://") ? addr : "https://" + addr);
    if (
      !["https:", "http:"].includes(parsed.protocol) ||
      parsed.username ||
      parsed.password ||
      !parsed.hostname
    )
      throw Error();
    return parsed.hostname;
  } catch {
    input.setCustomValidity(
      addr ? "올바른 웹 주소를 입력해 주세요." : "서비스 URL을 입력해 주세요.",
    );
    input.reportValidity();
  }
}
function demoDetails(host, prompt, sample) {
  const title = sample?.[0] ?? host.slice(0, 55) + " 데모";
  const scenes = sample
    ? sample[5].split("|")
    : ["홈 화면 열기", "기능 탐색", "주요 기능 실행", "결과 확인"];
  if (prompt && prompt !== requests[sample?.[3]])
    scenes[2] = prompt.slice(0, 64);
  const checks = scenes
    .map(
      (line) =>
        `<label class="check"><input name="scenes" type="checkbox" checked value="${escapeText(line)}">${escapeText(line)}</label>`,
    )
    .join("");
  return { title, checks };
}
function makeDemo(title, host, art, folder, scenes, { zoom, mask }) {
  const id = Date.now();
  state.projects.unshift({
    id,
    title,
    host,
    art,
    folder: Number(folder),
    scenes,
    modified: id,
    length: Math.round((samples[art][2] * scenes.length) / 4),
    zoom,
    mask,
    model: selectedModel(),
    star: false,
  });
  save();
  location.href = "result.html?id=" + id;
}
