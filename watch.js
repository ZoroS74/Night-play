const video = document.getElementById("video");
const qualitySelect = document.getElementById("qualitySelect");
const statusEl = document.getElementById("playerStatus");
const infoEl = document.getElementById("watchInfo");

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[ch]));
}
const id = new URLSearchParams(location.search).get("id");
let currentSources = {};

async function init() {
  if (!id) {
    infoEl.innerHTML = `<div class="eyebrow">NIGHTPLAY</div><h1>Video not selected</h1>`;
    return;
  }
  try {
    const response = await fetch(`/api/videos/${encodeURIComponent(id)}`);
    if (!response.ok) throw new Error("This video could not be found.");
    const item = await response.json();
    document.title = `${item.title} — NightPlay`;
    infoEl.innerHTML = `<div class="eyebrow">${escapeHTML(item.category)} · NOW PLAYING</div><h1>${escapeHTML(item.title)}</h1><p class="muted">${escapeHTML(item.description || "")}</p>`;
    currentSources = item.sources || {};
    const qualities = ["1080p", "720p", "480p"].filter(q => currentSources[q]);
    qualitySelect.innerHTML = qualities.map(q => `<option value="${q}">${q}</option>`).join("");
    if (!qualities.length) throw new Error("No video quality file is available.");
    loadQuality(qualities[0], false);
  } catch (error) {
    infoEl.innerHTML = `<div class="eyebrow">PLAYBACK ERROR</div><h1>${escapeHTML(error.message)}</h1>`;
    statusEl.textContent = "Check the library or contact the site administrator.";
  }
}
function loadQuality(quality, keepTime = true) {
  const time = keepTime ? (video.currentTime || 0) : 0;
  const wasPlaying = !video.paused;
  const source = currentSources[quality];
  if (!source) return;
  statusEl.textContent = `Loading ${quality}…`;
  video.src = source;
  video.load();
  video.addEventListener("loadedmetadata", function restore() {
    video.removeEventListener("loadedmetadata", restore);
    if (time > 0 && Number.isFinite(video.duration)) video.currentTime = Math.min(time, Math.max(0, video.duration - 1));
    statusEl.textContent = `${quality} · ${video.videoWidth}×${video.videoHeight || "?"}`;
    if (wasPlaying) video.play().catch(() => {});
  });
}
qualitySelect.addEventListener("change", () => loadQuality(qualitySelect.value));
video.addEventListener("error", () => {
  statusEl.textContent = "This encode could not play in this browser. Try another quality or use H.264 + AAC MP4.";
});
init();
