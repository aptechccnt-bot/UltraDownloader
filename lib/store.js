'use strict';

/**
 * In-memory job store + persistent download history.
 */

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');
const MAX_HISTORY = 200;

const jobs = new Map();
let history = [];
let counter = 0;

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadHistory() {
  try {
    ensureDataDir();
    if (fs.existsSync(HISTORY_FILE)) {
      const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      history = Array.isArray(parsed) ? parsed : [];
    }
  } catch (_) {
    history = [];
  }
  return history;
}

function saveHistory() {
  try {
    ensureDataDir();
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2));
  } catch (_) {
    /* history persistence is best-effort */
  }
}

function addToHistory(entry) {
  history.unshift(Object.assign({}, entry, { savedAt: new Date().toISOString() }));
  if (history.length > MAX_HISTORY) history = history.slice(0, MAX_HISTORY);
  saveHistory();
}

function getHistory() {
  return history;
}

function createJob(data) {
  counter += 1;
  const id = 'job_' + Date.now().toString(36) + '_' + counter.toString(36);
  const job = {
    id,
    url: data.url,
    platform: data.platform || null,
    status: 'queued',
    progress: 0,
    size: 0,
    downloaded: 0,
    speed: 0,
    eta: null,
    filename: null,
    error: null,
    createdAt: new Date().toISOString(),
    finishedAt: null
  };
  jobs.set(id, job);
  return job;
}

function getJob(id) {
  return jobs.get(id) || null;
}

function listJobs() {
  return Array.from(jobs.values()).sort((a, b) =>
    String(b.createdAt).localeCompare(String(a.createdAt))
  );
}

function updateJob(id, patch) {
  const job = jobs.get(id);
  if (!job) return null;
  Object.assign(job, patch);
  return job;
}

function completeJob(id, patch) {
  const job = jobs.get(id);
  if (!job) return null;
  Object.assign(job, {
    status: 'done',
    progress: 100,
    finishedAt: new Date().toISOString()
  }, patch || {});
  return job;
}

function failJob(id, error) {
  const job = jobs.get(id);
  if (!job) return null;
  Object.assign(job, {
    status: 'error',
    error: String(error),
    finishedAt: new Date().toISOString()
  });
  return job;
}

module.exports = {
  createJob,
  getJob,
  listJobs,
  updateJob,
  completeJob,
  failJob,
  loadHistory,
  getHistory,
  addToHistory,
  saveHistory
};
