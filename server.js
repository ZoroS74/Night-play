
require("dotenv").config();

const express = require("express");
const session = require("express-session");
const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

const app = express();
const PORT = Number(process.env.PORT || 3000);
const ROOT = __dirname;
const PUBLIC_DIR = path.join(ROOT, "public");
const UPLOAD_DIR = path.join(ROOT, "uploads");
const DATA_DIR = path.join(ROOT, "data");
const CATALOG_FILE = path.join(DATA_DIR, "catalog.json");

for (const dir of [UPLOAD_DIR, DATA_DIR]) {
  fs.mkdirSync(dir, { recursive: true });
}
if (!fs.existsSync(CATALOG_FILE)) {
  fs.writeFileSync(CATALOG_FILE, "[]", "utf8");
}

app.disable("x-powered-by");
app.set("trust proxy", 1);
app.use(express.json({ limit: "1mb" }));

app.use(session({
  name: "nightplay.sid",
  secret: process.env.SESSION_SECRET || "development-only-change-this-secret",
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.use("/uploads", express.static(UPLOAD_DIR, {
  acceptRanges: true,
  fallthrough: false,
  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0
}));

app.use(express.static(PUBLIC_DIR));

function readCatalog() {
  try {
    const data = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

function writeCatalog(items) {
  const temp = CATALOG_FILE + ".tmp";
  fs.writeFileSync(temp, JSON.stringify(items, null, 2), "utf8");
  fs.renameSync(temp, CATALOG_FILE);
}

function requireAdmin(req, res, next) {
  if (req.session?.isAdmin) return next();
  res.status(401).json({ error: "Admin login required." });
}

function safeUnlink(urlPath) {
  if (!urlPath || typeof urlPath !== "string") return;
  if (!urlPath.startsWith("/uploads/")) return;

  const filename = path.basename(urlPath);
  const target = path.join(UPLOAD_DIR, filename);

  if (fs.existsSync(target)) {
    try {
      fs.unlinkSync(target);
    } catch (error) {
      console.error("File delete error:", error.message);
    }
  }
}

function deleteItemFiles(item) {
  if (!item) return;

  Object.values(item.sources || {}).forEach(safeUnlink);

  for (const season of item.seasons || []) {
    for (const episode of season.episodes || []) {
      Object.values(episode.sources || {}).forEach(safeUnlink);
    }
  }
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
  }
});

const allowedExt = new Set([".mp4", ".webm", ".ogv"]);

const upload = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024 * 1024,
    files: 3
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExt.has(ext)) {
      return cb(new Error("Use MP4, WebM, or OGV video files."));
    }
    cb(null, true);
  }
});

function getSources(files) {
  const sources = {};
  const labels = [
    ["1080p", "video1080"],
    ["720p", "video720"],
    ["480p", "video480"]
  ];

  for (const [label, field] of labels) {
    const file = files?.[field]?.[0];
    if (file) sources[label] = `/uploads/${file.filename}`;
  }

  return sources;
}

function cleanupUploadedFiles(files) {
  for (const list of Object.values(files || {})) {
    for (const file of list) {
      safeUnlink(`/uploads/${file.filename}`);
    }
  }
}

// Public API


app.get("/api/videos", (_req, res) => {
  const items = readCatalog().map(item => ({
    id: item.id,
    type: item.type || "Movie",
    title: item.title,
    category: item.category,
    description: item.description || "",
    poster: item.poster || "",
    sources: item.sources || {},
    seasons: item.seasons || [],
    createdAt: item.createdAt
  }));

  res.json(items);
});


app.get("/api/videos/:id", (req, res) => {
  const item = readCatalog().find(v => v.id === req.params.id);

  if (!item) {
    return res.status(404).json({ error: "Video not found." });
  }

  res.json(item);
});

// Admin authentication

