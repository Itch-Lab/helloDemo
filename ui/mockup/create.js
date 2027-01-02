const url = $("#url"),
  promptBox = $("#prompt"),
  brief = $("#brief"),
  folder = $("#folder");
state.folders.forEach((name, i) => folder.add(new Option(name, i)));
folder.value = new URLSearchParams(location.search).get("folder") ?? "-1";
let current = 0,
  host = "";
function choose(index, fill) {
  current = index;
  const site = samples[index][1];
  $("#host").textContent = site;
  poster($("#cover"), { art: index, host: site, length: 43, scenes: [] });
  all(".examples button").forEach((b, i) =>
    b.setAttribute("aria-pressed", index === i),
  );
  if (fill) {
    url.setCustomValidity("");
    url.value = "https://" + site;
    promptBox.value = requests[index];
  }
}
function step(second) {
  $("#request").hidden = second;
  $("#features").hidden = !second;
  $(".examples").hidden = second;
  all(".steps h2").forEach((h, i) =>
    h.classList.toggle("active", i === Number(second)),
  );
  $("#cancel").textContent = second ? "이전" : "취소";
  $("#advance").innerHTML = second
    ? icon("play") + "데모 만들기"
    : "기능 확인" + icon("next");
  $("#advance").disabled = false;
}
$("#cancel").onclick = () =>
  $("#request").hidden ? step(false) : (location.href = "projects.html");
url.oninput = () => {
  url.setCustomValidity("");
  const i = samples.findIndex((s) => url.value.includes(s[1]));
  if (i >= 0) choose(i, false);
};
$("#checks").onchange = () =>
  ($("#advance").disabled = !$("#checks input:checked"));
brief.onsubmit = (e) => {
  e.preventDefault();
  if (!ensureModel()) return;
  if (!$("#request").hidden) {
    host = serviceHost(url);
    if (!host) return;
    const sample = samples.find((s) => s[1] === host);
    if (sample) choose(sample[3], false);
    const info = demoDetails(host, promptBox.value.trim(), sample);
    $("#name").innerHTML = textField(
      "title-field",
      "프로젝트 이름",
      info.title,
    );
    $("#checks").innerHTML = info.checks;
    $("#options").innerHTML =
      toggle("create-mask", "개인정보 가리기", state.mask) +
      toggle("create-zoom", "자동 확대", state.zoom);
    step(true);
    $("#m-title-field").focus();
    return;
  }
  const scenes = all("#checks input:checked").map((el) => el.value);
  if (!scenes.length) return;
  makeDemo(
    $("#m-title-field").value.trim(),
    host,
    current,
    folder.value,
    scenes,
    {
      zoom: option("create-zoom"),
      mask: option("create-mask"),
    },
  );
};
step(false);
document.fonts.ready.then(() => {
  samples.forEach(([title, host, length, art]) => {
    const btn = document.createElement("button");
    btn.title = title;
    btn.type = "button";
    btn.setAttribute("aria-label", title);
    btn.innerHTML = "<canvas></canvas>";
    $(".examples").append(btn);
    poster(btn.firstChild, { art, host, length, scenes: [] });
    btn.onclick = () => choose(art, true);
  });
  choose(current, false);
});
