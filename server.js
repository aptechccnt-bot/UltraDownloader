'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');

const { PLATFORMS, detectPlatform } = require('./lib/platforms');
const store = require('./lib/store');
const {
  isYtDlpAvailable,
  downloadDirect,
  downloadWithYtDlp
} = require('./lib/downloader');

const PORT = process.env.PORT || 3000;
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');

if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
store.loadHistory();

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

/* ------------------------------- API ---------------------------------- */

app.get('/api/health', (req, res) => {
  res.json({ ok: true, name: 'UltraDownloader', time: new Date().toISOString() });
});

app.get('/api/platforms', (req, res) => {
  res.json({
    ok: true,
    platforms: PLATFORMS.map((p) => ({
      id: p.id,
      name: p.name,
      type: p.type,
      color: p.color,
      icon: p.icon
    }))
  });
});

app.get('/api/tools', async (req, res) => {
  res.json({ ok: true, ytDlp: await isYtDlpAvailable() });
});

app.post('/api/resolve', (req, res) => {
  const url = (req.body && req.body.url) || '';
  const platform = detectPlatform(url);

  if (!platform) {
    return res.status(400).json({ ok: false, error: 'Invalid URL. Paste a full http(s) link.' });
  }

  const method = platform.type === 'direct' ? 'direct' : 'yt-dlp';
  res.json({
    ok: true,
    platform: {
      id: platform.id,
      name: platform.name,
      type: platform.type,
      color: platform.color,
      icon: platform.icon
    },
    method
  });
});

app.post('/api/download', (req, res) => {
  const url = (req.body && req.body.url) || '';
  const platform = detectPlatform(url);

  if (!platform) {
    return res.status(400).json({ ok: false, error: 'Invalid or unsupported URL.' });
  }

  const job = store.createJob({
    url: url.trim(),
    platform: {
      id: platform.id,
      name: platform.name,
      type: platform.type,
      color: platform.color,
      icon: platform.icon
    }
  });

  res.json({ ok: true, job });
  runDownload(job.id, url.trim(), platform).catch((err) => {
    store.failJob(job.id, err && err.message ? err.message : String(err));
  });
});

app.get('/api/jobs', (req, res) => {
  res.json({ ok: true, jobs: store.listJobs() });
});

app.get('/api/jobs/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job) return res.status(404).json({ ok: false, error: 'Job not found' });
  res.json({ ok: true, job });
});

app.get('/api/history', (req, res) => {
  res.json({ ok: true, history: store.getHistory() });
});

app.get('/api/files/:id', (req, res) => {
  const job = store.getJob(req.params.id);
  if (!job || !job.filename) {
    return res.status(404).json({ ok: false, error: 'File not found' });
  }
  const filePath = path.join(DOWNLOAD_DIR, path.basename(job.filename));
  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ ok: false, error: 'File no longer exists on disk' });
  }
  res.download(filePath, path.basename(job.filename));
});

app.use((err, req, res, next) => {
  if (err && err.type === 'entity.parse.failed') {
    return res.status(400).json({ ok: false, error: 'Invalid JSON body' });
  }
  res.status(500).json({ ok: false, error: 'Internal server error' });
});

/* --------------------------- download runner -------------------------- */

async function runDownload(id, url, platform) {
  store.updateJob(id, { status: 'downloading' });

  try {
    let result;

    if (platform.type === 'direct') {
      result = await downloadDirect(url, DOWNLOAD_DIR, (p) => {
        store.updateJob(id, {
          progress: round(p.progress),
          downloaded: p.downloaded,
          size: p.total,
          speed: p.speed,
          eta: p.eta
        });
      });
    } else {
      const available = await isYtDlpAvailable();
      if (!available) {
        throw new Error(
          'yt-dlp is not installed on this server, so ' + platform.name +
          ' downloads are unavailable. Install yt-dlp to enable them.'
        );
      }
      result = await downloadWithYtDlp(url, DOWNLOAD_DIR, (p) => {
        store.updateJob(id, {
          progress: round(p.progress),
          downloaded: p.downloaded,
          size: p.size,
          speed: p.speed,
          eta: p.eta
        });
      });
    }

    store.completeJob(id, { filename: result.filename, size: result.size });
    store.addToHistory({
      jobId: id,
      url,
      platform: platform.name,
      filename: result.filename,
      size: result.size
    });
  } catch (err) {
    store.failJob(id, err && err.message ? err.message : String(err));
  }
}

function round(value) {
  return Math.round((Number(value) || 0) * 10) / 10;
}

/* ------------------------------ start -------------------------------- */

app.listen(PORT, '0.0.0.0', () => {
  console.log('UltraDownloader running at http://localhost:' + PORT);
});

module.exports = app;
