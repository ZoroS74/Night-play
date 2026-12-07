
const video = document.getElementById("video");
const videoFrame = document.getElementById("videoFrame");

const centerPlay = document.getElementById("centerPlay");
const playPauseBtn = document.getElementById("playPauseBtn");
const progressBar = document.getElementById("progressBar");
const currentTimeEl = document.getElementById("currentTime");

const volumeSlider = document.getElementById("volumeSlider");
const muteBtn = document.getElementById("muteBtn");
const fullscreenBtn = document.getElementById("fullscreenBtn");

const playerQuality = document.getElementById("playerQuality");
const qualitySelect = document.getElementById("qualitySelect");
const playbackSpeed = document.getElementById("playbackSpeed");
const audioTrack = document.getElementById("audioTrack");

const playerStatus = document.getElementById("playerStatus");
const titleEl = document.getElementById("movieTitle");
const descriptionEl = document.getElementById("movieDescription");
const playerTitle = document.getElementById("playerTitle");

const seriesControls = document.getElementById("seriesControls");
const seasonSelect = document.getElementById("seasonSelect");
const episodeSelect = document.getElementById("episodeSelect");
const episodeDescription = document.getElementById("episodeDescription");
const episodeList = document.getElementById("episodeList");

const prevEpisodeBtn = document.getElementById("prevEpisode");
const nextEpisodeBtn = document.getElementById("nextEpisode");
const autoNextCheckbox = document.getElementById("autoNext");
const skipIntroBtn = document.getElementById("skipIntro");

let currentVideoData = null;
let currentSources = [];
let currentQuality = "";
let currentSeasonIndex = 0;
let currentEpisodeIndex = 0;
let currentIntroStart = null;
let currentIntroEnd = null;
let lastVolume = 1;
let loadToken = 0;

function getVideoId() {
  return new URLSearchParams(location.search).get("id");
}

function showStatus(message) {
  if (playerStatus) playerStatus.textContent = message;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "00:00";

  const minutes = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function setPlayButton() {
  const paused = video.paused;

  playPauseBtn.textContent = paused ? "▶" : "Ⅱ";
  centerPlay.style.display = paused ? "flex" : "none";
}

async function togglePlay() {
  if (!video.src) {
    showStatus("Video source is not available.");
    return;
  }

  try {
    if (video.paused) {
      await video.play();
    } else {
      video.pause();
    }
  } catch (error) {
    console.error(error);
    showStatus("Video play nahi ho pa raha. Source check karein.");
  }
}

centerPlay.addEventListener("click", togglePlay);
playPauseBtn.addEventListener("click", togglePlay);

video.addEventListener("play", setPlayButton);
video.addEventListener("pause", setPlayButton);
video.addEventListener("ended", setPlayButton);

// Time and progress

function updateTime() {
  const current = video.currentTime || 0;
  const duration = video.duration || 0;

  currentTimeEl.textContent =
    `${formatTime(current)} / ${formatTime(duration)}`;

  if (duration > 0) {
    progressBar.value = (current / duration) * 100;
  }

  updateSkipIntro();
}

video.addEventListener("timeupdate", updateTime);
video.addEventListener("loadedmetadata", updateTime);
video.addEventListener("durationchange", updateTime);

progressBar.addEventListener("input", () => {
  if (video.duration > 0) {
    video.currentTime =
      (Number(progressBar.value) / 100) * video.duration;
  }
});

// Volume

function updateVolume() {
  volumeSlider.value = video.muted ? 0 : video.volume;

  muteBtn.textContent =
    video.muted || video.volume === 0 ? "🔇" : "🔊";
}

volumeSlider.addEventListener("input", () => {
  video.volume = Number(volumeSlider.value);
  video.muted = video.volume === 0;

  if (video.volume > 0) lastVolume = video.volume;

  updateVolume();
});

muteBtn.addEventListener("click", () => {
  if (video.muted || video.volume === 0) {
    video.muted = false;
    video.volume = lastVolume || 1;
  } else {
    lastVolume = video.volume;
    video.muted = true;
  }

  updateVolume();
});

video.addEventListener("volumechange", updateVolume);

// Fullscreen

fullscreenBtn.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await videoFrame.requestFullscreen();
    } else {
      await document.exitFullscreen();
    }
  } catch (error) {
    console.error(error);
    showStatus("Fullscreen unavailable.");
  }
});

// Playback speed

playbackSpeed.addEventListener("change", () => {
  video.playbackRate = Number(playbackSpeed.value);
});

// Audio tracks
// This feature depends on browser support and the video file.

