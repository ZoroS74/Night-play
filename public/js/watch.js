
const video = document.getElementById("video");
const qualitySelect = document.getElementById("qualitySelect");
const statusEl = document.getElementById("playerStatus");
const infoEl = document.getElementById("watchInfo");

const seriesControls = document.getElementById("seriesControls");
const seasonSelect = document.getElementById("seasonSelect");
const episodeSelect = document.getElementById("episodeSelect");
const episodeDescription = document.getElementById("episodeDescription");

const id = new URLSearchParams(location.search).get("id");

let currentSources = {};
let currentItem = null;
let currentEpisode = null;

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function showError(message) {
  infoEl.innerHTML = `
    <div class="eyebrow">PLAYBACK ERROR</div>
    <h1>${escapeHTML(message)}</h1>
  `;

  statusEl.textContent = "Check the library or contact the site administrator.";
}

function getQualities(sources) {
  const preferred = ["1080p", "720p", "480p"];

  return preferred.filter(quality => sources && sources[quality]);
}

function loadSources(sources, keepTime = false) {
  currentSources = sources || {};

  const qualities = getQualities(currentSources);

  qualitySelect.innerHTML = "";

  if (!qualities.length) {
    video.pause();
    video.removeAttribute("src");
    video.load();

    statusEl.textContent = "No video quality file is available.";
    return;
  }

  qualities.forEach(quality => {
    const option = document.createElement("option");
    option.value = quality;
    option.textContent = quality;
    qualitySelect.appendChild(option);
  });

  qualitySelect.disabled = false;
  loadQuality(qualities[0], keepTime);
}

function loadQuality(quality, keepTime = true) {
  const source = currentSources[quality];

  if (!source) return;

  const savedTime = keepTime ? video.currentTime || 0 : 0;
  const wasPlaying = !video.paused;

  statusEl.textContent = `Loading ${quality}...`;

  video.src = source;
  video.load();

  video.addEventListener("loadedmetadata", function restore() {
    video.removeEventListener("loadedmetadata", restore);

    if (savedTime > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(
        savedTime,
        Math.max(0, video.duration - 1)
      );
    }

    statusEl.textContent =
      `${quality} · ${video.videoWidth}×${video.videoHeight || "?"}`;

    if (wasPlaying) {
      video.play().catch(() => {});
    }
  }, { once: true });
}

function showMovie(item) {
  if (seriesControls) {
    seriesControls.classList.add("hidden");
  }

  infoEl.innerHTML = `
    <div class="eyebrow">MOVIE · NOW PLAYING</div>
    <h1>${escapeHTML(item.title)}</h1>
    <p class="muted">${escapeHTML(item.description || "")}</p>
  `;

  loadSources(item.sources || {}, false);
}

function populateSeasons(seasons) {
  seasonSelect.innerHTML = "";

  seasons.forEach((season, index) => {
    const option = document.createElement("option");

    option.value = String(index);
    option.textContent = `Season ${season.number || index + 1}`;

    seasonSelect.appendChild(option);
  });
}

function populateEpisodes(season) {
  episodeSelect.innerHTML = "";

  const episodes = season.episodes || [];

  episodes.forEach((episode, index) => {
    const option = document.createElement("option");

    option.value = String(index);
    option.textContent =
      `Episode ${episode.number || index + 1}: ${episode.title || "Untitled"}`;

    episodeSelect.appendChild(option);
  });

  if (episodes.length) {
    selectEpisode(0);
  } else {
    currentEpisode = null;
    currentSources = {};
    video.pause();
    video.removeAttribute("src");
    video.load();
    qualitySelect.innerHTML = "";
    statusEl.textContent = "No episodes available in this season.";
    episodeDescription.textContent = "";
  }
}

function selectEpisode(index) {
  const seasonIndex = Number(seasonSelect.value);
  const season = currentItem.seasons[seasonIndex];

  if (!season || !season.episodes[index]) return;

  currentEpisode = season.episodes[index];

  episodeDescription.textContent =
    currentEpisode.description || "No episode description available.";

  loadSources(currentEpisode.sources || {}, false);
}

function showSeries(item) {
  const seasons = item.seasons || [];

  if (!seriesControls || !seasonSelect || !episodeSelect) {
    showError("Series player controls are missing.");
    return;
  }

  if (!seasons.length) {
    showError("No seasons are available for this series yet.");
    return;
  }

  seriesControls.classList.remove("hidden");

  infoEl.innerHTML = `
    <div class="eyebrow">WEB SERIES · NOW PLAYING</div>
    <h1>${escapeHTML(item.title)}</h1>
    <p class="muted">${escapeHTML(item.description || "")}</p>
  `;

  populateSeasons(seasons);
  populateEpisodes(seasons[0]);
}

async function init() {
  if (!id) {
    showError("Video not selected.");
    return;
  }

  try {
    statusEl.textContent = "Loading video...";

    const response = await fetch(
      `/api/videos/${encodeURIComponent(id)}`
    );

    if (!response.ok) {
      throw new Error("This video could not be found.");
    }

    const item = await response.json();

    currentItem = item;

    document.title = `${item.title} — NightPlay`;

    if (item.type === "Series" || (item.seasons || []).length > 0) {
      showSeries(item);
    } else {
      showMovie(item);
    }

  } catch (error) {
    showError(error.message);
  }
}

if (qualitySelect) {
  qualitySelect.addEventListener("change", () => {
    loadQuality(qualitySelect.value, true);
  });
}

if (seasonSelect) {
  seasonSelect.addEventListener("change", () => {
    const seasonIndex = Number(seasonSelect.value);
    const season = currentItem.seasons[seasonIndex];

    if (season) {
      populateEpisodes(season);
    }
  });
}

if (episodeSelect) {
  episodeSelect.addEventListener("change", () => {
    selectEpisode(Number(episodeSelect.value));
  });
}

video.addEventListener("error", () => {
  statusEl.textContent =
    "This video could not play. Try another quality or use H.264 + AAC MP4.";
});

init();
