
const loginPanel = document.getElementById("loginPanel");
const adminPanel = document.getElementById("adminPanel");
const loginForm = document.getElementById("loginForm");
const uploadForm = document.getElementById("uploadForm");
const loginMessage = document.getElementById("loginMessage");
const library = document.getElementById("adminLibrary");

const seriesForm = document.getElementById("seriesForm");
const seasonForm = document.getElementById("seasonForm");
const episodeForm = document.getElementById("episodeForm");

const seasonSeries = document.getElementById("seasonSeries");
const episodeSeries = document.getElementById("episodeSeries");
const episodeSeason = document.getElementById("episodeSeason");

let allItems = [];

async function api(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(data.error || "Request failed.");
  }

  return data;
}

function message(id, text) {
  document.getElementById(id).textContent = text;
}

function showAdmin(isAdmin) {
  loginPanel.classList.toggle("hidden", isAdmin);
  adminPanel.classList.toggle("hidden", !isAdmin);

  if (isAdmin) loadLibrary();
}

async function checkSession() {
  try {
    const result = await api("/api/admin/session");
    showAdmin(result.isAdmin);
  } catch {
    showAdmin(false);
  }
}

loginForm.addEventListener("submit", async event => {
  event.preventDefault();
  message("loginMessage", "Signing in...");

  try {
    await api("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        password: document.getElementById("adminPassword").value
      })
    });

    loginForm.reset();
    message("loginMessage", "");
    showAdmin(true);
  } catch (error) {
    message("loginMessage", error.message);
  }
});

document.getElementById("logoutBtn").addEventListener("click", async () => {
  try {
    await api("/api/admin/logout", { method: "POST" });
  } catch (error) {
    console.error(error);
  }

  showAdmin(false);
});

async function submitForm(form, url, successId, successText, buttonId) {
  const button = document.getElementById(buttonId);
  button.disabled = true;
  message(successId, "Please wait...");

  try {
    const data = await api(url, {
      method: "POST",
      body: new FormData(form)
    });

    message(successId, successText);
    form.reset();
    await loadLibrary();
    return data;
  } catch (error) {
    message(successId, error.message);
    return null;
  } finally {
    button.disabled = false;
  }
}

// Movie upload
uploadForm.addEventListener("submit", event => {
  event.preventDefault();

  submitForm(
    uploadForm,
    "/api/admin/videos",
    "uploadMessage",
    "Movie uploaded successfully!",
    "uploadBtn"
  );
});

// Create series
seriesForm.addEventListener("submit", async event => {
  event.preventDefault();

  const button = document.getElementById("seriesBtn");
  button.disabled = true;
  message("seriesMessage", "Creating series...");

  try {
    const data = await api("/api/admin/series", {
      method: "POST",
      body: JSON.stringify({
        title: seriesForm.elements.title.value,
        description: seriesForm.elements.description.value,
        poster: seriesForm.elements.poster.value
      }),
      headers: { "Content-Type": "application/json" }
    });

    message("seriesMessage", "Series created successfully!");
    seriesForm.reset();
    await loadLibrary();
    seasonSeries.value = data.series.id;
    episodeSeries.value = data.series.id;
    updateEpisodeSeasons();
  } catch (error) {
    message("seriesMessage", error.message);
  } finally {
    button.disabled = false;
  }
});

// Add season
seasonForm.addEventListener("submit", async event => {
  event.preventDefault();

  const id = seasonSeries.value;
  if (!id) {
    message("seasonMessage", "Please select a series.");
    return;
  }

  const button = seasonForm.querySelector("button");
  button.disabled = true;
  message("seasonMessage", "Adding season...");

  try {
    await api(`/api/admin/series/${encodeURIComponent(id)}/seasons`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        seasonNumber: seasonForm.elements.seasonNumber.value
      })
    });

    message("seasonMessage", "Season added successfully!");
    seasonForm.reset();
    await loadLibrary();
    seasonSeries.value = id;
    episodeSeries.value = id;
    updateEpisodeSeasons();
  } catch (error) {
    message("seasonMessage", error.message);
  } finally {
    button.disabled = false;
  }
});

