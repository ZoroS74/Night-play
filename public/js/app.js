
const movieGrid = document.getElementById("movieGrid");
const seriesGrid = document.getElementById("seriesGrid");
const searchInput = document.getElementById("searchInput");

let allVideos = [];

const yearElement = document.getElementById("year");
if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[ch]));
}

function getEpisodeCount(video) {
  return (video.seasons || []).reduce(
    (total, season) => total + (season.episodes || []).length,
    0
  );
}

function getVideoLabel(video) {
  if (video.type === "Series") {
    const seasons = (video.seasons || []).length;
    const episodes = getEpisodeCount(video);

    return `${seasons} Season${seasons === 1 ? "" : "s"} · ${episodes} Episodes`;
  }

  const qualities = Object.keys(video.sources || {}).sort().reverse();
  return qualities.length ? qualities.join(" · ") : "Video";
}

function card(video) {
  const poster = video.poster
    ? `<img src="${escapeHTML(video.poster)}" alt="${escapeHTML(video.title)}" loading="lazy" onerror="this.remove()">`
    : `<span>▶</span>`;

  const label = getVideoLabel(video);

  return `
    <article class="card">
      <a href="/watch.html?id=${encodeURIComponent(video.id)}"
         aria-label="Watch ${escapeHTML(video.title)}">

        <div class="poster">${poster}</div>

        <div class="card-body">
          <h3 class="card-title">${escapeHTML(video.title)}</h3>

          <p class="card-desc">
            ${escapeHTML(video.description || "Available to stream in NightPlay.")}
          </p>

          <div class="card-bottom">
            <span class="tag">${escapeHTML(label)}</span>
            <span class="play-link">▶ WATCH</span>
          </div>
        </div>
      </a>
    </article>
  `;
}

function renderFeatured(videos) {
  const featured = document.getElementById("featured-content");

  if (!featured) return;

  if (!videos.length) {
    featured.innerHTML = `
      <span class="eyebrow">NIGHTPLAY</span>
      <h2>Your next favourite starts here.</h2>
      <p>Add your videos from the Admin Dashboard.</p>
    `;
    return;
  }

  const video = videos[0];

  featured.innerHTML = `
    <span class="eyebrow">FEATURED</span>
    <h2>${escapeHTML(video.title)}</h2>
    <p>${escapeHTML(video.description || "Discover this title on NightPlay.")}</p>
    <div>
      <a class="btn btn-primary"
         href="/watch.html?id=${encodeURIComponent(video.id)}">
        ▶ WATCH NOW
      </a>
    </div>
  `;
}

function render() {
  if (!movieGrid || !seriesGrid || !searchInput) return;

  const q = searchInput.value.trim().toLowerCase();

  const filtered = allVideos.filter(video =>
    `${video.title || ""} ${video.description || ""}`
      .toLowerCase()
      .includes(q)
  );

  const movies = filtered.filter(video =>
    video.category === "Movie"
  );

  const series = filtered.filter(video =>
    video.category === "Web Series"
  );

  movieGrid.innerHTML = movies.length
    ? movies.map(card).join("")
    : `<div class="empty">No matching movies found.</div>`;

  seriesGrid.innerHTML = series.length
    ? series.map(card).join("")
    : `<div class="empty">No matching web series found.</div>`;

  const movieCount = document.getElementById("movieCount");
  const seriesCount = document.getElementById("seriesCount");

  if (movieCount) {
    movieCount.textContent =
      `${movies.length} title${movies.length === 1 ? "" : "s"}`;
  }

  if (seriesCount) {
    seriesCount.textContent =
      `${series.length} title${series.length === 1 ? "" : "s"}`;
  }

  const globalEmpty = document.getElementById("globalEmpty");

  if (globalEmpty) {
    globalEmpty.classList.toggle("hidden", allVideos.length > 0);
  }

  renderFeatured(filtered);
}

async function loadVideos() {
  try {
    const response = await fetch("/api/videos");

    if (!response.ok) {
      throw new Error("Could not load video library.");
    }

    const data = await response.json();

    allVideos = Array.isArray(data) ? data : [];

    render();

  } catch (error) {
    if (movieGrid) {
      movieGrid.innerHTML = `
        <div class="empty">
          ${escapeHTML(error.message)}
          Make sure the NightPlay server is running.
        </div>
      `;
    }

    if (seriesGrid) {
      seriesGrid.innerHTML = "";
    }
  }
}

if (searchInput) {
  searchInput.addEventListener("input", render);
}

const searchBtn = document.getElementById("searchBtn");

if (searchBtn) {
  searchBtn.addEventListener("click", render);
}

loadVideos();
