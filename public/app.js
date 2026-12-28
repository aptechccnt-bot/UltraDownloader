'use strict';

const form = document.getElementById('downloadForm');
const urlInput = document.getElementById('urlInput');
const downloadBtn = document.getElementById('downloadBtn');
const detected = document.getElementById('detected');
const jobList = document.getElementById('jobList');
const platformGrid = document.getElementById('platformGrid');
const historyList = document.getElementById('historyList');
const serverStatus = document.getElementById('serverStatus');

let jobs = [];
let pollTimer = null;
let detectTimer = null;

/* ------------------------------ helpers ------------------------------ */
function fmtBytes(n) {
  n = Number(n) || 0;
  if (n <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let i = 0;
  while (n >= 1024 && i < units.length - 1) { n /= 1024; i += 1; }
  return n.toFixed(n >= 10 || i === 0 ? 0 : 1) + ' ' + units[i];
}

function fmtSpeed(n) { return n ? fmtBytes(n) + '/s' : '—'; }

function fmtEta(s) {
  if (s === null || s === undefined || s === '') return '—';
  const m = String(s).match(/(\d+):(\d+)/);
  if (m) {
    const sec = (Number(m[1]) * 60) + Number(m[2]);
    return sec < 60 ? sec + 's' : Math.floor(sec / 60) + 'm ' + (sec % 60) + 's';
  }
  const num = Number(s);
  if (!num || num <= 0) return '—';
  return num < 60 ? num + 's' : Math.floor(num / 60) + 'm ' + (num % 60) + 's';
}

function esc(value) {
  return String(value === null || value === undefined ? '' : value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])
  );
}

async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || ('HTTP ' + res.status));
  return data;
}

/* ------------------------------ data load ---------------------------- */
async function loadPlatforms() {
  try {
    const { platforms } = await api('/api/platforms');
    platformGrid.innerHTML = platforms.map((p) => `
      <div class="platform-card">
        <span class="p-icon" style="background:${esc(p.color)}">${esc(p.icon)}</span>
        <span class="p-name">${esc(p.name)}</span>
        <span class="p-type">${esc(p.type)}</span>
      </div>`).join('');
  } catch (_) {
    platformGrid.innerHTML = '<p class="empty">Could not load platforms.</p>';
  }
}

async function checkHealth() {
  try {
    await api('/api/health');
    serverStatus.innerHTML = '<span class="dot ok"></span> Online';
  } catch (_) {
    serverStatus.innerHTML = '<span class="dot bad"></span> Offline';
  }
}

async function refreshJobs() {
  try {
    const { jobs: list } = await api('/api/jobs');
    jobs = list;
    renderJobs();
  } catch (_) { /* ignore transient errors */ }
}

async function loadHistory() {
  try {
    const { history } = await api('/api/history');
    renderHistory(history || []);
  } catch (_) { /* ignore */ }
}

/* ------------------------------ detection --------------------------- */
async function detect(url) {
  if (!url) { detected.innerHTML = ''; return; }
  try {
    const r = await api('/api/resolve', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    detected.innerHTML = `
      <span class="chip" style="--c:${esc(r.platform.color)}">
        <span class="chip-icon">${esc(r.platform.icon)}</span>
        ${esc(r.platform.name)} · ${esc(r.method)}
      </span>`;
  } catch (_) {
    detected.innerHTML = '';
  }
}

urlInput.addEventListener('input', () => {
  clearTimeout(detectTimer);
  detectTimer = setTimeout(() => detect(urlInput.value.trim()), 250);
});

/* ------------------------------- submit ----------------------------- */
form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const url = urlInput.value.trim();
  if (!url) return;

  downloadBtn.disabled = true;
  try {
    const r = await api('/api/download', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url })
    });
    jobs.unshift(r.job);
    renderJobs();
    startPolling();
  } catch (err) {
    alert(err.message);
  } finally {
    downloadBtn.disabled = false;
  }
});

document.querySelectorAll('.quick-link').forEach((btn) => {
  btn.addEventListener('click', () => {
    urlInput.value = btn.dataset.url;
    detect(btn.dataset.url);
    urlInput.focus();
  });
});

/* ------------------------------- polling ---------------------------- */
function startPolling() {
  if (pollTimer) return;
  pollTimer = setInterval(async () => {
    await refreshJobs();
    await loadHistory();
  }, 700);
}

/* ------------------------------- render ----------------------------- */
function renderJobs() {
  if (!jobs.length) {
    jobList.innerHTML = '<p class="empty">No downloads yet. Paste a link above to start.</p>';
    return;
  }

  jobList.innerHTML = jobs.map((j) => {
    const p = j.platform || {};
    const pct = Math.max(0, Math.min(100, Number(j.progress) || 0));

    const labels = { queued: 'Queued', downloading: 'Downloading', done: 'Completed', error: 'Failed' };
    const label = labels[j.status] || j.status;

    let body = '';
    if (j.status === 'downloading') {
      body = `
        <div class="progress"><div class="bar" style="width:${pct}%"></div></div>
        <div class="job-meta">
          <span>${pct.toFixed(1)}%</span>
          <span>${fmtBytes(j.downloaded)} / ${fmtBytes(j.size)}</span>
          <span>${fmtSpeed(j.speed)}</span>
          <span>ETA ${fmtEta(j.eta)}</span>
        </div>`;
    } else if (j.status === 'done') {
      body = `
        <div class="job-done">
          <span class="file">${esc(j.filename || '')}</span>
          <span class="size">${fmtBytes(j.size)}</span>
          <a class="btn-small" href="/api/files/${encodeURIComponent(j.id)}">Download file</a>
        </div>`;
    } else if (j.status === 'error') {
      body = `<div class="job-error">${esc(j.error || 'Unknown error')}</div>`;
    }

    return `
      <div class="job ${esc(j.status)}">
        <div class="job-head">
          <span class="chip" style="--c:${esc(p.color || '#6366F1')}">
            <span class="chip-icon">${esc(p.icon || '⬇')}</span> ${esc(p.name || 'Direct')}
          </span>
          <span class="job-status ${esc(j.status)}">${esc(label)}</span>
        </div>
        <div class="job-url" title="${esc(j.url)}">${esc(j.url)}</div>
        ${body}
      </div>`;
  }).join('');
}

function renderHistory(list) {
  if (!list.length) {
    historyList.innerHTML = '<p class="empty">No history yet.</p>';
    return;
  }
  historyList.innerHTML = list.map((x) => `
    <div class="history-item">
      <span class="h-name" title="${esc(x.filename || '')}">${esc(x.filename || '')}</span>
      <span class="h-platform">${esc(x.platform || '')}</span>
      <span class="h-size">${fmtBytes(x.size)}</span>
    </div>`).join('');
}

/* ------------------------------- init ------------------------------- */
loadPlatforms();
checkHealth();
refreshJobs();
loadHistory();
startPolling();
setInterval(checkHealth, 15000);
