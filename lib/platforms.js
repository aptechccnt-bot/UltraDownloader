'use strict';

/**
 * Supported platforms for UltraDownloader.
 * Each platform has a set of hostnames that identify it.
 */

const PLATFORMS = [
  // ---- Video platforms ----
  { id: 'youtube',     name: 'YouTube',     type: 'video',  color: '#FF0000', icon: '▶', hosts: ['youtube.com', 'youtu.be', 'youtube-nocookie.com'] },
  { id: 'vimeo',       name: 'Vimeo',       type: 'video',  color: '#1AB7EA', icon: '▶', hosts: ['vimeo.com', 'player.vimeo.com'] },
  { id: 'dailymotion', name: 'Dailymotion', type: 'video',  color: '#0066DC', icon: '▶', hosts: ['dailymotion.com', 'dai.ly'] },
  { id: 'twitch',      name: 'Twitch',      type: 'video',  color: '#9146FF', icon: '▶', hosts: ['twitch.tv', 'clips.twitch.tv'] },
  { id: 'rumble',      name: 'Rumble',      type: 'video',  color: '#4F8C7C', icon: '▶', hosts: ['rumble.com'] },
  { id: 'odysee',      name: 'Odysee',      type: 'video',  color: '#EF4E22', icon: '▶', hosts: ['odysee.com'] },

  // ---- Social platforms ----
  { id: 'facebook',    name: 'Facebook',    type: 'social', color: '#1877F2', icon: 'f', hosts: ['facebook.com', 'fb.watch', 'fb.com'] },
  { id: 'instagram',   name: 'Instagram',   type: 'social', color: '#E1306C', icon: '◉', hosts: ['instagram.com'] },
  { id: 'tiktok',      name: 'TikTok',      type: 'social', color: '#000000', icon: '♪', hosts: ['tiktok.com', 'vm.tiktok.com'] },
  { id: 'twitter',     name: 'X / Twitter', type: 'social', color: '#1DA1F2', icon: '✕', hosts: ['twitter.com', 'x.com', 't.co'] },
  { id: 'pinterest',   name: 'Pinterest',   type: 'social', color: '#E60023', icon: 'P', hosts: ['pinterest.com', 'pin.it'] },
  { id: 'snapchat',    name: 'Snapchat',    type: 'social', color: '#FFFC00', icon: '◑', hosts: ['snapchat.com'] },
  { id: 'linkedin',    name: 'LinkedIn',    type: 'social', color: '#0A66C2', icon: 'in', hosts: ['linkedin.com', 'lnkd.in'] },
  { id: 'reddit',      name: 'Reddit',      type: 'social', color: '#FF4500', icon: '●', hosts: ['reddit.com', 'red.it'] },
  { id: 'telegram',    name: 'Telegram',    type: 'social', color: '#26A5E4', icon: '✈', hosts: ['t.me', 'telegram.me'] },
  { id: 'whatsapp',    name: 'WhatsApp',    type: 'social', color: '#25D366', icon: '✆', hosts: ['whatsapp.com', 'wa.me'] },

  // ---- Audio platforms ----
  { id: 'soundcloud',  name: 'SoundCloud',  type: 'audio',  color: '#FF5500', icon: '♫', hosts: ['soundcloud.com'] },
  { id: 'bandcamp',    name: 'Bandcamp',    type: 'audio',  color: '#1DA0C3', icon: '♫', hosts: ['bandcamp.com'] },
  { id: 'audiomack',   name: 'Audiomack',   type: 'audio',  color: '#FFA500', icon: '♫', hosts: ['audiomack.com'] },

  // ---- Fallback ----
  { id: 'direct',      name: 'Direct Link', type: 'direct', color: '#6366F1', icon: '⬇', hosts: [] }
];

/**
 * Detect which platform a URL belongs to.
 * Returns a platform object, or null when the URL is not a valid http(s) URL.
 */
function detectPlatform(url) {
  if (!url || typeof url !== 'string') return null;

  let parsed;
  try {
    parsed = new URL(url.trim());
  } catch (_) {
    return null;
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.toLowerCase();
  for (const p of PLATFORMS) {
    if (!p.hosts || p.hosts.length === 0) continue;
    const hit = p.hosts.some((h) => host === h || host.endsWith('.' + h));
    if (hit) return Object.assign({}, p);
  }

  // Unknown host -> treat as a direct file link
  return Object.assign({}, PLATFORMS.find((p) => p.id === 'direct'));
}

/** True when the URL is a valid http(s) URL (any host). */
function isSupported(url) {
  return detectPlatform(url) !== null;
}

/** True when the URL belongs to a known platform (not the generic direct fallback). */
function isKnownPlatform(url) {
  const p = detectPlatform(url);
  return !!p && p.id !== 'direct';
}

module.exports = { PLATFORMS, detectPlatform, isSupported, isKnownPlatform };
