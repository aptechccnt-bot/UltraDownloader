'use strict';

const assert = require('assert');
const { PLATFORMS, detectPlatform, isSupported, isKnownPlatform } = require('../lib/platforms');
const store = require('../lib/store');

let passed = 0;
let failed = 0;

function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log('  ✓ ' + name);
  } catch (err) {
    failed += 1;
    console.error('  ✗ ' + name + ' — ' + err.message);
  }
}

console.log('Platform detection');

test('detects youtube.com', () => {
  assert.strictEqual(detectPlatform('https://www.youtube.com/watch?v=dQw4w9WgXcQ').id, 'youtube');
});

test('detects youtu.be short link', () => {
  assert.strictEqual(detectPlatform('https://youtu.be/dQw4w9WgXcQ').id, 'youtube');
});

test('detects m.youtube.com', () => {
  assert.strictEqual(detectPlatform('https://m.youtube.com/watch?v=abc').id, 'youtube');
});

test('detects vimeo', () => {
  assert.strictEqual(detectPlatform('https://vimeo.com/123456').id, 'vimeo');
});

test('detects dailymotion', () => {
  assert.strictEqual(detectPlatform('https://www.dailymotion.com/video/x8abcd').id, 'dailymotion');
});

test('detects twitch', () => {
  assert.strictEqual(detectPlatform('https://www.twitch.tv/videos/123456').id, 'twitch');
});

test('detects rumble', () => {
  assert.strictEqual(detectPlatform('https://rumble.com/v1abc.html').id, 'rumble');
});

test('detects odysee', () => {
  assert.strictEqual(detectPlatform('https://odysee.com/@user:1/video:1').id, 'odysee');
});

test('detects facebook', () => {
  assert.strictEqual(detectPlatform('https://www.facebook.com/user/videos/123').id, 'facebook');
});

test('detects fb.watch', () => {
  assert.strictEqual(detectPlatform('https://fb.watch/abc123/').id, 'facebook');
});

test('detects instagram', () => {
  assert.strictEqual(detectPlatform('https://www.instagram.com/reel/C8xQ0Z0u1bA/').id, 'instagram');
});

test('detects tiktok', () => {
  assert.strictEqual(detectPlatform('https://www.tiktok.com/@user/video/7123456789').id, 'tiktok');
});

test('detects twitter/x', () => {
  assert.strictEqual(detectPlatform('https://twitter.com/user/status/123').id, 'twitter');
  assert.strictEqual(detectPlatform('https://x.com/user/status/123').id, 'twitter');
});

test('detects pinterest', () => {
  assert.strictEqual(detectPlatform('https://www.pinterest.com/pin/123/').id, 'pinterest');
});

test('detects snapchat', () => {
  assert.strictEqual(detectPlatform('https://www.snapchat.com/t/abc').id, 'snapchat');
});

test('detects linkedin', () => {
  assert.strictEqual(detectPlatform('https://www.linkedin.com/posts/user-abc').id, 'linkedin');
});

test('detects reddit', () => {
  assert.strictEqual(detectPlatform('https://www.reddit.com/r/test/comments/abc/').id, 'reddit');
});

test('detects telegram', () => {
  assert.strictEqual(detectPlatform('https://t.me/channel/123').id, 'telegram');
});

test('detects whatsapp', () => {
  assert.strictEqual(detectPlatform('https://wa.me/1234567890').id, 'whatsapp');
});

test('detects soundcloud', () => {
  assert.strictEqual(detectPlatform('https://soundcloud.com/artist/song').id, 'soundcloud');
});

test('detects bandcamp', () => {
  assert.strictEqual(detectPlatform('https://artist.bandcamp.com/track/song').id, 'bandcamp');
});

test('detects audiomack', () => {
  assert.strictEqual(detectPlatform('https://audiomack.com/artist/song/title').id, 'audiomack');
});

test('unknown host falls back to direct', () => {
  assert.strictEqual(detectPlatform('https://example.com/file.mp4').id, 'direct');
});

test('rejects non-url strings', () => {
  assert.strictEqual(detectPlatform('not a url'), null);
  assert.strictEqual(detectPlatform(''), null);
  assert.strictEqual(detectPlatform(null), null);
  assert.strictEqual(detectPlatform(undefined), null);
});

test('rejects non-http protocols', () => {
  assert.strictEqual(detectPlatform('ftp://example.com/file.mp4'), null);
});

test('isSupported works', () => {
  assert.strictEqual(isSupported('https://example.com/a.mp4'), true);
  assert.strictEqual(isSupported('hello'), false);
});

test('isKnownPlatform works', () => {
  assert.strictEqual(isKnownPlatform('https://youtube.com/watch?v=x'), true);
  assert.strictEqual(isKnownPlatform('https://example.com/a.mp4'), false);
});

test('every platform has required fields', () => {
  PLATFORMS.forEach((p) => {
    assert.ok(p.id, 'missing id');
    assert.ok(p.name, 'missing name');
    assert.ok(p.type, 'missing type');
    assert.ok(p.color, 'missing color');
  });
});

console.log('\nJob store');

test('create + update job', () => {
  const job = store.createJob({ url: 'https://example.com/a.mp4' });
  assert.ok(job.id);
  assert.strictEqual(job.status, 'queued');
  store.updateJob(job.id, { progress: 50 });
  assert.strictEqual(store.getJob(job.id).progress, 50);
});

test('completeJob sets status and filename', () => {
  const job = store.createJob({ url: 'u' });
  store.completeJob(job.id, { filename: 'a.mp4', size: 10 });
  const saved = store.getJob(job.id);
  assert.strictEqual(saved.status, 'done');
  assert.strictEqual(saved.filename, 'a.mp4');
  assert.strictEqual(saved.progress, 100);
});

test('failJob records the error', () => {
  const job = store.createJob({ url: 'u' });
  store.failJob(job.id, 'boom');
  const saved = store.getJob(job.id);
  assert.strictEqual(saved.status, 'error');
  assert.strictEqual(saved.error, 'boom');
});

test('unknown job returns null', () => {
  assert.strictEqual(store.getJob('nope'), null);
});

test('listJobs returns jobs', () => {
  assert.ok(Array.isArray(store.listJobs()));
});

console.log('\n' + passed + ' passed, ' + failed + ' failed');
process.exitCode = failed > 0 ? 1 : 0;