app.post("/api/admin/login", (req, res) => {
  const expected = process.env.ADMIN_PASSWORD;

  if (!expected || expected === "change-this-password") {
    return res.status(503).json({
      error: "Set a private ADMIN_PASSWORD in Render environment variables."
    });
  }

  const supplied = String(req.body.password || "");
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);

  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Incorrect password." });
  }

  req.session.isAdmin = true;

  req.session.save(error => {
    if (error) {
      console.error("Session save error:", error);
      return res.status(500).json({
        error: "Could not save admin session."
      });
    }

    res.json({ ok: true });
  });
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(error => {
    if (error) {
      return res.status(500).json({ error: "Logout failed." });
    }

    res.clearCookie("nightplay.sid");
    res.json({ ok: true });
  });
});

app.get("/api/admin/session", (req, res) => {
  res.json({ isAdmin: Boolean(req.session?.isAdmin) });
});

// Upload a movie or a legacy single-video entry

app.post(
  "/api/admin/videos",
  requireAdmin,
  upload.fields([
    { name: "video1080", maxCount: 1 },
    { name: "video720", maxCount: 1 },
    { name: "video480", maxCount: 1 }
  ]),
  (req, res) => {
    const title = String(req.body.title || "").trim();
    const category = String(req.body.category || "").trim();
    const description = String(req.body.description || "").trim();
    const poster = String(req.body.poster || "").trim();

    const sources = getSources(req.files);

    if (!title || !["Movie", "Web Series"].includes(category)) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({
        error: "Title and a valid category are required."
      });
    }

    if (!Object.keys(sources).length) {
      return res.status(400).json({
        error: "Upload at least one video quality file."
      });
    }

    const item = {
      id: crypto.randomUUID(),
      type: category === "Movie" ? "Movie" : "Legacy Series",
      title,
      category,
      description,
      poster,
      sources,
      seasons: [],
      createdAt: new Date().toISOString()
    };

    const catalog = readCatalog();
    catalog.unshift(item);
    writeCatalog(catalog);

    res.status(201).json({ ok: true, video: item });
  }
);

// Create a new web series

app.post("/api/admin/series", requireAdmin, (req, res) => {
  const title = String(req.body.title || "").trim();
  const description = String(req.body.description || "").trim();
  const poster = String(req.body.poster || "").trim();

  if (!title) {
    return res.status(400).json({ error: "Series title is required." });
  }

  const series = {
    id: crypto.randomUUID(),
    type: "Series",
    category: "Web Series",
    title,
    description,
    poster,
    sources: {},
    seasons: [],
    createdAt: new Date().toISOString()
  };

  const catalog = readCatalog();
  catalog.unshift(series);
  writeCatalog(catalog);

  res.status(201).json({ ok: true, series });
});

// Add a season to a series

app.post("/api/admin/series/:id/seasons", requireAdmin, (req, res) => {
  const catalog = readCatalog();
  const series = catalog.find(item =>
    item.id === req.params.id && item.type === "Series"
  );

  if (!series) {
    return res.status(404).json({ error: "Series not found." });
  }

  const number = Number(req.body.seasonNumber);

  if (!Number.isInteger(number) || number < 1 || number > 100) {
    return res.status(400).json({
      error: "Enter a valid season number."
    });
  }

  if (series.seasons.some(season => season.number === number)) {
    return res.status(409).json({ error: "Season already exists." });
  }

  series.seasons.push({
    id: crypto.randomUUID(),
    number,
    episodes: []
  });

  series.seasons.sort((a, b) => a.number - b.number);
  writeCatalog(catalog);

  res.status(201).json({ ok: true, series });
});

// Add an episode to a season

