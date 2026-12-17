const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const json = (file) => JSON.parse(fs.readFileSync(path.join(root, file), 'utf8'));
const source = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const noop = () => {};

test('project routes to the game and WXML handlers are registered', () => {
  assert.equal(json('project.config.json').compileType, 'miniprogram');
  const appRoot = json('project.config.json').miniprogramRoot;
  const [pageRoute] = json(appRoot + 'app.json').pages;
  assert.equal(pageRoute, 'pages/index/index');
  let app;
  let page;
  global.App = (options) => { app = options; };
  global.Page = (options) => { page = options; };
  require(path.join(root, appRoot, 'app.js'));
  require(path.join(root, appRoot, pageRoute + '.js'));
  assert.ok(app && page);
  json(appRoot + pageRoute + '.json');
  const markup = source(appRoot + pageRoute + '.wxml');
  assert.match(markup, /<canvas[^>]+type="2d"/s);
  for (const [, method] of markup.matchAll(/\b(?:bind|catch):?\w+="([A-Za-z_]\w*)"/g)) {
    assert.equal(typeof page[method], 'function', method);
  }
});

test('page can enter a round, score a tap, pause, resume and unload', () => {
  let definition;
  global.Page = (value) => { definition = value; };
  const entry = require.resolve('../miniprogram/pages/index/index');
  delete require.cache[entry];
  require(entry);

  const gradient = { addColorStop: noop };
  const ctx = new Proxy({}, {
    get(target, key) {
      return target[key] ?? (key === 'measureText' ? () => ({ width: 20 }) : () => gradient);
    }
  });
  const queued = new Map();
  let sequence = 0;
  const canvas = {
    getContext: () => ctx,
    requestAnimationFrame(cb) { queued.set(++sequence, cb); return sequence; },
    cancelAnimationFrame(key) { queued.delete(key); }
  };
  const area = { node: canvas, width: 350, height: 450, left: 15, top: 100 };
  const query = () => ({
    in() { return this; },
    select() { return this; },
    fields(options, callback) { this.fieldsCallback = callback; return this; },
    boundingClientRect(callback) { this.boundsCallback = callback; return this; },
    exec(callback) {
      this.fieldsCallback?.(area);
      this.boundsCallback?.(area);
      callback?.([area, area]);
    }
  });
  const metrics = { pixelRatio: 2, windowWidth: 380, windowHeight: 720, statusBarHeight: 25 };
  const writes = [];
  global.wx = {
    createSelectorQuery: query, getWindowInfo: () => metrics, getSystemInfoSync: () => metrics,
    getStorageSync: () => 0, setStorageSync: (...args) => writes.push(args), vibrateShort: noop,
    getMenuButtonBoundingClientRect: () => ({ top: 30, bottom: 60, height: 30 }),
    nextTick: (cb) => cb(), onWindowResize: noop, offWindowResize: noop
  };
  const page = { ...definition, data: { ...definition.data }, createSelectorQuery: query,
    setData(next, callback) { Object.assign(this.data, next); callback?.(); } };
  page.onLoad();
  page.onShow();
  page.onReady();
  assert.equal(page.data.ready, true);
  page.startRound();
  assert.equal(page.game.phase, 'playing');
  const { x, y } = page.game.targets[0];
  page.onTouchStart({ changedTouches: [{ x, y }], touches: [{ x, y }] });
  assert.ok(page.game.score > 0);
  page.pause();
  assert.equal(page.data.paused, true);
  page.resume();
  assert.equal(page.data.paused, false);
  const score = page.game.score;
  page.advance(page.last + 31000);
  assert.equal(page.data.phase, 'over');
  assert.equal(page.data.record, true);
  assert.deepEqual(writes, [['starcore.best', score]]);
  page.startRound();
  assert.equal(page.game.score, 0);
  assert.equal(page.data.best, score);
  page.onUnload();
  assert.equal(queued.size, 0);
});