function updateAudioTracks() {
  audioTrack.innerHTML = "";

  const tracks = video.audioTracks;

  if (!tracks || tracks.length < 2) {
    audioTrack.classList.add("hidden");
    return;
  }

  audioTrack.classList.remove("hidden");

  Array.from(tracks).forEach((track, index) => {
    const option = document.createElement("option");
    option.value = index;
    option.textContent = track.label || `Audio ${index + 1}`;
    audioTrack.appendChild(option);
  });

  audioTrack.value = String(
    Array.from(tracks).findIndex(track => track.enabled)
  );
}

audioTrack.addEventListener("change", () => {
  const tracks = video.audioTracks;
  if (!tracks) return;

  Array.from(tracks).forEach((track, index) => {
    track.enabled = index === Number(audioTrack.value);
  });
});

video.addEventListener("loadedmetadata", updateAudioTracks);

// Quality sources

function normalizeSources(sources) {
  if (Array.isArray(sources)) {
    return sources
      .filter(source => source && source.url)
      .map(source => ({
        quality: String(source.quality || "Auto"),
        url: source.url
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

function updateQualityOptions() {
  [playerQuality, qualitySelect].forEach(select => {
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

function syncQuality(quality) {
  playerQuality.value = quality;
  qualitySelect.value = quality;
}

function loadQuality(quality, preserveTime = true) {
  const source = currentSources.find(
    item => item.quality === String(quality)
  );

  if (!source) return;

  const savedTime = preserveTime ? video.currentTime : 0;
  const wasPlaying = !video.paused;
  const token = ++loadToken;

  currentQuality = source.quality;
  syncQuality(currentQuality);

  showStatus(`Loading ${source.quality}...`);

  video.onloadedmetadata = async () => {
    if (token !== loadToken) return;

    if (savedTime > 0 && Number.isFinite(video.duration)) {
      video.currentTime = Math.min(savedTime, video.duration);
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
    updateAudioTracks();
    setPlayButton();
  };

  video.src = source.url;
  video.load();
}

playerQuality.addEventListener("change", () => {
  loadQuality(playerQuality.value);
});

qualitySelect.addEventListener("change", () => {
  loadQuality(qualitySelect.value);
});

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

// Intro skip

function updateSkipIntro() {
  const canSkip =
    Number.isFinite(currentIntroStart) &&
    Number.isFinite(currentIntroEnd) &&
    video.currentTime >= currentIntroStart &&
    video.currentTime < currentIntroEnd;

  skipIntroBtn.classList.toggle("hidden", !canSkip);
}

skipIntroBtn.addEventListener("click", () => {
  if (Number.isFinite(currentIntroEnd)) {
    video.currentTime = currentIntroEnd;
    skipIntroBtn.classList.add("hidden");
  }
});

// Episode navigation

function getCurrentSeason() {
  return currentVideoData?.seasons?.[currentSeasonIndex];
}

function getCurrentEpisode() {
  return getCurrentSeason()?.episodes?.[currentEpisodeIndex];
}

function updateEpisodeNavigation() {
  const seasons = currentVideoData?.seasons || [];

  const hasPrevious =
    currentSeasonIndex > 0 || currentEpisodeIndex > 0;

  const lastSeasonIndex = seasons.length - 1;
  const lastEpisodeIndex =
    (seasons[lastSeasonIndex]?.episodes?.length || 1) - 1;

  const hasNext =
    currentSeasonIndex < lastSeasonIndex ||
    currentEpisodeIndex < lastEpisodeIndex;

  prevEpisodeBtn.disabled = !hasPrevious;
  nextEpisodeBtn.disabled = !hasNext;
}

function renderEpisodeList() {
  episodeList.innerHTML = "";

  const season = getCurrentSeason();
  if (!season || !Array.isArray(season.episodes)) return;

  season.episodes.forEach((episode, index) => {
    const button = document.createElement("button");
    button.className = "episode-item";

    if (index === currentEpisodeIndex) {
      button.classList.add("active");
    }

    const number = document.createElement("span");
    number.className = "episode-number";
    number.textContent = `EP ${episode.number || index + 1}`;

    const name = document.createElement("span");
    name.className = "episode-name";
    name.textContent = episode.title || `Episode ${index + 1}`;

    button.append(number, name);

    button.addEventListener("click", () => {
      playEpisode(currentSeasonIndex, index);
    });

    episodeList.appendChild(button);
  });
}

function playEpisode(seasonIndex, episodeIndex) {
  const episode =
    currentVideoData?.seasons?.[seasonIndex]?.episodes?.[episodeIndex];

  if (!episode) return;

  currentSeasonIndex = seasonIndex;
  currentEpisodeIndex = episodeIndex;

  seasonSelect.value = String(seasonIndex);
  episodeSelect.value = String(episodeIndex);

  currentIntroStart = Number.isFinite(Number(episode.introStart))
    ? Number(episode.introStart)
    : null;

  currentIntroEnd = Number.isFinite(Number(episode.introEnd))
    ? Number(episode.introEnd)
    : null;

  if (currentIntroStart === null || currentIntroEnd === null) {
    currentIntroStart = null;
    currentIntroEnd = null;
  }

  episodeDescription.textContent = episode.description || "";

  playerTitle.textContent =
    `${currentVideoData.title} — ${episode.title || `Episode ${episodeIndex + 1}`}`;

  loadSources(episode.sources);

  updateEpisodeNavigation();
  renderEpisodeList();

  document.getElementById("playerSection").scrollIntoView({
    behavior: "smooth",
    block: "start"
  });
}

function showEpisodes(seasonIndex) {
  const season = currentVideoData?.seasons?.[seasonIndex];

  episodeSelect.innerHTML = "";

  if (!season || !Array.isArray(season.episodes) ||
      season.episodes.length === 0) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "No episodes available";
    episodeSelect.appendChild(option);

    episodeList.innerHTML = "";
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

function loadSeasons(seasons) {
  seasonSelect.innerHTML = "";

  if (!Array.isArray(seasons) || seasons.length === 0) {
    seasonSelect.innerHTML =
      '<option value="">No seasons available</option>';
    episodeSelect.innerHTML =
      '<option value="">No episodes available</option>';
    showStatus("No seasons available.");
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

seasonSelect.addEventListener("change", () => {
  showEpisodes(Number(seasonSelect.value));
});

episodeSelect.addEventListener("change", () => {
  playEpisode(
    Number(seasonSelect.value),
    Number(episodeSelect.value)
  );
});

function goNextEpisode() {
  const seasons = currentVideoData?.seasons || [];
  const season = seasons[currentSeasonIndex];

  if (season && currentEpisodeIndex < season.episodes.length - 1) {
    playEpisode(currentSeasonIndex, currentEpisodeIndex + 1);
    return;
  }

  if (currentSeasonIndex < seasons.length - 1) {
    playEpisode(currentSeasonIndex + 1, 0);
  }
}

function goPreviousEpisode() {
  if (currentEpisodeIndex > 0) {
    playEpisode(currentSeasonIndex, currentEpisodeIndex - 1);
    return;
  }

  if (currentSeasonIndex > 0) {
    const previousSeasonIndex = currentSeasonIndex - 1;
    const previousSeason = currentVideoData.seasons[previousSeasonIndex];

    if (previousSeason?.episodes?.length) {
      playEpisode(
        previousSeasonIndex,
        previousSeason.episodes.length - 1
      );
    }
  }
}

nextEpisodeBtn.addEventListener("click", goNextEpisode);
prevEpisodeBtn.addEventListener("click", goPreviousEpisode);

video.addEventListener("ended", () => {
  if (autoNextCheckbox.checked && currentVideoData?.seasons) {
    const seasons = currentVideoData.seasons;
    const season = seasons[currentSeasonIndex];

    const hasNext =
      currentEpisodeIndex < (season?.episodes?.length || 0) - 1 ||
      currentSeasonIndex < seasons.length - 1;

    if (hasNext) goNextEpisode();
  }
});

// Movie and series details

function displayDetails(data) {
  titleEl.textContent = data.title || "Untitled";
  descriptionEl.textContent = data.description || "";

  const category = document.getElementById("movieCategory");
  category.textContent = data.category || "MOVIE";
}

// Load page

async function loadVideoPage() {
  const id = getVideoId();

  if (!id) {
    showStatus("Video ID not found.");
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

    seriesControls.classList.toggle("hidden", !isSeries);

    if (isSeries) {
      loadSeasons(data.seasons || []);
    } else {
      playerTitle.textContent = data.title || "Movie Player";
      loadSources(data.sources);
      updateEpisodeNavigation();
    }

  } catch (error) {
    console.error("Page loading error:", error);
    showStatus(error.message || "Video could not be loaded.");
  }
}

// Video errors

video.addEventListener("error", () => {
  if (video.error) {
    console.error("Video error:", video.error.code);
    showStatus("Video load nahi ho raha. Video URL ya file check karein.");
  }
});

video.addEventListener("waiting", () => {
  showStatus("Buffering...");
});

video.addEventListener("playing", () => {
  showStatus("");
});

setPlayButton();
updateVolume();
loadVideoPage();
