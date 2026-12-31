const search = $("#search"),
  sort = $("#sort"),
  projects = $("#projects");
const section = () => location.hash.slice(1) || "all";
const folder = () =>
  section().startsWith("folder-") ? Number(section().slice(7)) : -1;
if (sort) sort.value = state.sort;
function ago(t) {
  const minutes = Math.floor((Date.now() - t) / 60000);
  return minutes < 1
    ? "방금 전"
    : minutes < 60
      ? minutes + "분 전"
      : minutes < 1440
        ? Math.floor(minutes / 60) + "시간 전"
        : Math.floor(minutes / 1440) + "일 전";
}
function card(p) {
  const title = escapeText(p.title),
    href = "result.html?id=" + p.id;
  const actions = p.trash
    ? [["undo", "복원"]]
    : [
        ["edit", "이름 변경"],
        ["folder", "폴더 이동"],
        ["copy", "복제"],
        ["trash", "휴지통으로 이동"],
      ];
  const star = p.star ? "즐겨찾기 해제" : "즐겨찾기 추가";
  return `<article data-id="${p.id}">
 <a href="${href}" class="thumb" aria-label="${title} 미리보기"><canvas></canvas><span class="duration">${clock(p.length)}</span><span class="play">${icon("play")}</span></a>
 <div class="cardline row">
  <div class="details"><a href="${href}">${title}</a><div class="meta"><span>${escapeText(p.host)}</span><span>·</span><span>${ago(p.modified)}</span></div></div>
  ${p.trash ? "" : `<button data-act="star" class="btn ghost icon sm" aria-pressed="${p.star}" aria-label="${star}" title="${star}">${icon("star")}</button>`}
  ${
    p.trash
      ? `<button class="btn sm" data-act="undo">${icon("undo")}복원</button>`
      : `
  <div class="menu-anchor">
   <button data-act="more" class="btn ghost icon sm" aria-label="더보기" aria-haspopup="menu" aria-expanded="false">${icon("more")}</button>
   <div class="menu end" role="menu" hidden>
    ${actions.map(([key, label]) => (key === "trash" ? "<hr>" : "") + `<button role="menuitem" data-act="${key}" class="${key === "trash" ? "danger" : ""}">${icon(key)}${label}</button>`).join("")}
   </div>
  </div>`
  }
 </div></article>`;
}
function render() {
  sidebar();
  if (!search) {
    const recent = state.projects
      .filter((p) => !p.trash)
      .sort((a, b) => b.modified - a.modified)
      .slice(0, 3);
    $("#recent").hidden = !recent.length;
    showCards(recent);
    return;
  }
  const id = section(),
    f = folder(),
    query = search.value.trim().toLowerCase();
  $("#title").textContent =
    state.folders[f] ??
    sections.find((row) => row[0] === id)?.[2] ??
    "프로젝트";
  $("#new").href = "new.html" + (f >= 0 ? "?folder=" + f : "");
  $("#new").hidden = id === "trash";
  const items = state.projects
    .filter(
      (p) =>
        !!p.trash === (id === "trash") &&
        (id !== "star" || p.star) &&
        (f < 0 || p.folder === f) &&
        (p.title + " " + p.host).toLowerCase().includes(query),
    )
    .sort((a, b) =>
      sort.value === "name"
        ? a.title.localeCompare(b.title, "ko")
        : sort.value === "length"
          ? b.length - a.length
          : b.modified - a.modified,
    );
  projects.className = state.layout === "grid" ? "gallery" : "listing";
  all("[data-mode]").forEach((b) =>
    b.setAttribute("aria-checked", b.dataset.mode === state.layout),
  );
  showCards(items);
  $("#empty").hidden = !!items.length;
  $("#empty h2").textContent = query
    ? "검색 결과 없음"
    : id === "trash"
      ? "휴지통이 비었어요"
      : "프로젝트 없음";
  $("#reset").hidden = !query;
}
function showCards(items) {
  projects.innerHTML = items.map(card).join("");
  all("canvas", projects).forEach((canvas, i) => poster(canvas, items[i]));
}
function changed(msg) {
  save();
  render();
  notify(msg);
}
function closeMenus() {
  all("[role=menu]").forEach((m) => (m.hidden = true));
  all("[data-act=more]").forEach((b) => b.setAttribute("aria-expanded", false));
}
document.addEventListener("click", (e) => {
  const button = e.target.closest("[data-act]"),
    opened = button?.getAttribute("aria-expanded") === "true";
  closeMenus();
  if (!button) return;
  const p = state.projects.find(
    (v) => v.id === Number(button.closest("article").dataset.id),
  );
  switch (button.dataset.act) {
    case "more": {
      if (opened) return;
      const menu = button.nextElementSibling;
      menu.hidden = false;
      button.setAttribute("aria-expanded", true);
      menu.style.top =
        menu.getBoundingClientRect().bottom > innerHeight ? "auto" : "";
      menu.style.bottom = menu.style.top ? "100%" : "";
      break;
    }
    case "star":
      p.star = !p.star;
      changed(p.star ? "즐겨찾기에 추가했어요" : "즐겨찾기를 해제했어요");
      break;
    case "trash":
      p.trash = true;
      changed("휴지통으로 이동했어요");
      break;
    case "undo":
      p.trash = false;
      changed("복원했어요");
      break;
    case "copy":
      state.projects.unshift({
        ...p,
        id: Date.now(),
        title: p.title + " 복사본",
        modified: Date.now(),
      });
      changed("프로젝트를 복제했어요");
      break;
    case "edit":
      modal(
        "이름 변경",
        textField("name", "프로젝트 이름", p.title),
        "저장",
        (data) => {
          p.title = data.get("name").trim();
          p.modified = Date.now();
          changed("이름을 변경했어요");
        },
      );
      break;
    case "folder":
      modal(
        "폴더 이동",
        `<label class="select"><select name="folder" aria-label="폴더"><option value="-1">폴더 없음</option>${state.folders.map((f, i) => `<option value="${i}" ${i === p.folder ? "selected" : ""}>${escapeText(f)}</option>`).join("")}</select>${icon("down")}</label>`,
        "이동",
        (data) => {
          p.folder = Number(data.get("folder"));
          changed("프로젝트를 이동했어요");
        },
      );
      break;
  }
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeMenus();
  if (
    e.key === "/" &&
    !e.target.matches("input,textarea") &&
    $(".modal-bg").hidden
  ) {
    e.preventDefault();
    (search || $("#prompt")).focus();
  }
});
if (search) {
  search.oninput = render;
  $("#reset").onclick = () => {
    search.value = "";
    render();
  };
  sort.onchange = () => {
    state.sort = sort.value;
    save();
    render();
  };
  all("[data-mode]").forEach(
    (b) =>
      (b.onclick = () => {
        state.layout = b.dataset.mode;
        save();
        render();
      }),
  );
  window.onhashchange = () => {
    search.value = "";
    render();
  };
}
document.fonts.ready.then(render);
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
