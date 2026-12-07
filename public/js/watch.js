
const video = document.getElementById("video");

const videoFrame = document.getElementById("videoFrame");
const centerPlay = document.getElementById("centerPlay");
const playPauseBtn = document.getElementById("playPauseBtn");
const currentTimeEl = document.getElementById("currentTime");
const progressBar = document.getElementById("progressBar");
const volumeSlider = document.getElementById("volumeSlider");
const muteBtn = document.getElementById("muteBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");
const playerQuality = document.getElementById("playerQuality");
const qualitySelect = document.getElementById("qualitySelect");
const playerStatus = document.getElementById("playerStatus");

const titleEl = document.getElementById("movieTitle");
const descriptionEl = document.getElementById("movieDescription");
const posterEl = document.getElementById("moviePoster");
const seasonSelect = document.getElementById("seasonSelect");
const episodeSelect = document.getElementById("episodeSelect");
const relatedContainer = document.getElementById("relatedMovies");

const playerTitle = document.getElementById("playerTitle");
const playMovieBtn = document.getElementById("playMovieBtn");
const seriesControls = document.getElementById("seriesControls");

let currentSources = [];
let currentVideoData = null;
let currentQuality = "";
let lastVolume = 1;
let loadToken = 0;

function getVideoId() {
  return new URLSearchParams(location.search).get("id");
}

function showStatus(text) {
  if (playerStatus) playerStatus.textContent = text;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "00:00";

  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function setPlayButton() {
  const paused = video.paused;

  if (playPauseBtn) {
    playPauseBtn.textContent = paused ? "▶" : "Ⅱ";
  }

  if (centerPlay) {
    centerPlay.style.display = paused ? "flex" : "none";
  }
}

// Convert server sources object into an array.
// Supports both the current server format and the older array format.
function normalizeSources(sources) {
  if (Array.isArray(sources)) {
    return sources
      .filter(item => item && item.url)
      .map(item => ({
        quality: String(item.quality || "Auto"),
        url: item.url
      }));
  }

  if (sources && typeof sources === "object") {
    return Object.entries(sources)
      .filter(([quality, url]) =>
        ["1080p", "720p", "480p"].includes(quality) &&
        typeof url === "string" &&
        url.length > 0
      )
      .map(([quality, url]) => ({ quality, url }));
  }

  return [];
}

// Play and pause
async function togglePlay() {
  if (!video.currentSrc && !video.src) {
    showStatus("Please select a video first.");
    return;
  }

  try {
    if (video.paused) {
      await video.play();
    } else {
      video.pause();
    }
  } catch (error) {
    console.error("Playback error:", error);
    showStatus("Video play nahi ho pa raha hai. Video URL check karein.");
  }

  setPlayButton();
}

centerPlay?.addEventListener("click", togglePlay);
playPauseBtn?.addEventListener("click", togglePlay);
playMovieBtn?.addEventListener("click", () => {
  document.getElementById("playerSection")?.scrollIntoView({
    behavior: "smooth"
  });

  if (video.src) togglePlay();
});

video.addEventListener("play", setPlayButton);
video.addEventListener("pause", setPlayButton);
video.addEventListener("ended", setPlayButton);

// Time and progress
function updateTime() {
  const current = video.currentTime || 0;
  const duration = video.duration || 0;

  if (currentTimeEl) {
    currentTimeEl.textContent =
      `${formatTime(current)} / ${formatTime(duration)}`;
  }

  if (progressBar && duration > 0) {
    progressBar.value = (current / duration) * 100;
  }
}

video.addEventListener("timeupdate", updateTime);
video.addEventListener("loadedmetadata", updateTime);
video.addEventListener("durationchange", updateTime);

progressBar?.addEventListener("input", () => {
  if (video.duration > 0) {
    video.currentTime =
      (Number(progressBar.value) / 100) * video.duration;
  }
});

// Volume
function updateVolumeUI() {
  if (volumeSlider) {
    volumeSlider.value = video.muted ? 0 : video.volume;
  }

  if (muteBtn) {
    muteBtn.textContent =
      video.muted || video.volume === 0 ? "🔇" : "🔊";
  }
}

volumeSlider?.addEventListener("input", () => {
  video.volume = Number(volumeSlider.value);
  video.muted = video.volume === 0;

  if (video.volume > 0) lastVolume = video.volume;

  updateVolumeUI();
});

muteBtn?.addEventListener("click", () => {
  if (video.muted || video.volume === 0) {
    video.muted = false;
    video.volume = lastVolume || 1;
  } else {
    lastVolume = video.volume;
    video.muted = true;
  }

  updateVolumeUI();
});

video.addEventListener("volumechange", updateVolumeUI);
video.volume = 1;
updateVolumeUI();

// Fullscreen
fullscreenBtn?.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await videoFrame.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.error("Fullscreen error:", error);
    showStatus("Fullscreen is not available.");
  }
});

