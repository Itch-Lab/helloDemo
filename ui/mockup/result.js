const id = Number(new URLSearchParams(location.search).get("id"));
const project = state.projects.find((p) => p.id === id) || state.projects[0];
const film = $("#film"),
  seek = $("#seek"),
  play = $("#play"),
  sceneLength = project.length / project.scenes.length;
let t = 0,
  running = false,
  speed = 1,
  last = 0,
  animation;
$("#title").textContent = project.title;
document.title = project.title + " · Acetate";
$("#host").textContent = project.host;
if (project.model) {
  const label = document.createElement("span");
  label.textContent = [
    project.model.connection || project.model.provider,
    project.model.name,
    project.model.type,
  ].join(" · ");
  $(".result-meta").append(label);
}
seek.max = project.length;
$("#total").textContent = clock(project.length);
$("#subtitles").innerHTML = toggle("subtitles", "자막 표시", true);
function paint() {
  const i = Math.min(project.scenes.length - 1, Math.floor(t / sceneLength));
  drawScreen(film, project, t, project.zoom);
  $("#elapsed").textContent = clock(t);
  seek.value = t;
  $("#caption").textContent = project.scenes[i];
  all(".scene").forEach((b, n) => b.setAttribute("aria-current", n === i));
}
function chapters() {
  $("#scenes").innerHTML = project.scenes
    .map(
      (line, i) =>
        `<button class="scene"><span>${clock(i * sceneLength)}</span><span>${escapeText(line)}</span></button>`,
    )
    .join("");
  all(".scene").forEach(
    (b, i) =>
      (b.onclick = () => {
        t = sceneLength * i;
        paint();
      }),
  );
  paint();
}
function tick(now) {
  if (!running) return;
  t = Math.min(project.length, t + ((now - last) * speed) / 1000);
  last = now;
  paint();
  if (t >= project.length) pause();
  else animation = requestAnimationFrame(tick);
}
function pause() {
  cancelAnimationFrame(animation);
  running = false;
  play.innerHTML = icon("play");
  play.setAttribute("aria-label", "재생");
}
function togglePlay() {
  if (running) return pause();
  if (t >= project.length) t = 0;
  running = true;
  last = performance.now();
  play.innerHTML = icon("pause");
  play.setAttribute("aria-label", "일시 정지");
  animation = requestAnimationFrame(tick);
}
play.onclick = film.onclick = togglePlay;
seek.oninput = () => {
  t = Number(seek.value);
  paint();
};
$("#speed").onclick = () => {
  speed = speed === 2 ? 0.5 : speed + 0.5;
  $("#speed").textContent = speed + "×";
};
$("#full").onclick = () =>
  document.fullscreenElement
    ? document.exitFullscreen()
    : $("#player").requestFullscreen();
document.addEventListener("click", (e) => {
  if (e.target.closest("[data-option=subtitles]"))
    $("#caption").hidden = !option("subtitles");
});
document.addEventListener("keydown", (e) => {
  if (
    e.code === "Space" &&
    $(".modal-bg").hidden &&
    !e.target.closest("button,input,textarea")
  ) {
    e.preventDefault();
    togglePlay();
  }
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pause();
});
$("#edit").onclick = () => {
  pause();
  modal(
    "자막 수정",
    project.scenes
      .map((line, i) => textField("line" + i, clock(i * sceneLength), line))
      .join(""),
    "저장",
    (data) => {
      project.scenes = project.scenes.map((_, i) =>
        data.get("line" + i).trim(),
      );
      project.modified = Date.now();
      save();
      chapters();
      notify("자막을 저장했어요");
    },
  );
};
$("#export").onclick = () => {
  pause();
  modal(
    "내보내기 미리보기",
    textField("filename", "파일 이름", project.title) +
      '<div class="row spread"><span>형식</span><span>MP4 · H.264</span></div><div class="row spread"><span>해상도</span><span>1920 × 1080 · 30 fps</span></div><div class="row spread"><span>재생 시간</span><span>' +
      clock(project.length) +
      "</span></div>",
    "확인",
    () => notify("목업에서는 파일을 생성하지 않아요"),
  );
};
document.fonts.ready.then(chapters);
