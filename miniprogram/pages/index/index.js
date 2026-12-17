const game = require('../../utils/game');
const BEST = 'starcore.best';
const TAU = Math.PI * 2;

function ring(c, r, color, width, fraction = 1) {
  c.beginPath();
  const start = fraction >= 1 ? 0 : -Math.PI / 2;
  c.arc(0, 0, r, start, start + TAU * fraction);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

// 外圈倒数，金色五角星与普通四角星不只靠颜色区分。
function core(c, x, y, r, color, gold, life = 1) {
  c.save();
  c.translate(x, y);
  const glow = c.createRadialGradient(0, 0, 0, 0, 0, r * 1.6);
  glow.addColorStop(0, '#ffffff');
  glow.addColorStop(0.4, color);
  glow.addColorStop(0.64, '#142452');
  glow.addColorStop(1, 'rgba(11,20,58,0)');
  c.fillStyle = glow;
  c.fillRect(-1.6 * r, -1.6 * r, 3.2 * r, 3.2 * r);
  ring(c, r, 'rgba(210,224,255,.24)', 2);
  ring(c, r, color, Math.max(2, r * 0.07), life);
  ring(c, r * 0.73, '#ffffff', 1);
  const n = gold ? 10 : 8;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const a = TAU * i / n;
    const d = r * (i % 2 ? 0.22 : 0.65);
    c.lineTo(Math.sin(a) * d, -Math.cos(a) * d);
  }
  c.fillStyle = gold ? '#784206' : '#ffffff';
  c.fill();
  c.restore();
}

// 待机时的轨道和卫星。
function emblem(c, w, h, t) {
  const r = Math.min(w * 0.19, h * 0.13);
  c.save();
  c.translate(w / 2, h * 0.32);
  c.rotate(-0.4);
  for (let i = 0; i < 3; i++) {
    const a = t * (i === 1 ? -0.6 : 0.4) + i * 2.1;
    const d = r * (1.5 + i * 0.38);
    c.save();
    c.scale(1, 0.65);
    ring(c, d, 'rgba(128,161,255,.38)', 1.5);
    c.restore();
    core(c, Math.cos(a) * d, Math.sin(a) * d * 0.65, r * 0.25,
      ['#ff78cd', '#65fbec', '#ffda73'][i], i === 2);
  }
  c.rotate(t * 0.4);
  core(c, 0, 0, r * (1 + 0.04 * Math.sin(t * 3)), '#7a79ff', false);
  c.restore();
}

// 单次爆破只存一条记录，火花按经过时间展开。
function burst(c, b, p, w) {
  const d = 12 + (1 - (1 - p) ** 3) * (b.gold ? 84 : 52);
  c.save();
  c.translate(b.x, b.y);
  c.globalAlpha = 1 - p;
  ring(c, d, b.color, 3 * (1 - p));
  c.fillStyle = b.color;
  if (b.points) {
    for (let i = 0; i < 12; i++) {
      c.rotate(TAU / 12);
      c.fillRect(d * (i % 2 ? 0.75 : 1.05), -1.5, 8, 3);
    }
    c.font = 'bold 19px sans-serif';
    c.textAlign = 'center';
    const x = Math.min(w - 58, Math.max(58, b.x)) - b.x;
    c.fillText('+' + b.points + (b.gold ? '  +3s' : ''), x, Math.max(22 - b.y, -p * 58));
  }
  c.restore();
}

