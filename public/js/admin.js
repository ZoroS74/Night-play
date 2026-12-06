const loginPanel = document.getElementById("loginPanel");
const adminPanel = document.getElementById("adminPanel");
const loginForm = document.getElementById("loginForm");
const uploadForm = document.getElementById("uploadForm");
const loginMessage = document.getElementById("loginMessage");
const uploadMessage = document.getElementById("uploadMessage");
const library = document.getElementById("adminLibrary");

async function api(url, options = {}) {
  const response = await fetch(url, { credentials: "same-origin", ...options });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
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
  loginMessage.textContent = "Signing in…";
  try {
    await api("/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: document.getElementById("adminPassword").value })
    });
    loginForm.reset();
    loginMessage.textContent = "";
    showAdmin(true);
  } catch (error) {
    loginMessage.textContent = error.message;
  }
});
document.getElementById("logoutBtn").addEventListener("click", async () => {
  try { await api("/api/admin/logout", { method: "POST" }); } catch {}
  showAdmin(false);
});
uploadForm.addEventListener("submit", async event => {
  event.preventDefault();
  uploadMessage.textContent = "Uploading… keep this page open until complete.";
  const button = document.getElementById("uploadBtn");
  button.disabled = true;
  try {
    const data = await api("/api/admin/videos", { method: "POST", body: new FormData(uploadForm) });
    uploadMessage.textContent = `Uploaded “${data.video.title}” successfully.`;
    uploadForm.reset();
    await loadLibrary();
  } catch (error) {
    uploadMessage.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
async function loadLibrary() {
  library.textContent = "Loading…";
  try {
    const videos = await api("/api/videos");
    if (!videos.length) {
      library.innerHTML = `<div class="empty">Your library is empty. Upload the first video above.</div>`;
      return;
    }
    library.innerHTML = videos.map(v => `<div class="admin-row">
      <div><strong>${escapeHTML(v.title)}</strong><small>${escapeHTML(v.category)} · ${Object.keys(v.sources || {}).join(", ")}</small></div>
      <button class="delete-btn" data-id="${escapeHTML(v.id)}">Delete</button>
    </div>`).join("");
    library.querySelectorAll(".delete-btn").forEach(btn => btn.addEventListener("click", async () => {
      if (!confirm("Delete this video and its uploaded files?")) return;
      try { await api(`/api/admin/videos/${encodeURIComponent(btn.dataset.id)}`, { method: "DELETE" }); await loadLibrary(); }
      catch (error) { alert(error.message); }
    }));
  } catch (error) {
    library.textContent = error.message;
  }
}
function escapeHTML(value = "") {
  return String(value).replace(/[&<>"']/g, ch => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  }[ch]));
}
document.getElementById("refreshBtn").addEventListener("click", loadLibrary);
checkSession();
