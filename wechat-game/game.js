'use strict';

const core = require('./core');
const { createReward } = require('./reward');
const { rewardedVideoAdUnitId } = require('./config');
let ad = createReward(wx, rewardedVideoAdUnitId);
const canvas = wx.createCanvas();
const c = canvas.getContext('2d');
const s = core.createGame();
const mint = '#69FFE0', gold = '#FFDB66', dim = '#A9B5DE', ink = '#090D24';
const tau = 2 * Math.PI;
let w, h, cx, top, area, field, buttonY, k, bg;
let round = 0, completed = 0, tried = false, pending = false, note = '';
let last = 0, unlock = 0, paused = false, hidden = false, frameId;
const bursts = [];

function readBest(key) {
  try { return Number(wx.getStorageSync(key)) || 0; } catch (_) { return 0; }
}
const best = [readBest('star.normal'), readBest('star.extra')];

let nextShield = readBest('star.shield') === 1;
let assisted = false;

function saveShield(value) {
  nextShield = value;
  try { wx.setStorageSync('star.shield', Number(value)); } catch (_) { /* 仅本次会话可用 */ }
}

function layout() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
  const cap = wx.getMenuButtonBoundingClientRect && wx.getMenuButtonBoundingClientRect();
  const safe = info.safeArea || {};
  w = info.windowWidth;
  h = info.windowHeight;
  cx = w / 2;
  top = Math.max(safe.top || info.statusBarHeight || 0, cap && cap.bottom || 0) + 8;
  area = (safe.bottom || h) - top;
  k = Math.min(1, w / 320, area / 470);
  field = top + 96 * k;
  buttonY = top + area * 0.53;
  const d = Math.min(2, info.pixelRatio || 1);
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(h * d);
  c.scale(d, d);
  bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#080B23');
  bg.addColorStop(0.52, '#20164A');
  bg.addColorStop(1, '#070D22');
  core.resize(s, w, area - 128 * k);
  bursts.length = 0;
}

function label(str, x, y, size, color = '#FFFFFF') {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = 'bold ' + Math.round(size * k) + 'px sans-serif';
  c.fillStyle = color;
  c.fillText(String(str), x, y);
}