// Quality dropdowns
function updateQualityOptions() {
  [qualitySelect, playerQuality].forEach(select => {
    if (!select) return;

    select.innerHTML = "";

    currentSources.forEach(source => {
      const option = document.createElement("option");
      option.value = source.quality;
      option.textContent = source.quality;
      select.appendChild(option);
    });

    select.disabled = currentSources.length === 0;
  });
}

function syncQualitySelectors(quality) {
  [qualitySelect, playerQuality].forEach(select => {
    if (select) select.value = quality;
  });
}

function loadQuality(quality, preserveTime = true) {
  const source = currentSources.find(
    item => item.quality === String(quality)
  );

  if (!source) return;

  const savedTime = preserveTime ? video.currentTime : 0;
  const wasPlaying = !video.paused;
  const token = ++loadToken;

  showStatus(`Loading ${source.quality}...`);

  video.src = source.url;
  video.load();

  currentQuality = source.quality;
  syncQualitySelectors(currentQuality);

  const onLoaded = async () => {
    if (token !== loadToken) return;

    if (savedTime > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(savedTime, video.duration);
    }

    if (wasPlaying) {
      try {
        await video.play();
      } catch (error) {
        console.error("Resume playback error:", error);
      }
    }

    showStatus("");
    updateTime();
    setPlayButton();
  };

  video.addEventListener("loadedmetadata", onLoaded, { once: true });
}

qualitySelect?.addEventListener("change", () => {
  loadQuality(qualitySelect.value);
});

playerQuality?.addEventListener("change", () => {
  loadQuality(playerQuality.value);
});

// Load sources from server format
function loadSources(sources) {
  currentSources = normalizeSources(sources);

  updateQualityOptions();

  if (!currentSources.length) {
    video.pause();
    video.removeAttribute("src");
    video.load();
    showStatus("No video source available.");
    setPlayButton();
    return;
  }

  const defaultSource =
    currentSources.find(item => item.quality === "1080p") ||
    currentSources.find(item => item.quality === "720p") ||
    currentSources[0];

  loadQuality(defaultSource.quality, false);
}

// Play movie or episode
function playItem(item) {
  if (!item) {
    showStatus("Video not found.");
    return;
  }

  if (playerTitle) {
    playerTitle.textContent = item.title || "Video Player";
  }

  loadSources(item.sources);
}

// Movie details
function displayDetails(data) {
  titleEl.textContent = data.title || "Untitled";
  descriptionEl.textContent = data.description || "";

  if (posterEl) {
    if (data.poster) {
      posterEl.src = data.poster;
      posterEl.style.display = "block";
    } else {
      posterEl.removeAttribute("src");
    }
  }

  const category = document.getElementById("movieCategory");
  if (category) {
    category.textContent = data.category || "MOVIE";
  }
}