// Update season dropdown
function updateEpisodeSeasons() {
  const id = episodeSeries.value;
  const series = allItems.find(item => item.id === id);

  episodeSeason.innerHTML = '<option value="">Select a season</option>';

  (series?.seasons || []).forEach(season => {
    const option = document.createElement("option");
    option.value = season.id;
    option.textContent = `Season ${season.number}`;
    episodeSeason.appendChild(option);
  });
}

episodeSeries.addEventListener("change", updateEpisodeSeasons);

// Upload episode
episodeForm.addEventListener("submit", async event => {
  event.preventDefault();

  const seriesId = episodeSeries.value;
  const seasonId = episodeSeason.value;

  if (!seriesId || !seasonId) {
    message("episodeMessage", "Select a series and season.");
    return;
  }

  const button = document.getElementById("episodeBtn");
  button.disabled = true;
  message("episodeMessage", "Uploading episode...");

  try {
    await api(
      `/api/admin/series/${encodeURIComponent(seriesId)}/seasons/${encodeURIComponent(seasonId)}/episodes`,
      {
        method: "POST",
        body: new FormData(episodeForm)
      }
    );

    message("episodeMessage", "Episode uploaded successfully!");
    episodeForm.reset();
    await loadLibrary();
    episodeSeries.value = seriesId;
    updateEpisodeSeasons();
    episodeSeason.value = seasonId;
  } catch (error) {
    message("episodeMessage", error.message);
  } finally {
    button.disabled = false;
  }
});

// Load library
async function loadLibrary() {
  library.textContent = "Loading...";

  try {
    allItems = await api("/api/videos");

    updateSeriesDropdowns();

    if (!allItems.length) {
      library.innerHTML =
        '<div class="empty">Your library is empty.</div>';
      return;
    }

    library.innerHTML = allItems.map(item => {
      const isSeries = item.type === "Series";

      const seasons = (item.seasons || []).map(season => {
        const episodes = (season.episodes || []).map(ep =>
          `<li>Episode ${Number(ep.number)}: ${escapeHTML(ep.title)}</li>`
        ).join("");

        return `
          <details>
            <summary>Season ${Number(season.number)}</summary>
            <ul>${episodes || "<li>No episodes yet</li>"}</ul>
          </details>
        `;
      }).join("");

      return `
        <div class="admin-row">
          <div>
            <strong>${escapeHTML(item.title)}</strong>
            <small>${escapeHTML(item.category || "")}</small>
            ${isSeries ? seasons : ""}
          </div>
          <button class="delete-btn"
            data-id="${escapeHTML(item.id)}">Delete</button>
        </div>
      `;
    }).join("");

    library.querySelectorAll(".delete-btn").forEach(button => {
      button.addEventListener("click", async () => {
        if (!confirm("Delete this content and its uploaded files?")) return;

        try {
          await api(
            `/api/admin/videos/${encodeURIComponent(button.dataset.id)}`,
            { method: "DELETE" }
          );

          await loadLibrary();
        } catch (error) {
          alert(error.message);
        }
      });
    });

  } catch (error) {
    library.textContent = error.message;
  }
}

function updateSeriesDropdowns() {
  const series = allItems.filter(item => item.type === "Series");

  [seasonSeries, episodeSeries].forEach(select => {
    const previous = select.value;

    select.innerHTML = '<option value="">Select a series</option>';

    series.forEach(item => {
      const option = document.createElement("option");
      option.value = item.id;
      option.textContent = item.title;
      select.appendChild(option);
    });

    if (series.some(item => item.id === previous)) {
      select.value = previous;
    }
  });

  updateEpisodeSeasons();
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

document.getElementById("refreshBtn")
  .addEventListener("click", loadLibrary);

checkSession();
