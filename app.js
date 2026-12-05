const movieGrid = document.getElementById("movieGrid");
const seriesGrid = document.getElementById("seriesGrid");
const searchInput = document.getElementById("searchInput");
let allVideos = [];

document.getElementById("year").textContent = new Date().getFullYear();

function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[ch]));
}
function card(video) {
  const poster = video.poster
    ? `<img src="${escapeHTML(video.poster)}" alt="" loading="lazy" onerror="this.remove()">`
    : `<span>▶</span>`;
  return `<article class="card">
    <a href="/watch.html?id=${encodeURIComponent(video.id)}" aria-label="Watch ${escapeHTML(video.title)}">
      <div class="poster">${poster}</div>
      <div class="card-body">
        <h3 class="card-title">${escapeHTML(video.title)}</h3>
        <p class="card-desc">${escapeHTML(video.description || "Available to stream in NightPlay.")}</p>
        <div class="card-bottom"><span class="tag">${escapeHTML(Object.keys(video.sources || {}).sort().reverse().join(" · "))}</span><span class="play-link">▶ WATCH</span></div>
      </div>
    </a>
  </article>`;
}
function render() {
  const q = searchInput.value.trim().toLowerCase();
  const filtered = allVideos.filter(v => `${v.title} ${v.description || ""}`.toLowerCase().includes(q));
  const movies = filtered.filter(v => v.category === "Movie");
  const series = filtered.filter(v => v.category === "Web Series");
  movieGrid.innerHTML = movies.length ? movies.map(card).join("") : `<div class="empty">No matching movies found.</div>`;
  seriesGrid.innerHTML = series.length ? series.map(card).join("") : `<div class="empty">No matching web series found.</div>`;
  document.getElementById("movieCount").textContent = `${movies.length} title${movies.length === 1 ? "" : "s"}`;
  document.getElementById("seriesCount").textContent = `${series.length} title${series.length === 1 ? "" : "s"}`;
  document.getElementById("globalEmpty").classList.toggle("hidden", allVideos.length > 0);
}
async function loadVideos() {
  try {
    const response = await fetch("/api/videos");
    if (!response.ok) throw new Error("Could not load video library.");
    allVideos = await response.json();
    render();
  } catch (error) {
    movieGrid.innerHTML = `<div class="empty">${escapeHTML(error.message)} Make sure the NightPlay server is running.</div>`;
    seriesGrid.innerHTML = "";
  }
}
searchInput.addEventListener("input", render);
document.getElementById("searchBtn").addEventListener("click", render);
loadVideos();
