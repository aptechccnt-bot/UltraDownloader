'use strict';

/**
 * Download engine.
 *
 * - Direct links (MP4 / MP3 / PDF / ZIP / ...) are streamed with redirect
 *   following and live progress.
 * - Video / social / audio platforms are handled through yt-dlp when it is
 *   available on the server.
 */

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const { URL } = require('url');

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
  '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

/** Check whether yt-dlp is installed and runnable. */
function isYtDlpAvailable() {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn('yt-dlp', ['--version'], { stdio: 'ignore' });
    } catch (_) {
      return resolve(false);
    }
    let done = false;
    const finish = (val) => {
      if (!done) {
        done = true;
        resolve(val);
      }
    };
    child.on('error', () => finish(false));
    child.on('close', (code) => finish(code === 0));
  });
}

/** Guess an extension from a content-type header. */
function extensionFromType(type) {
  if (!type) return '';
  const clean = String(type).split(';')[0].trim().toLowerCase();
  const map = {
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/x-matroska': '.mkv',
    'audio/mpeg': '.mp3',
    'audio/mp3': '.mp3',
    'audio/wav': '.wav',
    'audio/x-wav': '.wav',
    'audio/ogg': '.ogg',
    'audio/mp4': '.m4a',
    'audio/aac': '.aac',
    'audio/flac': '.flac',
    'application/pdf': '.pdf',
    'application/zip': '.zip',
    'application/x-zip-compressed': '.zip',
    'application/json': '.json',
    'text/plain': '.txt',
    'image/jpeg': '.jpg',
    'image/png': '.png',
    'image/gif': '.gif',
    'image/webp': '.webp'
  };
  return map[clean] || '';
}

/** Make a filename safe for the filesystem. */
function sanitizeFilename(name) {
  const cleaned = String(name || '')
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim();
  const base = cleaned || 'download';
  return base.slice(0, 180);
}

/** Find a unique path inside destDir. */
function uniquePath(dir, filename) {
  const ext = path.extname(filename);
  const stem = path.basename(filename, ext);
  let candidate = path.join(dir, filename);
  let n = 1;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, stem + '_' + n + ext);
    n += 1;
  }
  return candidate;
}

/** Extract a filename from a Content-Disposition header. */
function filenameFromDisposition(header) {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (star) {
    try {
      return sanitizeFilename(decodeURIComponent(star[1].trim().replace(/^"|"$/g, '')));
    } catch (_) {
      /* fall through */
    }
  }
  const plain = /filename\s*=\s*("?)([^";]+)\1/i.exec(header);
  if (plain) return sanitizeFilename(plain[2].trim());
  return null;
}

/**
 * Stream a direct URL to disk, following redirects.
 * onProgress receives { downloaded, total, progress, speed, eta }.
 */
function downloadDirect(url, destDir, onProgress, redirectsLeft) {
  let remaining = typeof redirectsLeft === 'number' ? redirectsLeft : 5;

  return new Promise((resolve, reject) => {
    let parsed;
    try {
      parsed = new URL(url);
    } catch (err) {
      return reject(err);
    }

    const client = parsed.protocol === 'https:' ? https : http;
    const options = {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
        Referer: parsed.origin
      }
    };

    const request = client.get(parsed, options, (response) => {
      const code = response.statusCode;

      if ([301, 302, 303, 307, 308].includes(code) && response.headers.location) {
        if (remaining <= 0) {
          response.resume();
          return reject(new Error('Too many redirects'));
        }
        const next = new URL(response.headers.location, parsed).href;
        response.resume();
        remaining -= 1;
        return downloadDirect(next, destDir, onProgress, remaining).then(resolve, reject);
      }

      if (code < 200 || code >= 300) {
        response.resume();
        return reject(new Error('Server returned HTTP ' + code));
      }

      const total = parseInt(response.headers['content-length'] || '0', 10) || 0;

      let filename =
        filenameFromDisposition(response.headers['content-disposition']) ||
        null;

      if (!filename) {
        const base = path.basename(parsed.pathname || '');
        if (base && base.includes('.')) filename = sanitizeFilename(base);
      }

      const ext = path.extname(filename || '') || extensionFromType(response.headers['content-type']);
      if (!filename) filename = 'download_' + Date.now() + ext;

      filename = sanitizeFilename(filename);
      const dest = uniquePath(destDir, filename);
      const file = fs.createWriteStream(dest);

      let downloaded = 0;
      let lastTime = Date.now();
      let lastDownloaded = 0;

      response.on('data', (chunk) => {
        downloaded += chunk.length;
        const now = Date.now();
        if (now - lastTime >= 250) {
          const speed = (downloaded - lastDownloaded) / ((now - lastTime) / 1000);
          onProgress({
            downloaded,
            total,
            progress: total ? (downloaded / total) * 100 : 0,
            speed,
            eta: total && speed > 0 ? Math.round((total - downloaded) / speed) : null
          });
          lastTime = now;
          lastDownloaded = downloaded;
        }
      });

      response.on('error', (err) => {
        file.destroy();
        fs.unlink(dest, () => {});
        reject(err);
      });

      file.on('error', (err) => {
        response.destroy();
        fs.unlink(dest, () => {});
        reject(err);
      });

      file.on('finish', () => {
        file.close(() => {
          onProgress({ downloaded, total: downloaded, progress: 100, speed: 0, eta: 0 });
          resolve({ filename: path.basename(dest), path: dest, size: downloaded });
        });
      });

      response.pipe(file);
    });

    request.on('error', reject);
    request.setTimeout(30000, () => {
      request.destroy(new Error('Request timed out'));
    });
  });
}