function ring(x, y, r, color, width, fraction = 1) {
  const start = fraction >= 1 ? 0 : -tau / 4;
  c.beginPath();
  c.arc(x, y, r, start, start + tau * fraction);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// 亮芯、切面和剩余寿命环均为矢量图形。
function star(x, y, r, color, life, special) {
  c.globalAlpha = 0.12;
  ring(x, y, r, color, r * 0.48);
  c.globalAlpha = 0.32;
  ring(x, y, r * 0.52, color, r * 0.89);
  c.globalAlpha = 1;
  ring(x, y, r, color, 3, life);
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = i * tau / 8, d = r * (i % 2 ? 0.30 : 0.83);
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (special) { label('+3s', x, y, 15, ink); }
  else { ring(x, y, r * 0.14, '#FFFFFF', r * 0.26); }
}

function button(str, y, primary) {
  const half = 117 * k;
  c.lineCap = 'round';
  c.strokeStyle = primary ? mint : '#34305E';
  c.lineWidth = 50 * k;
  c.beginPath();
  c.moveTo(cx - half + 25 * k, y);
  c.lineTo(cx + half - 25 * k, y);
  c.stroke();
  c.lineCap = 'butt';
  label(str, cx, y, primary ? 19 : 16, primary ? ink : gold);
}

function intro(t) {
  const y = Math.max(h / 2, top + area * 0.43);
  const r = 57 * k;
  label('S T A R C O R E    /    3 0 S', cx, top + area * 0.08, 12, mint);
  label('星核爆破', cx + 2, top + area * 0.17 + 4, 45, '#7948E8');
  label('星核爆破', cx, top + area * 0.17, 45);
  for (let i = 0; i < 3; i++) {
    const a = t * 0.7 + i * tau / 3, d = r * 1.75;
    if (!i) { ring(cx, y, d, '#453871', 1); }
    ring(cx + Math.cos(a) * d, y + Math.sin(a) * d, 3, [gold,mint,'#FF648F'][i], 5);
  }
  star(cx, y, r * (1 + 0.05 * Math.sin(4 * t)), mint, 1);
  label('点爆第一颗，立即开局', cx, y + 134 * k, 19, mint);
  label('连点 3 颗引爆连锁  ·  金色加 3 秒', cx, y + 165 * k, 14, dim);
  label(nextShield ? '护盾就绪 · 可抵消一次点空' : '本机最佳    ' + best[0], cx, top + area * 0.94, 14, gold);
}

function drawBurst(b) {
  const age = (s.elapsed - b.at) / 0.55;
  const x = b.x, y = b.y + field;
  c.globalAlpha = 1 - age;
  if (b.chain) {
    c.beginPath();
    for (const a of s.targets) { c.moveTo(x, y); c.lineTo(a.x, a.y + field); }
    c.strokeStyle = gold;
    c.lineWidth = 3 * (1 - age);
    c.stroke();
  }
  ring(x, y, 20 + age * (b.chain ? 170 : 60), b.color, 5 * (1 - age));
  for (let i = 0; i < 10; i++) {
    const a = i * tau / 10, d = (i % 2 ? 90 : 58) * Math.sqrt(age);
    c.fillStyle = b.color;
    c.fillRect(x + Math.cos(a) * d, y + Math.sin(a) * d, 5, 5);
  }
  const msg = b.shield ? '护盾抵消失误' : (b.chain ? '连锁 ' : '') + '+' + b.points + (b.gold ? '  +3秒' : '');
  label(msg, Math.max(77*k, Math.min(w-77*k, x)), Math.max(field+14*k, y-age*46), 19, b.chain ? gold : '#FFFFFF');
  c.globalAlpha = 1;
}

function arena() {
  label(s.revived ? '续玩得分' : assisted ? '加成得分' : '得分', w * 0.18, top + 13*k, 12, dim);
  label(s.score, w * 0.18, top + 40*k, 28);
  label(Math.ceil(s.timeLeft) + 's', cx, top + 31*k, 32, s.timeLeft <= 5 ? '#FF648F' : mint);
  label('暂停', w - 41*k, top + 31*k, 16, dim);
  c.fillStyle = '#33385B';
  c.fillRect(20*k, top+62*k, w-40*k, 4);
  c.fillStyle = mint;
  c.fillRect(20*k, top+62*k, (w-40*k) * s.comboLeft / 1.2, 4);
  label(s.combo + ' 连击    ×' + s.multiplier, cx, top + 82*k, 15, gold);
  for (const a of s.targets) { star(a.x, a.y + field, a.r, a.color, a.ttl / a.maxTtl, a.gold); }
  while (bursts.length && s.elapsed - bursts[0].at >= 0.55) { bursts.shift(); }
  bursts.forEach(drawBurst);
  label(s.shield ? '护盾中 · 可抵消一次点空' : s.revived ? '续玩挑战 · 加成榜' : assisted ? '护盾已消耗 · 加成榜' : '点亮星核 · 金色 +3 秒', cx, top + area - 15*k, 13, dim);
}

function offer() {
  return completed >= 2 && !s.revived && !tried && ad.available;
}

function menu() {
  label(paused ? (note || '已暂停') : (s.revived ? '续玩结算' : '挑战完成'), cx, top + area * 0.17, 21, mint);
  label(s.score, cx, top + area * 0.30, 62);
  label('击中 ' + s.hits + ' 颗    /    最高 ' + s.bestCombo + ' 连击', cx, top + area * 0.39, 16, dim);
  button(paused ? '继续冲刺' : '免费再来一局', buttonY, true);
  if (!paused) {
    if (offer()) {
      button('看视频，复活 10 秒', buttonY + 64*k, false);
      button('看视频，下一局获护盾', buttonY + 128*k, false);
      label('任选一项 · 护盾抵消一次点空', cx, buttonY + 170*k, 12, dim);
    }
    else { label(note, cx, buttonY + 66*k, 14, dim); }
  }
  label('普通最佳  ' + best[0] + '     ·     加成最佳  ' + best[1], cx, top + area * 0.95, 14, gold);
}

function tick(now) {
  if (!paused && s.phase === 'playing') {
    core.advance(s, (now - last) / 1000);
    if (s.phase === 'over') {
      if (!s.revived) { completed++; }
      const i = Number(assisted || s.revived);
      if (s.score > best[i]) {
        best[i] = s.score;
        try { wx.setStorageSync(i ? 'star.extra' : 'star.normal', s.score); } catch (_) { /* 保留会话纪录 */ }
      }
      unlock = now + 350;
    }
  }
  last = now;
}

function frame() {
  if (hidden) { return; }
  const now = Date.now();
  tick(now);
  c.fillStyle = bg;
  c.fillRect(0, 0, w, h);
  for (let i = 0; i < 86; i++) {
    c.fillStyle = i % 5 ? '#3E406D' : '#8E91CB';
    c.fillRect((i*139.72) % w, (i*71.23) % h, 2, 2);
  }
  if (s.phase === 'ready') { intro(now / 1000); }
  else if (s.phase === 'over' || paused) { menu(); }
  else { arena(); }
  frameId = requestAnimationFrame(frame);
}

// 广告等待期间免费重开仍有效。旧局异步回调不能影响新局。
async function extend(shield) {
  const ticket = round;
  tried = pending = true;
  note = '视频加载中，可直接重开';
  let watched = false;
  try { watched = await ad.play(); } catch (_) { /* 无填充、断网等一律不发奖励 */ }
  if (ticket !== round || s.phase !== 'over') { return; }
  pending = false;
  if (watched === true && shield) {
    saveShield(true);
    note = '护盾已领取 · 下一局抵消一次点空';
  } else if (watched === true && core.revive(s, 10)) {
    paused = true;
    bursts.length = 0;
    note = '已获 10 秒，准备冲刺';
    unlock = Date.now() + 350;
  } else { note = '未完整观看或视频不可用，未发奖励'; }
}

function strike(x, y) {
  const b = core.hit(s, x, y);
  if (!b) { return; }
  b.at = s.elapsed;
  bursts.push(b);
  if ((b.chain || b.gold || s.hits === 1) && wx.vibrateShort) {
    wx.vibrateShort({ type: 'light', fail() {} });
  }
}

function touch(e) {
  const p = (e.changedTouches || e.touches || [])[0];
  if (!p || hidden) { return; }
  const x = p.clientX == null ? p.x : p.clientX;
  const y = p.clientY == null ? p.y : p.clientY;
  const now = Date.now();
  tick(now);
  if (now < unlock) { return; }
  const onButton = Math.abs(x-cx) <= 117*k && Math.abs(y-buttonY) <= 25*k;
  if (paused) {
    if (onButton) { paused = false; note = ''; }
    return;
  }
  if (s.phase === 'playing') {
    if (x >= w - 80*k && y >= top && y < top + 60*k) { paused = true; }
    else if (y >= field && y <= field + s.height) { strike(x, y-field); }
    return;
  }
  if (s.phase === 'ready') {
    const d = y - Math.max(h / 2, top + area * 0.43);
    if ((x-cx)**2 + d**2 > (78*k)**2 && !(Math.abs(d-134*k) <= 24*k && Math.abs(x-cx) <= 110*k)) { return; }
  } else if (!onButton) {
    if (offer() && Math.abs(x-cx) <= 117*k) {
      if (Math.abs(y-buttonY-64*k) <= 25*k) { extend(false); }
      else if (Math.abs(y-buttonY-128*k) <= 25*k) { extend(true); }
    }
    return;
  }
  round++;
  if (pending) {
    ad.dispose();
    ad = createReward(wx, rewardedVideoAdUnitId);
  }
  tried = pending = false;
  note = '';
  bursts.length = 0;
  core.start(s);
  assisted = s.shield = nextShield;
  if (nextShield) { saveShield(false); }
  strike(s.targets[0].x, s.targets[0].y);
}

layout();
wx.onTouchStart(touch);
if (wx.onWindowResize) { wx.onWindowResize(layout); }
wx.onHide(() => {
  if (hidden) { return; }
  tick(Date.now());
  hidden = true;
  if (s.phase === 'playing') { paused = true; }
  cancelAnimationFrame(frameId);
});
wx.onShow(() => {
  if (hidden) { hidden = false; frame(); }
});
frame();
