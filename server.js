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
if (!fs.existsSync(CATALOG_FILE)) fs.writeFileSync(CATALOG_FILE, "[]", "utf8");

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

// express.static supports HTTP byte-range requests, which enables seeking in videos.
app.use("/uploads", express.static(UPLOAD_DIR, {
  acceptRanges: true,
  fallthrough: false,
  maxAge: process.env.NODE_ENV === "production" ? "1h" : 0
}));
app.use(express.static(PUBLIC_DIR));

function readCatalog() {
  try {
    const value = JSON.parse(fs.readFileSync(CATALOG_FILE, "utf8"));
    return Array.isArray(value) ? value : [];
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
  if (req.session && req.session.isAdmin) return next();
  return res.status(401).json({ error: "Admin login required." });
}
function safeUnlink(urlPath) {
  if (!urlPath || !urlPath.startsWith("/uploads/")) return;
  const base = path.basename(urlPath);
  const target = path.join(UPLOAD_DIR, base);
  if (target.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(target)) {
    try { fs.unlinkSync(target); } catch {}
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
  limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 3 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!allowedExt.has(ext)) return cb(new Error("Use MP4, WebM, or OGV video files."));
    cb(null, true);
  }
});

// Public API
app.get("/api/videos", (_req, res) => {
  const items = readCatalog().map(({ id, title, category, description, poster, sources, createdAt }) => ({
    id, title, category, description, poster, sources, createdAt
  }));
  res.json(items);
});

app.get("/api/videos/:id", (req, res) => {
  const item = readCatalog().find(v => v.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Video not found." });
  res.json(item);
});

app.post("/api/admin/login", (req, res) => {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || expected === "change-this-password") {
    return res.status(503).json({ error: "Set a private ADMIN_PASSWORD in your .env file first." });
  }
  const supplied = String(req.body.password || "");
  const a = Buffer.from(supplied);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: "Incorrect password." });
  }
  req.session.isAdmin = true;

req.session.save((err) => {
  if (err) {
    console.error("Session save error:", err);
    return res.status(500).json({
      error: "Could not save admin session."
    });
  }

  res.json({ ok: true });
});
});

app.post("/api/admin/logout", requireAdmin, (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});
app.get("/api/admin/session", (req, res) => {
  res.json({ isAdmin: Boolean(req.session && req.session.isAdmin) });
});

app.post("/api/admin/videos", requireAdmin, upload.fields([
  { name: "video1080", maxCount: 1 },
  { name: "video720", maxCount: 1 },
  { name: "video480", maxCount: 1 }
]), (req, res) => {
  const title = String(req.body.title || "").trim();
  const category = String(req.body.category || "").trim();
  const description = String(req.body.description || "").trim();
  const poster = String(req.body.poster || "").trim();
  if (!title || !["Movie", "Web Series"].includes(category)) {
    for (const list of Object.values(req.files || {})) list.forEach(f => safeUnlink(`/uploads/${f.filename}`));
    return res.status(400).json({ error: "Title and a valid category are required." });
  }

  const labels = [
    ["1080p", "video1080"],
    ["720p", "video720"],
    ["480p", "video480"]
  ];
  const sources = {};
  for (const [label, field] of labels) {
    const file = req.files && req.files[field] && req.files[field][0];
    if (file) sources[label] = `/uploads/${file.filename}`;
  }
  if (!Object.keys(sources).length) {
    return res.status(400).json({ error: "Upload at least one video quality file." });
  }

  const item = {
    id: crypto.randomUUID(),
    title,
    category,
    description,
    poster: poster || "",
    sources,
    createdAt: new Date().toISOString()
  };
  const catalog = readCatalog();
  catalog.unshift(item);
  writeCatalog(catalog);
  res.status(201).json({ ok: true, video: item });
});

app.delete("/api/admin/videos/:id", requireAdmin, (req, res) => {
  const catalog = readCatalog();
  const item = catalog.find(v => v.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Video not found." });
  Object.values(item.sources || {}).forEach(safeUnlink);
  writeCatalog(catalog.filter(v => v.id !== req.params.id));
  res.json({ ok: true });
});

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use((err, _req, res, _next) => {
  console.error(err);
  if (err instanceof multer.MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE"
      ? "File is too large. Server upload limit is 2 GB per file."
      : err.message;
    return res.status(400).json({ error: msg });
  }
  res.status(400).json({ error: err.message || "Request failed." });
});

app.listen(PORT, () => {
  console.log(`NightPlay is running at http://localhost:${PORT}`);
  if (!process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD === "change-this-password") {
    console.warn("Set ADMIN_PASSWORD in .env before using the admin upload page.");
  }
});
