'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, start, advance, hit, resize } = require('../miniprogram/utils/game');

function playing() {
  const game = createGame({ random: () => 0 });
  start(game);
  return game;
}

function tap(s, t = s.targets[0]) {
  return hit(s, t.x, t.y);
}

test('ready → playing → over → restart', () => {
  const s = createGame();
  assert.equal(s.phase, 'ready');
  assert.equal(hit(s, 0, 0), null);
  start(s);
  assert.equal(s.phase, 'playing');
  assert.equal(s.targets.length, 4);
  const t = s.targets[0];
  assert.deepEqual(tap(s), { x: t.x, y: t.y, color: t.color, gold: false, points: 10 });
  assert.equal(tap(s, t), null);
  for (let i = 0; i < 1800; i++) advance(s, 1 / 60);
  assert.equal(s.phase, 'over');
  assert.equal(s.timeLeft, 0);
  assert.equal(s.targets.length, 0);
  assert.equal(tap(s, t), null);
  assert.equal(s.score, 10);
  start(s);
  assert.deepEqual([s.timeLeft, s.score, s.bestCombo, s.hits], [30, 0, 0, 0]);
});

test('combo scales to ×5; misses and gaps break it without losing the record', () => {
  const s = playing();
  for (let n = 1; n <= 25; n++) {
    assert.equal(tap(s).points, 10 * Math.min(5, 1 + Math.floor(n / 5)));
  }
  assert.equal(hit(s, 0, 0), null);
  assert.equal(s.combo, 0);
  assert.equal(tap(s).points, 10);
  advance(s, 1.2);
  tap(s);
  assert.equal(s.combo, 2);
  advance(s, 1.21);
  assert.deepEqual([s.combo, s.multiplier, s.bestCombo], [0, 1, 25]);
});

test('each gold gives 30 points and 3 seconds; at most 5 per round', () => {
  const s = playing();
  for (let i = 0; i < 450; i++) {
    const gold = s.targets.find(t => t.gold);
    if (gold) {
      const before = s.timeLeft;
      assert.equal(tap(s, gold).points, 30);
      assert.ok(Math.abs(s.timeLeft - before - 3) < 1e-9);
    }
    advance(s, 0.1);
  }
  assert.deepEqual([s.phase, s.goldHits, s.score, s.elapsed], ['over', 5, 150, 45]);
});

test('large time steps match short steps, including expirations and extra targets', () => {
  const a = playing();
  const b = playing();
  advance(a, 21);
  for (let i = 0; i < 84; i++) advance(b, 0.25);
  assert.equal(a.targets.length, 6);
  assert.deepEqual(a.targets, b.targets);
  for (const dt of [-1, NaN, Infinity]) advance(a, dt);
  assert.equal(a.timeLeft, 9);
  advance(a, 999);
  assert.equal(a.phase, 'over');
});

test('resize keeps gold, score and time; targets fit even on a tiny field', () => {
  const s = playing();
  advance(s, 4.7);
  tap(s);
  const gold = s.targets.find(t => t.gold);
  resize(s, 1, 1);
  assert.equal(s.targets.length, 1);
  assert.equal(s.targets[0].id, gold.id);
  assert.deepEqual([s.score, s.timeLeft], [10, 25.3]);
  for (const [w, h] of [[1, 1], [8, 1000], [320, 460], [800, 330]]) {
    resize(s, w, h);
    for (const t of s.targets) {
      assert.ok(t.r > 0 && t.x >= t.r && t.x + t.r <= w && t.y >= t.r && t.y + t.r <= h);
      for (const u of s.targets) {
        if (t !== u) assert.ok(Math.hypot(t.x - u.x, t.y - u.y) >= t.r + u.r);
      }
    }
  }
});