// Series
function loadSeasons(seasons) {
  if (!seasonSelect || !episodeSelect) return;

  seasonSelect.innerHTML = "";
  episodeSelect.innerHTML = "";

  if (!Array.isArray(seasons) || seasons.length === 0) {
    seasonSelect.innerHTML =
      '<option value="">No seasons found</option>';

    episodeSelect.innerHTML =
      '<option value="">No episodes found</option>';

    return;
  }

  seasons.forEach((season, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = `Season ${season.number || index + 1}`;
    seasonSelect.appendChild(option);
  });

  showEpisodes(0);
}

function showEpisodes(seasonIndex) {
  if (!episodeSelect || !currentVideoData) return;

  const season = currentVideoData.seasons?.[seasonIndex];

  episodeSelect.innerHTML = "";

  if (!season || !Array.isArray(season.episodes) ||
      season.episodes.length === 0) {
    episodeSelect.innerHTML =
      '<option value="">No episodes found</option>';

    showStatus("No episodes in this season.");
    return;
  }

  season.episodes.forEach((episode, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent =
      `Episode ${episode.number || index + 1}: ${episode.title || ""}`;

    episodeSelect.appendChild(option);
  });

  playEpisode(seasonIndex, 0);
}

function playEpisode(seasonIndex, episodeIndex) {
  const episode =
    currentVideoData?.seasons?.[seasonIndex]?.episodes?.[episodeIndex];

  if (!episode) return;

  const episodeDescription = document.getElementById("episodeDescription");

  if (episodeDescription) {
    episodeDescription.textContent = episode.description || "";
  }

  playItem(episode);
}

seasonSelect?.addEventListener("change", () => {
  showEpisodes(Number(seasonSelect.value));
});

episodeSelect?.addEventListener("change", () => {
  playEpisode(
    Number(seasonSelect.value),
    Number(episodeSelect.value)
  );
});

// Related videos
async function loadRelated() {
  if (!relatedContainer) return;

  try {
    const response = await fetch("/api/videos");
    if (!response.ok) return;

    const items = await response.json();
    const currentId = getVideoId();

    relatedContainer.innerHTML = "";

    items
      .filter(item =>
        item.id !== currentId &&
        item.category === "Movie"
      )
      .slice(0, 8)
      .forEach(item => {
        const card = document.createElement("a");
        card.className = "card";
        card.href = `/watch.html?id=${encodeURIComponent(item.id)}`;

        const poster = document.createElement("div");
        poster.className = "poster";

        if (item.poster) {
          const img = document.createElement("img");
          img.src = item.poster;
          img.alt = item.title || "Movie poster";
          poster.appendChild(img);
        }

        const body = document.createElement("div");
        body.className = "card-body";

        const heading = document.createElement("h3");
        heading.className = "card-title";
        heading.textContent = item.title || "Untitled";

        body.appendChild(heading);
        card.append(poster, body);
        relatedContainer.appendChild(card);
      });
  } catch (error) {
    console.error("Related videos error:", error);
  }
}

// Load video page
async function loadVideoPage() {
  const id = getVideoId();

  if (!id) {
    showStatus("Video ID nahi mila.");
    return;
  }

  try {
    showStatus("Loading video...");

    const response = await fetch(
      `/api/videos/${encodeURIComponent(id)}`
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "Video not found.");
    }

    currentVideoData = data;
    displayDetails(data);

    const isSeries =
      String(data.type || "").toLowerCase() === "series";

    if (seriesControls) {
      seriesControls.classList.toggle("hidden", !isSeries);
    }

    if (isSeries) {
      loadSeasons(data.seasons || []);
    } else {
      playItem(data);
    }

    await loadRelated();

  } catch (error) {
    console.error("Video loading error:", error);
    showStatus(error.message || "This video could not be found.");
  }
}

// Video errors
video.addEventListener("error", () => {
  if (video.error) {
    console.error("Video error code:", video.error.code);
    showStatus(
      "Video load nahi ho raha. File format ya video URL check karein."
    );
  }
});

setPlayButton();
loadVideoPage();
