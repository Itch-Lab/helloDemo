// Preserve bookmarks made before the library got its own page.
if (/^#(star|all|trash|folder-\d+)$/.test(location.hash))
  location.replace("projects.html" + location.hash);
const address = $("#url"),
  requestBox = $("#prompt"),
  destination = $("#folder");
state.folders.forEach((label, i) => destination.add(new Option(label, i)));
let custom = {};
const settings = () => ({
  zoom: custom.zoom ?? state.zoom,
  mask: custom.mask ?? state.mask,
});
$("#home-options").onclick = () => {
  const opts = settings();
  modal(
    "영상 설정",
    toggle("home-mask", "개인정보 가리기", opts.mask) +
      toggle("home-zoom", "자동 확대", opts.zoom) +
      '<div class="row spread"><span>영상</span><span>1920 × 1080 · 30 fps</span></div><div class="row spread"><span>자막</span><span>한국어</span></div>',
    "적용",
    () => {
      custom = { mask: option("home-mask"), zoom: option("home-zoom") };
      notify("영상 설정을 적용했어요");
    },
  );
};
all("[data-sample]").forEach(
  (button) =>
    (button.onclick = () => {
      const n = Number(button.dataset.sample);
      address.setCustomValidity("");
      address.value = "https://" + samples[n][1];
      requestBox.value = requests[n];
      requestBox.focus();
    }),
);
address.oninput = requestBox.oninput = () => address.setCustomValidity("");
requestBox.onkeydown = (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing)
    $("#compose").requestSubmit();
};
$("#compose").onsubmit = (e) => {
  e.preventDefault();
  if (!ensureModel()) return;
  const prompt = requestBox.value.trim();
  if (!address.value.trim()) {
    const link = prompt.match(/https?:\/\/[^\s<>"']+/i);
    if (link) address.value = link[0];
  }
  const host = serviceHost(address);
  if (!host) return;
  const sample = samples.find((s) => s[1] === host);
  const info = demoDetails(host, prompt, sample);
  modal(
    "장면 확인",
    textField("demo", "프로젝트 이름", info.title) +
      modelSummary() +
      '<div class="stack" id="checks">' +
      info.checks +
      "</div>",
    "데모 만들기",
    (data) => {
      const scenes = data.getAll("scenes");
      if (!scenes.length) return false;
      makeDemo(
        data.get("demo").trim(),
        host,
        sample?.[3] ?? 0,
        destination.value,
        scenes,
        settings(),
      );
    },
  );
  $("#checks").onchange = () =>
    ($(".modal [type=submit]").disabled = !$("#checks input:checked"));
  $(".modal [type=submit]").disabled = false;
};
