
const video = document.getElementById("video");
const qualitySelect = document.getElementById("qualitySelect");
const statusEl = document.getElementById("playerStatus");

const movieHero = document.getElementById("movieHero");
const moviePoster = document.getElementById("moviePoster");
const movieTitle = document.getElementById("movieTitle");
const movieCategory = document.getElementById("movieCategory");
const movieDescription = document.getElementById("movieDescription");
const playMovieBtn = document.getElementById("playMovieBtn");
const playerTitle = document.getElementById("playerTitle");

const infoEl = document.getElementById("watchInfo");
const seriesControls = document.getElementById("seriesControls");
const seasonSelect = document.getElementById("seasonSelect");
const episodeSelect = document.getElementById("episodeSelect");
const episodeDescription = document.getElementById("episodeDescription");

const relatedMovies = document.getElementById("relatedMovies");

const centerPlay = document.getElementById("centerPlay");
const playPauseBtn = document.getElementById("playPauseBtn");
const muteBtn = document.getElementById("muteBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const progressBar = document.getElementById("progressBar");
const videoTime = document.getElementById("currentTime");
const videoFrame = document.getElementById("videoFrame");

const id = new URLSearchParams(location.search).get("id");

let currentSources = {};
let currentItem = null;
let currentEpisode = null;
let activeQuality = "";
let qualityLoadToken = 0;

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
  infoEl.classList.remove("hidden");
  infoEl.innerHTML = `
    <div class="eyebrow">PLAYBACK ERROR</div>
    <h1>${escapeHTML(message)}</h1>
  `;
  statusEl.textContent = message;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";

  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function updateTime() {
  const current = video.currentTime || 0;
  const duration = video.duration || 0;

  videoTime.textContent =
    `${formatTime(current)} / ${formatTime(duration)}`;

  progressBar.value = duration
    ? (current / duration) * 100
    : 0;
}

function updatePlayButtons() {
  const playing = !video.paused;

  playPauseBtn.textContent = playing ? "❚❚" : "▶";
  playPauseBtn.setAttribute(
    "aria-label",
    playing ? "Pause" : "Play"
  );

  centerPlay.classList.toggle("is-hidden", playing);
}

function togglePlay() {
  if (video.paused) {
    video.play().catch(() => {
      statusEl.textContent = "Press play to start the video.";
    });
  } else {
    video.pause();
  }
}

function toggleMute() {
  video.muted = !video.muted;
  muteBtn.textContent = video.muted ? "🔇" : "🔊";
}

async function toggleFullscreen() {
  try {
    if (!document.fullscreenElement) {
      if (videoFrame.requestFullscreen) {
        await videoFrame.requestFullscreen();
      } else if (video.webkitEnterFullscreen) {
        video.webkitEnterFullscreen();
      }
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.error("Fullscreen:", error);
  }
}

centerPlay.addEventListener("click", togglePlay);
playPauseBtn.addEventListener("click", togglePlay);
muteBtn.addEventListener("click", toggleMute);
fullscreenBtn.addEventListener("click", toggleFullscreen);

video.addEventListener("click", togglePlay);

video.addEventListener("play", updatePlayButtons);
video.addEventListener("pause", updatePlayButtons);
video.addEventListener("ended", updatePlayButtons);

video.addEventListener("timeupdate", updateTime);
video.addEventListener("loadedmetadata", updateTime);
video.addEventListener("durationchange", updateTime);

progressBar.addEventListener("input", () => {
  if (!Number.isFinite(video.duration)) return;

  video.currentTime =
    (Number(progressBar.value) / 100) * video.duration;
});

video.addEventListener("volumechange", () => {
  muteBtn.textContent = video.muted || video.volume === 0
    ? "🔇"
    : "🔊";
});

document.addEventListener("fullscreenchange", () => {
  fullscreenBtn.textContent =
    document.fullscreenElement ? "⛶" : "⛶";
});

function getQualities(sources) {
  return ["1080p", "720p", "480p"]
    .filter(q => sources && sources[q]);
}

function loadSources(sources, keepTime = false) {
  currentSources = sources || {};

  const qualities = getQualities(currentSources);

  qualitySelect.innerHTML = "";

  if (!qualities.length) {
    qualityLoadToken++;

    video.pause();
    video.removeAttribute("src");
    video.load();

    qualitySelect.disabled = true;
    activeQuality = "";

    statusEl.textContent = "No video quality file is available.";
    updateTime();
    updatePlayButtons();
    return;
  }

  qualitySelect.disabled = false;

  qualities.forEach(quality => {
    const option = document.createElement("option");
    option.value = quality;
    option.textContent = quality;
    qualitySelect.appendChild(option);
  });

  const preferred = qualities.includes(activeQuality)
    ? activeQuality
    : qualities[0];

  loadQuality(preferred, keepTime);
}

function loadQuality(quality, keepTime = true) {
  const source = currentSources[quality];
  if (!source) return;

  const token = ++qualityLoadToken;
  const savedTime = keepTime ? video.currentTime || 0 : 0;
  const wasPlaying = !video.paused;

  activeQuality = quality;
  qualitySelect.value = quality;

  statusEl.textContent = `Loading ${quality}...`;

  video.pause();
  video.src = source;
  video.load();

  video.addEventListener("loadedmetadata", function restore() {
    if (token !== qualityLoadToken) return;

    if (savedTime > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(
        savedTime,
        Math.max(0, video.duration - 1)
      );
    }

    statusEl.textContent =
      `${quality} · ${video.videoWidth}×${video.videoHeight}`;

    updateTime();

    if (wasPlaying) {
      video.play().catch(() => {});
    }
  }, { once: true });
}

function showMovie(item) {
  movieHero.classList.remove("hidden");
  infoEl.classList.add("hidden");
  seriesControls.classList.add("hidden");

  movieTitle.textContent = item.title || "Untitled Movie";
  movieCategory.textContent = item.category || "MOVIE";
  movieDescription.textContent =
    item.description || "Enjoy this movie on NightPlay.";

  if (item.poster) {
    moviePoster.src = item.poster;
    moviePoster.style.display = "block";
  } else {
    moviePoster.removeAttribute("src");
    moviePoster.style.display = "none";
  }

  playerTitle.textContent = item.title || "Movie Player";

  playMovieBtn.onclick = () => {
    document.getElementById("playerSection")
      .scrollIntoView({ behavior: "smooth" });

    if (video.src) {
      video.play().catch(() => {
        statusEl.textContent = "Press play to start the movie.";
      });
    }
  };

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
    episodeDescription.textContent = "";
    loadSources({}, false);
    statusEl.textContent = "No episodes available.";
  }
}

function selectEpisode(index) {
  const season = currentItem.seasons[Number(seasonSelect.value)];

  if (!season || !season.episodes[index]) return;

  currentEpisode = season.episodes[index];

  episodeDescription.textContent =
    currentEpisode.description || "No episode description available.";

  playerTitle.textContent = currentEpisode.title || "Episode Player";

  loadSources(currentEpisode.sources || {}, false);
}

function showSeries(item) {
  const seasons = item.seasons || [];

  movieHero.classList.add("hidden");
  infoEl.classList.remove("hidden");

  if (!seasons.length) {
    showError("No seasons are available yet.");
    return;
  }

  seriesControls.classList.remove("hidden");

  infoEl.innerHTML = `
    <div class="eyebrow">WEB SERIES · NIGHTPLAY</div>
    <h1>${escapeHTML(item.title)}</h1>
    <p class="muted">${escapeHTML(item.description || "")}</p>
  `;

  populateSeasons(seasons);
  populateEpisodes(seasons[0]);
}

function createRelatedCard(item) {
  const card = document.createElement("a");
  card.className = "card";
  card.href = `/watch.html?id=${encodeURIComponent(item.id)}`;

  const poster = document.createElement("div");
  poster.className = "poster";

  if (item.poster) {
    const img = document.createElement("img");
    img.src = item.poster;
    img.alt = item.title || "Movie";
    img.loading = "lazy";
    poster.appendChild(img);
  } else {
    poster.textContent = "▶";
  }

  const body = document.createElement("div");
  body.className = "card-body";

  const title = document.createElement("h3");
  title.className = "card-title";
  title.textContent = item.title || "Untitled";

  const description = document.createElement("p");
  description.className = "card-desc";
  description.textContent = item.description || "Watch on NightPlay";

  const bottom = document.createElement("div");
  bottom.className = "card-bottom";

  const tag = document.createElement("span");
  tag.className = "tag";
  tag.textContent = item.category || "Movie";

  const play = document.createElement("span");
  play.className = "play-link";
  play.textContent = "▶ PLAY";

  bottom.append(tag, play);
  body.append(title, description, bottom);
  card.append(poster, body);

  return card;
}

async function loadRelatedMovies() {
  try {
    const response = await fetch("/api/videos");
    if (!response.ok) throw new Error("Could not load movies.");

    const items = await response.json();

    const movies = items.filter(item =>
      item.id !== id &&
      (item.type === "Movie" || item.type === "Legacy Series")
    ).slice(0, 5);

    relatedMovies.innerHTML = "";

    if (!movies.length) {
      document.getElementById("relatedSection").classList.add("hidden");
      return;
    }

    movies.forEach(item => {
      relatedMovies.appendChild(createRelatedCard(item));
    });

  } catch (error) {
    console.error("Related movies:", error);
  }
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
      document.getElementById("relatedSection").classList.add("hidden");
    } else {
      showMovie(item);
      loadRelatedMovies();
    }

  } catch (error) {
    showError(error.message);
  }
}

qualitySelect.addEventListener("change", () => {
  loadQuality(qualitySelect.value, true);
});

seasonSelect.addEventListener("change", () => {
  const season = currentItem.seasons[Number(seasonSelect.value)];
  if (season) populateEpisodes(season);
});

episodeSelect.addEventListener("change", () => {
  selectEpisode(Number(episodeSelect.value));
});

video.addEventListener("error", () => {
  statusEl.textContent =
    "Video could not play. Check the video URL and MP4 format.";
});

updatePlayButtons();
init();
