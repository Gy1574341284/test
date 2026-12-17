'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { createGame, start, advance, hit, resize, revive } = require('../wechat-game/core');

function tap(s) {
  const { x, y } = s.targets[0];
  return hit(s, x, y);
}

test('large centered first star turns into a full playfield and three hits chain', () => {
  const s = createGame({ width: 360, height: 480, random: () => 0.5 });
  start(s);
  assert.equal(s.targets.length, 1);
  assert.deepEqual([s.targets[0].x, s.targets[0].y, s.targets[0].r], [180, 240, 57]);
  resize(s, 320, 460);
  assert.equal(s.targets[0].x, 160);
  assert.equal(tap(s).chain, false);
  assert.equal(s.targets.length, 4);
  assert.equal(tap(s).chain, false);
  const third = tap(s);
  assert.equal(third.chain, true);
  assert.equal(third.points, 25);
  assert.equal(s.score, 45);
});

test('first target may be missed by waiting, with no stalled respawn', () => {
  const s = createGame();
  start(s);
  advance(s, 3);
  assert.equal(s.targets.length, 4);
  assert.ok(s.targets.every(t => !t.hero && t.ttl > 0));
});

test('rewarded continuation preserves score, adds 10 seconds once, and disables time bonuses', () => {
  const s = createGame({ random: () => 0.5 });
  start(s);
  assert.equal(revive(s), false);
  tap(s);
  advance(s, 30);
  assert.equal(s.phase, 'over');
  assert.equal(revive(s, 20), true);
  assert.equal(s.timeLeft, 10);
  assert.equal(s.score, 10);
  assert.equal(s.combo, 0);
  for (let i = 0; i < 9; i++) {
    assert.ok(s.targets.every(t => !t.gold));
    advance(s, 1);
  }
  assert.equal(s.timeLeft, 1);
  advance(s, 1);
  assert.equal(s.phase, 'over');
  assert.equal(revive(s), false);
  start(s);
  assert.equal(s.revived, false);
  assert.equal(s.timeLeft, 30);
});

test('one equipped shield protects a streak once without adding points', () => {
  const s = createGame();
  start(s);
  s.shield = true;
  tap(s);
  const score = s.score;
  const protection = hit(s, 0, 0);
  assert.equal(protection.shield, true);
  assert.equal(protection.points, 0);
  assert.equal(s.combo, 1);
  assert.equal(s.score, score);
  assert.equal(s.shield, false);
  assert.equal(hit(s, 0, 0), null);
  assert.equal(s.combo, 0);
  start(s);
  assert.equal(s.shield, false);
});
