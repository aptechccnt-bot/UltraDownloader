# UltraDownloader

Download videos, audio and files from **30+ platforms** with a clean, fast web interface.

![UltraDownloader](public/favicon.svg)

## Features

- 🎬 **30+ supported platforms** — YouTube, Vimeo, Dailymotion, Twitch, Rumble, Odysee, Facebook, Instagram, TikTok, X/Twitter, Pinterest, Snapchat, LinkedIn, Reddit, Telegram, WhatsApp, SoundCloud, Bandcamp, Audiomack, and any direct file link.
- ⚡ **Live progress** — real-time percentage, speed, ETA and downloaded size.
- 📁 **Direct link downloads** — MP4, MP3, PDF, ZIP, images and more, streamed straight to disk.
- 🧰 **yt-dlp support** — video/social/audio platforms are downloaded through `yt-dlp` when it is installed on the server.
- 🕘 **Download history** — persisted across restarts.
- 💻 **Runs everywhere** — Windows, macOS, Linux, Android, iOS (any modern browser).

## Requirements

- **Node.js 18+**
- **yt-dlp** (optional — required only for video/social/audio platforms)
  - Install: `pip install yt-dlp` or see https://github.com/yt-dlp/yt-dlp

## Quick start

```bash
# 1. Install dependencies
npm install

# 2. Start the server
npm start
```

Then open **http://localhost:3000** in your browser.

To run with auto-reload during development:

```bash
npm run dev
```

## Usage

1. Copy a link from any supported platform.
2. Paste it into the input box on the home page.
3. Press **Download** — progress appears in real time.
4. When finished, click **Download file** to save it.

### Example links

```
https://www.youtube.com/watch?v=dQw4w9WgXcQ
https://www.instagram.com/reel/C8xQ0Z0u1bA/
https://www.tiktok.com/@khaby.lame/video/7123456789
https://soundcloud.com/adele/set-fire-to-the-rain
https://example.com/file.mp4
```

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Service health check |
| `GET` | `/api/platforms` | List supported platforms |
| `GET` | `/api/tools` | Check whether `yt-dlp` is installed |
| `POST` | `/api/resolve` | Detect the platform of a URL |
| `POST` | `/api/download` | Start a download (returns a job) |
| `GET` | `/api/jobs` | List all jobs |
| `GET` | `/api/jobs/:id` | Get one job's status |
| `GET` | `/api/history` | Get download history |
| `GET` | `/api/files/:id` | Download a finished file |

### Example

```bash
curl -X POST http://localhost:3000/api/download \
  -H "Content-Type: application/json" \
  -d '{"url":"https://example.com/video.mp4"}'
```

## Project structure

```
UltraDownloader/
├── server.js            # Express server + API
├── lib/
│   ├── platforms.js     # Platform detection (30+ platforms)
│   ├── downloader.js    # Direct + yt-dlp download engine
│   └── store.js         # Job store + persistent history
├── public/              # Web UI
│   ├── index.html
│   ├── styles.css
│   ├── app.js
│   └── favicon.svg
├── downloads/           # Downloaded files (created at runtime)
├── data/                # history.json (created at runtime)
└── tests/
    └── test.js          # Platform detection + store tests
```

## Tests

```bash
npm test
```

## Configuration

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | Port the server listens on |

```bash
PORT=8080 npm start
```

## License

MIT
