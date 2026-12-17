'use strict';

const COLORS = ['#40E9FF', '#FF648F', '#A890FF', '#59F5AB'];
const ROUND = 30;
const STREAK = 1.2;

function roundState() {
  return {
    phase: 'ready', score: 0, hits: 0, goldHits: 0,
    combo: 0, bestCombo: 0, multiplier: 1, comboLeft: 0,
    timeLeft: ROUND, elapsed: 0, deadline: ROUND, comboUntil: 0,
    nextGold: 4, goldSpawned: 0, nextId: 0, targets: [], revived: false, shield: false
  };
}

function createGame({ width = 360, height = 480, random = Math.random } = {}) {
  const state = roundState();
  state.random = typeof random === 'function' ? random : Math.random;
  resize(state, width, height);
  return state;
}

function start(s) {
  Object.assign(s, roundState());
  s.phase = 'playing';
  const ttl = 2.8;
  s.targets.push({ id: ++s.nextId, slot: 0, hero: true, gold: false, color: '#66FFE0',
    ttl, maxTtl: ttl, expiresAt: ttl });
  centerHero(s, s.targets[0]);
}

// 首枚星核更大，且位于场地正中。命中后立刻转入正常节奏。
function centerHero(s, target) {
  target.x = s.width / 2;
  target.y = s.height / 2;
  target.r = Math.min(57, s.width * 0.19, s.height * 0.20);
}

function revive(s, seconds = 10) {
  if (s.phase !== 'over' || s.revived || !Number.isFinite(seconds) || seconds <= 0) return false;
  s.revived = true;
  s.phase = 'playing';
  s.deadline = s.elapsed + Math.min(seconds, 10);
  s.timeLeft = s.deadline - s.elapsed;
  s.goldSpawned = 5;
  breakCombo(s);
  fill(s);
  return true;
}

function random01(s) {
  const n = s.random();
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : 0;
}

// 每个格子最多一颗星核，避免遮挡；有空位时不在刚点过的位置重生。
function place(s, t, avoid) {
  const free = [];
  for (let i = 0; i < s.cols * s.rows; i++) {
    if (!s.targets.some(other => other.slot === i)) free.push(i);
  }
  const old = free.indexOf(avoid);
  if (old !== -1 && free.length > 1) free.splice(old, 1);
  t.slot = free[Math.floor(random01(s) * free.length)];
  const w = s.width / s.cols;
  const h = s.height / s.rows;
  t.r = Math.min(w, h, 104) * (t.gold ? 0.4 : 0.32 + random01(s) * 0.06);
  t.x = (t.slot % s.cols + 0.5) * w + (random01(s) - 0.5) * (w - 2 * t.r) * 0.8;
  t.y = (Math.floor(t.slot / s.cols) + 0.5) * h + (random01(s) - 0.5) * (h - 2 * t.r) * 0.8;
  s.targets.push(t);
}

function fill(s, avoid) {
  if (s.targets.some(t => t.hero)) return;
  const count = Math.min(s.cols * s.rows, 4 + Math.min(2, Math.floor(s.elapsed / 10)));
  while (s.targets.length < count) {
    const gold = s.goldSpawned < 5 && s.elapsed >= s.nextGold;
    if (gold) {
      s.goldSpawned++;
      s.nextGold = s.elapsed + 5 + random01(s);
    }
    const stagger = s.elapsed === 0 ? s.targets.length * 0.22 : 0;
    const life = 2.25 - Math.min(25, s.elapsed) * 0.044;
    const ttl = gold ? 2.35 : life + random01(s) * 0.65 + stagger;
    const color = gold ? '#FFCE4D' : COLORS[Math.floor(random01(s) * COLORS.length)];
    place(s, { id: ++s.nextId, gold, color, ttl, maxTtl: ttl, expiresAt: s.elapsed + ttl }, avoid);
  }
}

// 旋转或缩放时保留分数、计时、存活星核和金色奖励，不重置本局。
function resize(s, width, height) {
  const w = Number.isFinite(width) && width > 0 ? width : s.width || 360;
  const h = Number.isFinite(height) && height > 0 ? height : s.height || 480;
  if (w === s.width && h === s.height) return;
  s.width = w;
  s.height = h;
  s.cols = Math.max(1, Math.min(6, Math.floor(w / 86)));
  s.rows = Math.max(1, Math.min(8, Math.floor(h / 86)));
  if (s.phase !== 'playing') return;
  const hero = s.targets.find(t => t.hero);
  if (hero) { centerHero(s, hero); return; }
  const live = s.targets.slice().sort((a, b) => Number(b.gold) - Number(a.gold));
  s.targets = [];
  for (const t of live.slice(0, s.cols * s.rows)) place(s, t);
  fill(s);
}

function breakCombo(s) {
  s.combo = 0;
  s.multiplier = 1;
  s.comboLeft = 0;
  s.comboUntil = 0;
}

// 按到期事件而非帧数推进，掉帧不延长倒计时，也不会留下过期目标。
function advance(s, dtSeconds) {
  if (s.phase !== 'playing' || !Number.isFinite(dtSeconds) || dtSeconds <= 0) return;
  const requested = s.elapsed + dtSeconds;
  const end = requested >= s.deadline - 1e-9 ? s.deadline : requested;
  while (s.elapsed < end) {
    let next = end;
    if (s.elapsed < 10) next = Math.min(next, 10);
    else if (s.elapsed < 20) next = Math.min(next, 20);
    for (const t of s.targets) next = Math.min(next, t.expiresAt);
    s.elapsed = next;
    s.timeLeft = s.deadline - next;
    s.comboLeft = Math.max(0, s.comboUntil - next);
    if (next > s.comboUntil + 1e-9 && s.combo) breakCombo(s);
    if (next >= s.deadline) {
      s.phase = 'over';
      s.targets = [];
      return;
    }
    for (let i = s.targets.length - 1; i >= 0; i--) {
      const t = s.targets[i];
      t.ttl = t.expiresAt - next;
      if (t.ttl <= 0) s.targets.splice(i, 1);
    }
    fill(s);
  }
}

function hit(s, x, y) {
  if (s.phase !== 'playing' || !Number.isFinite(x) || !Number.isFinite(y)) return null;
  const index = s.targets.findIndex(t =>
    (x - t.x) * (x - t.x) + (y - t.y) * (y - t.y) <= t.r * t.r
  );
  if (index < 0) {
    if (s.shield) {
      s.shield = false;
      return { x, y, color: '#69FFE0', gold: false, points: 0, chain: false, shield: true };
    }
    breakCombo(s);
    return null;
  }
  const t = s.targets.splice(index, 1)[0];
  s.hits++;
  s.combo++;
  s.bestCombo = Math.max(s.bestCombo, s.combo);
  s.multiplier = Math.min(5, 1 + Math.floor(s.combo / 5));
  s.comboUntil = s.elapsed + STREAK;
  s.comboLeft = STREAK;
  const chain = s.combo >= 3 && (s.combo - 3) % 5 === 0;
  const points = ((t.gold ? 30 : 10) + (chain ? 15 : 0)) * s.multiplier;
  s.score += points;
  if (t.gold) {
    s.goldHits++;
    s.deadline += 3;
    s.timeLeft = s.deadline - s.elapsed;
  }
  fill(s, t.slot);
  return { x: t.x, y: t.y, color: t.color, gold: t.gold, points, chain };
}

module.exports = { createGame, start, advance, hit, resize, revive };
