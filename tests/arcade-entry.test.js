'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const core = require('../wechat-game/core');

function launch({ available = true } = {}) {
  const code = fs.readFileSync(path.join(__dirname, '../wechat-game/game.js'), 'utf8');
  let now = 10000;
  let next = 0;
  let pending;
  let state;
  let opts;
  let ads = 0;
  let text = [];
  const jobs = new Map();
  const handlers = {};
  const storage = new Map();
  const gradient = { addColorStop() {} };
  const ctx = new Proxy({}, { get(target, key) {
    if (key in target) return target[key];
    if (key === 'fillText' || key === 'strokeText') return (t) => text.push(String(t));
    if (key === 'measureText') return (t) => ({ width: String(t).length * 12 });
    if (key === 'createRadialGradient' || key === 'createLinearGradient') return () => gradient;
    return () => {};
  } });
  function raf(fn) { jobs.set(++next, fn); return next; }
  const cancel = (id) => jobs.delete(id);
  const canvas = { getContext: () => ctx, requestAnimationFrame: raf, cancelAnimationFrame: cancel };
  const info = { windowWidth: 360, windowHeight: 640, screenWidth: 360, screenHeight: 640,
    pixelRatio: 2, statusBarHeight: 22, safeArea: { top: 24, bottom: 630, left: 0, right: 360 } };
  const wx = {
    createCanvas: () => canvas, getWindowInfo: () => info, getSystemInfoSync: () => info,
    getMenuButtonBoundingClientRect: () => ({ bottom: 55 }),
    getStorageSync: (key) => storage.get(key), setStorageSync: (key, value) => storage.set(key, value),
    onShow: (f) => { handlers.show = f; }, onHide: (f) => { handlers.hide = f; },
    onTouchStart: (f) => { handlers.tap = f; }, onWindowResize: (f) => { handlers.resize = f; },
    vibrateShort() {}
  };
  const engine = { ...core, createGame(options) { opts = options; state = core.createGame(options); return state; } };
  const reward = { available, play() { ads++; return new Promise((resolve) => { pending = resolve; }); }, dispose() {} };
  vm.runInNewContext(code, { wx, Date: { now: () => now }, setTimeout, clearTimeout, console,
    requestAnimationFrame: raf, cancelAnimationFrame: cancel,
    require(name) {
      switch (name) {
        case './core': return engine;
        case './reward': return { createReward: () => reward };
        case './config': return { rewardedVideoAdUnitId: available ? 'demo' : '' };
        default: throw new Error('Unexpected module ' + name);
      }
    }
  });
  return {
    draw(ms = 16) {
      now += ms;
      text = [];
      const callbacks = [...jobs.values()];
      jobs.clear();
      for (const callback of callbacks) callback(now);
      return text.join(' ');
    },
    tap(x, y) { handlers.tap({ touches: [{ clientX: x, clientY: y }], changedTouches: [{ clientX: x, clientY: y }] }); },
    finish() { this.draw(Math.ceil(state.timeLeft * 1000) + 1); },
    closeAd(result) { pending(result); },
    get ads() { return ads; },
    get state() { return state; },
    get options() { return opts; },
    storage
  };
}

const primaryY = 63 + 0.53 * (630 - 63);
const secondaryY = primaryY + 64;
const shieldY = primaryY + 128;

test('native game keeps the first round ad-free and never blocks free replay', () => {
  const g = launch({ available: false });
  assert.match(g.draw(), /星核/);
  g.tap(180, 330);
  assert.equal(g.state.phase, 'playing');
  assert.ok(g.state.score > 0);
  g.finish();
  assert.doesNotMatch(g.draw(500), /看视频/);
  g.tap(180, primaryY);
  assert.equal(g.state.phase, 'playing');
  g.finish();
  assert.doesNotMatch(g.draw(500), /看视频/);
  g.tap(180, primaryY);
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.ads, 0);
});

test('an opt-in completed video extends the second round once', async () => {
  const g = launch();
  g.draw();
  g.tap(180, 330);
  g.finish();
  assert.doesNotMatch(g.draw(500), /看视频/);
  g.tap(180, primaryY);
  g.finish();
  assert.match(g.draw(500), /看视频/);
  const score = g.state.score;
  g.tap(180, secondaryY);
  assert.equal(g.ads, 1);
  g.closeAd(true);
  await new Promise(setImmediate);
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.state.timeLeft, 10);
  assert.equal(g.state.score, score);
  g.draw(500);
  g.tap(180, primaryY);
  g.finish();
  assert.doesNotMatch(g.draw(500), /看视频/);
});

test('a completed shield video equips one shield on the next run, not a revival', async () => {
  const g = launch();
  g.draw();
  g.tap(180, 330);
  g.finish();
  g.draw(500);
  g.tap(180, primaryY);
  g.finish();
  assert.match(g.draw(500), /护盾/);
  g.tap(180, shieldY);
  assert.equal(g.ads, 1);
  g.closeAd(true);
  await new Promise(setImmediate);
  assert.equal(g.state.phase, 'over');
  assert.equal(g.state.timeLeft, 0);
  assert.doesNotMatch(g.draw(500), /看视频/);
  g.tap(180, primaryY);
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.state.shield, true);
  const combo = g.state.combo;
  g.tap(1, 160);
  assert.equal(g.state.shield, false);
  assert.equal(g.state.combo, combo);
  g.finish();
  assert.ok(g.storage.get('star.extra') > 0, JSON.stringify({phase:g.state.phase,timeLeft:g.state.timeLeft,score:g.state.score,storage:[...g.storage]}));
});

test('skips and rewards arriving after a free restart never change the new round', async () => {
  const g = launch();
  g.draw();
  g.tap(180, 330);
  g.finish();
  g.draw(500);
  g.tap(180, primaryY);
  g.finish();
  g.draw(500);
  g.tap(180, shieldY);
  g.closeAd(false);
  await new Promise(setImmediate);
  assert.equal(g.state.phase, 'over');
  assert.equal(g.storage.get('star.shield'), undefined);
  g.tap(180, primaryY);
  g.finish();
  g.draw(500);
  g.tap(180, secondaryY);
  g.tap(180, primaryY);
  g.closeAd(true);
  await new Promise(setImmediate);
  assert.equal(g.state.phase, 'playing');
  assert.equal(g.state.revived, false);
  assert.equal(g.state.timeLeft, 30);
});
