
const video = document.getElementById("video");

const videoFrame = document.querySelector(".video-frame");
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

// Movie and series elements
const titleEl = document.getElementById("movieTitle");
const descriptionEl = document.getElementById("movieDescription");
const posterEl = document.getElementById("moviePoster");
const seasonSelect = document.getElementById("seasonSelect");
const episodeSelect = document.getElementById("episodeSelect");
const relatedContainer = document.getElementById("relatedMovies");

let currentSources = [];
let currentVideoData = null;
let currentEpisode = null;
let lastVolume = 1;
let loadToken = 0;

// -----------------------------
// BASIC HELPERS
// -----------------------------

function getVideoId() {
  return new URLSearchParams(window.location.search).get("id");
}

function showStatus(message) {
  if (playerStatus) {
    playerStatus.textContent = message;
  }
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

// -----------------------------
// PLAY / PAUSE
// -----------------------------

async function togglePlay() {
  if (!video.src) return;

  try {
    if (video.paused) {
      await video.play();
    } else {
      video.pause();
    }
  } catch (error) {
    showStatus("Video play nahi ho pa raha hai.");
    console.error(error);
  }

  setPlayButton();
}

if (centerPlay) {
  centerPlay.addEventListener("click", togglePlay);
}

if (playPauseBtn) {
  playPauseBtn.addEventListener("click", togglePlay);
}

video.addEventListener("play", setPlayButton);
video.addEventListener("pause", setPlayButton);
video.addEventListener("ended", setPlayButton);

// -----------------------------
// TIME AND PROGRESS
// -----------------------------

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

if (progressBar) {
  progressBar.addEventListener("input", () => {
    if (video.duration > 0) {
      video.currentTime =
        (Number(progressBar.value) / 100) * video.duration;
    }
  });
}

// -----------------------------
// VOLUME AND MUTE
// -----------------------------

function updateVolumeUI() {
  if (volumeSlider) {
    volumeSlider.value = video.muted ? 0 : video.volume;
  }

  if (muteBtn) {
    muteBtn.textContent =
      video.muted || video.volume === 0 ? "🔇" : "🔊";
  }
}

if (volumeSlider) {
  volumeSlider.addEventListener("input", () => {
    video.volume = Number(volumeSlider.value);
    video.muted = video.volume === 0;

    if (video.volume > 0) {
      lastVolume = video.volume;
    }

    updateVolumeUI();
  });
}

if (muteBtn) {
  muteBtn.addEventListener("click", () => {
    if (video.muted || video.volume === 0) {
      video.muted = false;
      video.volume = lastVolume || 1;
    } else {
      lastVolume = video.volume;
      video.muted = true;
    }

    updateVolumeUI();
  });
}

video.addEventListener("volumechange", updateVolumeUI);

video.volume = 1;
updateVolumeUI();

// -----------------------------
// FULLSCREEN
// -----------------------------

if (fullscreenBtn) {
  fullscreenBtn.addEventListener("click", async () => {
    try {
      if (!document.fullscreenElement) {
        if (videoFrame?.requestFullscreen) {
          await videoFrame.requestFullscreen();
        } else if (video.requestFullscreen) {
          await video.requestFullscreen();
        }
      } else {
        await document.exitFullscreen();
      }
    } catch (error) {
      console.error("Fullscreen error:", error);
    }
  });
}

// -----------------------------
// QUALITY SELECTORS
// -----------------------------

function updateQualityOptions(sources) {
  const qualities = sources.map(source => source.quality);

  [qualitySelect, playerQuality].forEach(select => {
    if (!select) return;

    select.innerHTML = "";

    qualities.forEach(quality => {
      const option = document.createElement("option");
      option.value = quality;
      option.textContent = quality;
      select.appendChild(option);
    });

    select.disabled = qualities.length === 0;
  });
}

function syncQualitySelectors(quality) {
  [qualitySelect, playerQuality].forEach(select => {
    if (select) select.value = quality;
  });
}

function loadQuality(quality, preserveTime = true) {
  const source = currentSources.find(
    item => String(item.quality) === String(quality)
  );

  if (!source) return;

  const savedTime = preserveTime ? video.currentTime : 0;
  const wasPlaying = !video.paused;
  const token = ++loadToken;

  showStatus("Quality changing...");

  video.src = source.url;
  video.load();

  syncQualitySelectors(quality);

  video.addEventListener("loadedmetadata", async function onLoaded() {
    if (token !== loadToken) return;

    video.removeEventListener("loadedmetadata", onLoaded);

    if (savedTime > 0 && savedTime < video.duration) {
      video.currentTime = savedTime;
    }

    if (wasPlaying) {
      try {
        await video.play();
      } catch (error) {
        console.error(error);
      }
    }

    showStatus("");
    updateTime();
  });
}

if (qualitySelect) {
  qualitySelect.addEventListener("change", () => {
    loadQuality(qualitySelect.value);
  });
}

if (playerQuality) {
  playerQuality.addEventListener("change", () => {
    loadQuality(playerQuality.value);
  });
}

// -----------------------------
// LOAD VIDEO SOURCES
// -----------------------------

function loadSources(sources) {
  currentSources = Array.isArray(sources) ? sources : [];

  updateQualityOptions(currentSources);

  if (!currentSources.length) {
    showStatus("Video source available nahi hai.");
    video.removeAttribute("src");
    video.load();
    return;
  }

  const defaultSource =
    currentSources.find(item => String(item.quality) === "1080p") ||
    currentSources.find(item => String(item.quality) === "720p") ||
    currentSources[0];

  loadQuality(defaultSource.quality, false);
}

// -----------------------------
// MOVIE / EPISODE PLAYER
// -----------------------------

function playItem(item) {
  if (!item || !Array.isArray(item.sources)) {
    showStatus("Video source nahi mila.");
    return;
  }

  currentEpisode = item;
  loadSources(item.sources);
}

// -----------------------------
// MOVIE DETAILS
// -----------------------------

function displayDetails(data) {
  if (titleEl) titleEl.textContent = data.title || "Untitled";

  if (descriptionEl) {
    descriptionEl.textContent = data.description || "";
  }

  if (posterEl && data.poster) {
    posterEl.src = data.poster;
  }
}

// -----------------------------
// WEB SERIES
// -----------------------------

function loadSeasons(seasons) {
  if (!seasonSelect || !episodeSelect) return;

  seasonSelect.innerHTML = "";
  episodeSelect.innerHTML = "";

  if (!Array.isArray(seasons) || !seasons.length) {
    seasonSelect.innerHTML = '<option value="">No seasons found</option>';
    episodeSelect.innerHTML = '<option value="">No episodes found</option>';
    return;
  }

  seasons.forEach((season, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = season.title || `Season ${index + 1}`;
    seasonSelect.appendChild(option);
  });

  showEpisodes(0);

  seasonSelect.addEventListener("change", () => {
    showEpisodes(Number(seasonSelect.value));
  });
}

function showEpisodes(seasonIndex) {
  if (!episodeSelect || !currentVideoData) return;

  const season = currentVideoData.seasons?.[seasonIndex];

  episodeSelect.innerHTML = "";

  if (!season || !Array.isArray(season.episodes) ||
      !season.episodes.length) {
    episodeSelect.innerHTML = '<option value="">No episodes found</option>';
    return;
  }

  season.episodes.forEach((episode, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = episode.title || `Episode ${index + 1}`;
    episodeSelect.appendChild(option);
  });

  playEpisode(seasonIndex, 0);

  episodeSelect.onchange = () => {
    playEpisode(seasonIndex, Number(episodeSelect.value));
  };
}

function playEpisode(seasonIndex, episodeIndex) {
  const episode =
    currentVideoData?.seasons?.[seasonIndex]?.episodes?.[episodeIndex];

  if (!episode) return;

  playItem(episode);
}

// -----------------------------
// RELATED MOVIES
// -----------------------------

function loadRelated(items) {
  if (!relatedContainer) return;

  relatedContainer.innerHTML = "";

  if (!Array.isArray(items)) return;

  items.forEach(item => {
    const card = document.createElement("div");
    card.className = "movie-card";

    const img = document.createElement("img");
    img.src = item.poster || "";
    img.alt = item.title || "Movie poster";

    const heading = document.createElement("h3");
    heading.textContent = item.title || "Untitled";

    card.append(img, heading);

    card.addEventListener("click", () => {
      window.location.href =
        `watch.html?id=${encodeURIComponent(item.id)}`;
    });

    relatedContainer.appendChild(card);
  });
}

// -----------------------------
// FETCH MOVIE / SERIES
// -----------------------------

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

    if (!response.ok) {
      throw new Error("Video not found");
    }

    const data = await response.json();

    currentVideoData = data;
    displayDetails(data);

    if (data.type === "series") {
      loadSeasons(data.seasons || []);
    } else {
      playItem(data);
    }

    showStatus("");
  } catch (error) {
    console.error("Video loading error:", error);
    showStatus("This video could not be found.");
  }
}

// -----------------------------
// VIDEO ERROR HANDLING
// -----------------------------

video.addEventListener("error", () => {
  if (video.error) {
    showStatus("Video load nahi ho pa raha. Source URL check karo.");
  }
});

// -----------------------------
// START
// -----------------------------

loadVideoPage();