app.post(
  "/api/admin/series/:id/seasons/:seasonId/episodes",
  requireAdmin,
  upload.fields([
    { name: "video1080", maxCount: 1 },
    { name: "video720", maxCount: 1 },
    { name: "video480", maxCount: 1 }
  ]),
  (req, res) => {
    const catalog = readCatalog();
    const series = catalog.find(item =>
      item.id === req.params.id && item.type === "Series"
    );

    if (!series) {
      cleanupUploadedFiles(req.files);
      return res.status(404).json({ error: "Series not found." });
    }

    const season = series.seasons.find(s => s.id === req.params.seasonId);

    if (!season) {
      cleanupUploadedFiles(req.files);
      return res.status(404).json({ error: "Season not found." });
    }

    const title = String(req.body.title || "").trim();
    const episodeNumber = Number(req.body.episodeNumber);
    const description = String(req.body.description || "").trim();
    const introStart = Number(req.body.introStart);
    const introEnd = Number(req.body.introEnd);
    const sources = getSources(req.files);

    if (!title || !Number.isInteger(episodeNumber) ||
        episodeNumber < 1 || episodeNumber > 10000) {
      cleanupUploadedFiles(req.files);
      return res.status(400).json({
        error: "Enter a valid episode title and number."
      });
    }

    if (!Object.keys(sources).length) {
      return res.status(400).json({
        error: "Upload at least one video quality file."
      });
    }

    if (season.episodes.some(ep => ep.number === episodeNumber)) {
      cleanupUploadedFiles(req.files);
      return res.status(409).json({
        error: "This episode number already exists."
      });
    }

    const episode = {
      id: crypto.randomUUID(),
      number: episodeNumber,
      title,
      description,
      sources,
      introStart: Number.isFinite(introStart) && introStart >= 0 ? introStart : null,
      introEnd: Number.isFinite(introEnd) && introEnd > introStart ? introEnd : null,
      createdAt: new Date().toISOString()
    };

    season.episodes.push(episode);
    season.episodes.sort((a, b) => a.number - b.number);

    writeCatalog(catalog);
    res.status(201).json({ ok: true, episode });
  }
);

// Delete movie or complete series

app.delete("/api/admin/videos/:id", requireAdmin, (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(v => v.id === req.params.id);

  if (!item) {
    return res.status(404).json({ error: "Video not found." });
  }

  deleteItemFiles(item);
  writeCatalog(catalog.filter(v => v.id !== req.params.id));

  res.json({ ok: true });
});

// Delete an episode

app.delete(
  "/api/admin/series/:id/seasons/:seasonId/episodes/:episodeId",
  requireAdmin,
  (req, res) => {
    const catalog = readCatalog();
    const series = catalog.find(v =>
      v.id === req.params.id && v.type === "Series"
    );

    if (!series) {
      return res.status(404).json({ error: "Series not found." });
    }

    const season = series.seasons.find(s => s.id === req.params.seasonId);

    if (!season) {
      return res.status(404).json({ error: "Season not found." });
    }

    const episode = season.episodes.find(
      ep => ep.id === req.params.episodeId
    );

    if (!episode) {
      return res.status(404).json({ error: "Episode not found." });
    }

    Object.values(episode.sources || {}).forEach(safeUnlink);
    season.episodes = season.episodes.filter(
      ep => ep.id !== req.params.episodeId
    );

    writeCatalog(catalog);
    res.json({ ok: true });
  }
);

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.use((err, _req, res, _next) => {
  console.error(err);

  if (err instanceof multer.MulterError) {
    const message = err.code === "LIMIT_FILE_SIZE"
      ? "File is too large. Maximum size is 2 GB per file."
      : err.message;

    return res.status(400).json({ error: message });
  }

  res.status(400).json({
    error: err.message || "Request failed."
  });
});

app.listen(PORT, () => {
  console.log(`NightPlay running on port ${PORT}`);

  if (!process.env.ADMIN_PASSWORD ||
      process.env.ADMIN_PASSWORD === "change-this-password") {
    console.warn("Set ADMIN_PASSWORD in Render environment variables.");
  }

  if (!process.env.SESSION_SECRET ||
      process.env.SESSION_SECRET === "development-only-change-this-secret") {
    console.warn("Set a private SESSION_SECRET in Render environment variables.");
  }
});
