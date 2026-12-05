# NightPlay Online — Complete Starter Project

A responsive website starter with:
- Movie and Web Series categories
- Search
- Online video delivery from your server
- Admin login and upload page
- Separate 1080p / 720p / 480p video files with a quality selector
- Delete uploaded titles from the admin library
- HTTP byte-range support for seeking in MP4/WebM files

## Important: how multi-quality works

The quality menu does not magically create 1080p/720p/480p from one file. Prepare separate encodes of the same video, then upload each in the matching field. For best Chrome/Android compatibility use:
- Container: MP4
- Video: H.264 / AVC, `yuv420p`
- Audio: AAC
- Keep the same duration and timeline for every quality version.

This starter serves progressive MP4/WebM files with HTTP range requests. It is not an adaptive HLS/DASH transcoding pipeline. The viewer selects a fixed quality file manually.

## Requirements

- Node.js 18 or newer
- npm
- A server with enough storage and bandwidth for your video files

## Run on your computer

1. Extract the ZIP.
2. Open the extracted `NightPlay_Online_Project` folder in a terminal.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Copy `.env.example` to `.env`.
5. Change `ADMIN_PASSWORD` and `SESSION_SECRET` in `.env`.
6. Start:

   ```bash
   npm start
   ```

7. Open `http://localhost:3000`.
8. Open `http://localhost:3000/admin.html` to log in and upload videos.

## Uploading a title

1. Sign in with the `ADMIN_PASSWORD` from `.env`.
2. Enter title and choose Movie or Web Series.
3. Optionally add a public poster image URL.
4. Select one or more prepared video files in the 1080p, 720p and 480p fields.
5. Click Upload to library.
6. Return to the homepage and open the title.

The browser upload limit is 2 GB per file in this starter. Increase it only after checking your hosting provider's request-size limits, storage and bandwidth.

## Put it online

This project needs a Node.js hosting provider; it cannot be deployed as only a static HTML folder because the admin API and video file server run in `server.js`.

General deployment steps:
1. Choose a Node.js host that supports persistent disk storage and large uploads.
2. Upload this project or connect its Git repository.
3. Set the start command to `npm start`.
4. Add environment variables:
   - `ADMIN_PASSWORD` = a strong private password
   - `SESSION_SECRET` = a long random secret
   - `NODE_ENV` = `production`
   - `PORT` = usually provided by the host
5. Attach persistent storage for the `uploads/` and `data/` directories. Without persistent storage, uploaded videos or catalog data may disappear on redeploy/restart.
6. Use HTTPS.
7. Test uploading, playback, seeking and quality switching from a phone and desktop.

## Production security and scale notes

This is a learning/starter project, not a hardened commercial streaming service. Before public launch:
- Use a managed database instead of the JSON catalog.
- Store videos in object storage and deliver through a CDN.
- Use a proper identity provider or stronger admin authentication, CSRF protection, rate limiting and audit logs.
- Restrict upload size and file types; scan uploads.
- Consider HLS/DASH packaging and adaptive bitrate streaming for large audiences.
- Add backup, moderation and rights-management processes.
- Upload only content you own or have permission to distribute.

## Folder structure

```text
NightPlay_Online_Project/
├── server.js
├── package.json
├── .env.example
├── README.md
├── data/
│   └── .gitkeep
├── uploads/
│   └── .gitkeep
└── public/
    ├── index.html
    ├── watch.html
    ├── admin.html
    ├── css/style.css
    └── js/
        ├── app.js
        ├── watch.js
        └── admin.js
```