Page({
  data: {
    phase: 'ready', ready: false, failed: false, paused: false,
    top: 24, barHeight: 44, canBuzz: false, buzz: true,
    score: 0, combo: 0, best: 0, bestCombo: 0, multiplier: 1, seconds: 30, record: false
  },

  onLoad() {
    const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync();
    this.dpr = Math.min(info.pixelRatio || 1, 2);
    this.fx = [];
    this.visible = true;
    this.version = 0;
    let best = 0;
    try {
      best = Number(wx.getStorageSync(BEST));
    } catch (_) { /* 缓存不可用时仍可游玩 */ }
    this.setData({ top: info.statusBarHeight || 0, canBuzz: !!wx.vibrateShort,
      best: Number.isSafeInteger(best) && best > 0 ? best : 0 });
  },

  onReady() { this.initCanvas(); },
  onResize() { this.initCanvas(); },
  onShow() { this.visible = true; this.schedule(); },
  onHide() { this.visible = false; this.pause(); this.stop(); },
  onUnload() { this.visible = false; this.version++; this.stop(); this.canvas = null; },

  // 游戏只使用逻辑像素；分辨率缩放仅应用到绘制上下文。
  initCanvas() {
    const version = ++this.version;
    this.stop();
    this.setData({ ready: false });
    const query = this.createSelectorQuery ? this.createSelectorQuery() : wx.createSelectorQuery();
    query.select('#arena').fields({ node: true, size: true, rect: true }).exec(rows => {
      if (this.version !== version) { return; }
      const rect = rows && rows[0];
      if (!rect || !rect.node || !rect.width || !rect.height) {
        this.pause();
        this.setData({ failed: true });
        return;
      }
      const { node, width, height } = rect;
      this.canvas = node;
      this.rect = rect;
      node.width = Math.round(width * this.dpr);
      node.height = Math.round(height * this.dpr);
      this.ctx = node.getContext('2d');
      if (!this.ctx || !node.requestAnimationFrame || !node.cancelAnimationFrame) {
        this.pause();
        this.setData({ failed: true });
        return;
      }
      this.ctx.scale(this.dpr, this.dpr);
      if (this.game) {
        game.resize(this.game, width, height);
      } else {
        this.game = game.createGame({ width, height });
      }
      this.fx = [];
      this.setData({ ready: true, failed: false });
      this.draw(Date.now());
      this.schedule();
    });
  },

  startRound() {
    if (!this.data.ready || !this.visible || this.game.phase === 'playing') { return; }
    game.start(this.game);
    this.fx = [];
    this.last = Date.now();
    this.setData({ paused: false, record: false });
    this.sync();
    this.draw(this.last);
    this.schedule();
  },

  pause() {
    if (!this.game || this.game.phase !== 'playing' || this.data.paused) { return; }
    this.advance(Date.now());
    if (this.game.phase === 'playing') {
      this.setData({ paused: true });
      this.stop();
    }
  },

  resume() {
    if (!this.visible || !this.data.paused || !this.data.ready) { return; }
    this.last = Date.now();
    this.setData({ paused: false });
    this.schedule();
  },

  toggleBuzz() { this.setData({ buzz: !this.data.buzz }); },

  onTouchStart(event) {
    if (!this.visible || !this.data.ready || this.data.paused || this.game.phase !== 'playing') { return; }
    const now = Date.now();
    this.advance(now);
    if (this.game.phase !== 'playing') { return; }
    const { left, top, width, height } = this.rect;
    for (const touch of event.changedTouches || event.touches || []) {
      const x = Number.isFinite(touch.x) ? touch.x : touch.clientX - left;
      const y = Number.isFinite(touch.y) ? touch.y : touch.clientY - top;
      if (!(x >= 0 && x <= width && y >= 0 && y <= height)) { continue; }
      const hit = game.hit(this.game, x, y);
      this.fx.push(Object.assign({ time: now }, hit || { x, y, color: '#ff709b' }));
      if (this.fx.length > 16) { this.fx.shift(); }
      if (hit && this.data.canBuzz && this.data.buzz && now - (this.lastBuzz || 0) >= 85) {
        this.lastBuzz = now;
        wx.vibrateShort({ type: hit.gold ? 'medium' : 'light', fail: () => this.setData({ canBuzz: false }) });
      }
    }
    this.sync();
  },

  // 每次触摸前也校时，避免掉帧时在截止时间后得分。
  advance(now) {
    const g = this.game;
    game.advance(g, Math.max(0, now - this.last) / 1000);
    this.last = now;
    if (g.phase === 'over' && g.score > this.data.best) {
      this.setData({ best: g.score, record: true });
      try {
        wx.setStorageSync(BEST, g.score);
      } catch (_) { /* 写入失败时保留本次会话的最高分 */ }
    }
    this.sync();
  },

  sync() {
    const g = this.game;
    const seconds = Math.ceil(g.timeLeft);
    const d = this.data;
    if (d.seconds !== seconds || d.score !== g.score || d.combo !== g.combo || d.phase !== g.phase) {
      this.setData({ phase: g.phase, seconds, score: g.score, combo: g.combo,
        multiplier: g.multiplier, bestCombo: g.bestCombo });
    }
  },

  stop() {
    if (this.frame != null) {
      this.canvas.cancelAnimationFrame(this.frame);
      this.frame = null;
    }
  },

  schedule() {
    if (!this.visible || !this.data.ready || this.data.paused || this.frame != null) { return; }
    this.frame = this.canvas.requestAnimationFrame(() => {
      this.frame = null;
      if (!this.visible || !this.data.ready || this.data.paused) { return; }
      const now = Date.now();
      if (this.game.phase === 'playing') { this.advance(now); }
      this.draw(now);
      this.schedule();
    });
  },

  draw(now) {
    const c = this.ctx;
    const { width: w, height: h } = this.rect;
    const t = now / 1000;
    c.clearRect(0, 0, w, h);
    c.fillStyle = '#a6c5ff';
    for (let i = 1; i <= 54; i++) {
      c.globalAlpha = 0.45 + 0.3 * Math.sin(i + t * 2);
      c.fillRect((i * 0.618 % 1) * w, (i * i * 0.371 % 1) * h, i % 3 + 0.5, 1.5);
    }
    c.globalAlpha = 1;
    const g = this.game;
    if (g.phase !== 'playing') {
      emblem(c, w, h, t);
      return;
    }
    if (g.comboLeft > 0) {
      c.fillStyle = '#66ffe0';
      c.fillRect(0, 0, w * g.comboLeft / 1.2, 3);
    }
    for (const b of g.targets) {
      core(c, b.x, b.y, b.r, b.color, b.gold, b.ttl / b.maxTtl);
    }
    this.fx = this.fx.filter(b => now - b.time < 470);
    for (const b of this.fx) { burst(c, b, (now - b.time) / 470, w); }
  }
});