/** Parse a yt-dlp progress line, returning a progress object or null. */
function parseYtDlpLine(text) {
  const match = /\[download\]\s+(\d+(?:\.\d+)?)%\s+of\s+(?:~\s*)?([\d.]+)([KMG]i?B)?\s+at\s+([\d.]+)([KMG]i?B)?\/s(?:\s+ETA\s+(\d+:\d+))?/.exec(text);
  if (!match) return null;

  const mult = { '': 1, K: 1024, M: 1024 ** 2, G: 1024 ** 3, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3 };

  return {
    progress: parseFloat(match[1]),
    size: parseFloat(match[2]) * (mult[match[3] || ''] || 1),
    downloaded: (parseFloat(match[2]) * (match[1] / 100)) * (mult[match[3] || ''] || 1),
    speed: parseFloat(match[4]) * (mult[match[5] || ''] || 1),
    eta: match[6] || null
  };
}

/**
 * Download through yt-dlp.
 * onProgress receives the same shape as downloadDirect.
 */
function downloadWithYtDlp(url, destDir, onProgress) {
  return new Promise((resolve, reject) => {
    const outputTemplate = path.join(destDir, '%(title).100s.%(ext)s');

    const args = [
      '-o', outputTemplate,
      '--no-playlist',
      '--no-warnings',
      '--newline',
      '--progress',
      url
    ];

    let child;
    try {
      child = spawn('yt-dlp', args, { stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err) {
      return reject(new Error('yt-dlp could not be started: ' + err.message));
    }

    const before = new Set(fs.readdirSync(destDir));
    let lastError = '';

    const handle = (buf) => {
      const text = buf.toString();
      const parsed = parseYtDlpLine(text);
      if (parsed) onProgress(parsed);
    };

    child.stdout.on('data', handle);
    child.stderr.on('data', (buf) => {
      const text = buf.toString();
      lastError = text.trim().split('\n').pop();
      const parsed = parseYtDlpLine(text);
      if (parsed) onProgress(parsed);
    });

    child.on('error', (err) => reject(new Error('yt-dlp error: ' + err.message)));

    child.on('close', (code) => {
      const files = fs.readdirSync(destDir).filter((f) => !before.has(f));
      if (code === 0 && files.length > 0) {
        const filename = files[0];
        const filePath = path.join(destDir, filename);
        const size = fs.existsSync(filePath) ? fs.statSync(filePath).size : 0;
        onProgress({ downloaded: size, total: size, progress: 100, speed: 0, eta: 0 });
        return resolve({ filename, path: filePath, size });
      }
      if (code === 0) {
        return reject(new Error('yt-dlp finished but produced no file'));
      }
      return reject(new Error(lastError || ('yt-dlp exited with code ' + code)));
    });
  });
}

module.exports = {
  isYtDlpAvailable,
  downloadDirect,
  downloadWithYtDlp
};
