/* =========================================================
 *  星屑拾荒者 · 启动入口（浏览器与小游戏共用）
 * ========================================================= */
import {
  createMainCanvas, sizeMainCanvas, screenInfo, menuButtonRect, onPointer, onKey, onHide, onResize,
  now, keepScreenOn, setupShare, isMini,
} from './platform.js';
import { G } from './state.js';
import { isBossWave } from './data.js';
import { loadSettings } from './settings.js';
import { Sfx } from './audio.js';
import * as core from './core.js';
import { render } from './render.js';
import { drawUI, initUI, handleKey, toMenu, UI, actions } from './ui.js';
import { beginUIFrame, uiDown, uiMove, uiUp } from './ui-kit.js';
import { clamp } from './util.js';

const canvas = createMainCanvas();
G.ctx = canvas.getContext('2d');

function resize() {
  const si = screenInfo();
  G.VW = si.w; G.VH = si.h;
  G.DPR = Math.min(G.fxLevel >= 2 ? 1 : 2, si.dpr || 1);   // 像素比封顶 2；最低画质档降到 1
  G.safeTop = si.safeTop; G.safeBottom = si.safeBottom;
  G.menuBtn = menuButtonRect();
  sizeMainCanvas(G.VW, G.VH, G.DPR);
  const portrait = G.VH >= G.VW;
  G.ZOOM = portrait ? clamp(G.VW / 560, 0.55, 1.3) : clamp(Math.min(G.VW / 1150, G.VH / 760), 0.55, 1.5);
  if (G.W && G.W.demo && portrait !== G.portrait) core.makeDemoWorld();
  G.portrait = portrait;
}

/* ---------------- 输入：界面优先，其余触摸当作摇杆 ---------------- */
const JOY_R = 52;
onPointer({
  down(id, x, y) {
    Sfx.resume();
    if (uiDown(id, x, y)) return;
    const j = G.joy;
    if (G.state === 'playing' && !j.active) { j.active = true; j.id = id; j.ox = x; j.oy = y; j.dx = 0; j.dy = 0; }
  },
  move(id, x, y) {
    uiMove(id, x, y);
    const j = G.joy;
    if (!j.active || j.id !== id) return;
    let dx = x - j.ox, dy = y - j.oy;
    const d = Math.hypot(dx, dy);
    if (d > JOY_R) {               // 手指拖出圈外时，摇杆底座跟着走
      j.ox += dx / d * (d - JOY_R); j.oy += dy / d * (d - JOY_R);
      dx = x - j.ox; dy = y - j.oy;
    }
    j.dx = dx / JOY_R; j.dy = dy / JOY_R;
  },
  up(id, x, y) {
    uiUp(id, x, y);
    const j = G.joy;
    if (j.id === id) { j.active = false; j.id = null; j.dx = 0; j.dy = 0; }
  },
});

onKey(e => {
  G.keys[e.code] = true;
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  Sfx.resume();
  if (!e.repeat) handleKey(e.code);
}, e => { G.keys[e.code] = false; });

onHide(() => { for (const k in G.keys) G.keys[k] = false; core.pauseGame(); });
onResize(resize);

/* ---------------- 自动画质：战斗中持续掉帧就逐级降低特效 ----------------
 * 0 档：全部特效；1 档：关掉光影 / 光晕 / 尘埃，减少粒子；2 档：再把画布分辨率降到 1 倍
 */
const perf = { avg: 16.7, slow: 0, fast: 0 };
function trackPerf(ms) {
  if (G.settings.quality !== 'auto') return;                   // 手动选了画质就不自动调整
  if (G.state !== 'playing' || ms <= 0 || ms > 100) return;   // 只统计战斗中的正常帧
  perf.avg += (ms - perf.avg) * 0.05;
  if (perf.avg > 24) { perf.slow += ms; perf.fast = 0; }
  else if (perf.avg < 17.5) { perf.fast += ms; perf.slow = 0; }
  if (perf.slow > 2500 && G.fxLevel < 2) {
    G.fxLevel++; perf.slow = 0; perf.avg = 16.7;
    if (G.fxLevel === 2) resize();
  } else if (perf.fast > 20000 && G.fxLevel === 1) {
    G.fxLevel = 0; perf.fast = 0;                             // 长时间很流畅再恢复（分辨率不再升回，避免来回切换）
  }
}

/* 当前该放哪首背景音乐 */
function musicTrack() {
  if (G.state === 'playing' || G.state === 'paused') {
    return G.run && isBossWave(G.run.wave) && G.W && !G.W.ending && !G.W.bossDead ? 'boss' : 'battle';
  }
  if (G.state === 'gameover' || G.state === 'victory') return null;
  return 'menu';
}

/* ---------------- 主循环 ---------------- */
let last = now();
let bootEl = !isMini && typeof document !== 'undefined' ? document.getElementById('boot') : null;
function frame() {
  const t = now();
  trackPerf(t - last);
  const dt = Math.min(0.033, Math.max(0, (t - last) / 1000));
  last = t;
  try {
    if (G.state === 'playing') core.update(dt);
    else if (G.W && G.W.demo) core.updateDemo(dt);
    Sfx.setTrack(musicTrack());
    Sfx.musicUpdate();
    beginUIFrame();
    render();
    drawUI(dt, t / 1000);
  } catch (err) {
    console.error(err);
  }
  requestAnimationFrame(frame);
  if (bootEl) { bootEl.remove(); bootEl = null; }                // 第一帧画好后移除网页占位加载页
}

loadSettings();
resize();
initUI();
toMenu();
keepScreenOn();
setupShare('星屑拾荒者：你能撑过 20 波虫潮吗？');
if (!isMini) globalThis.__dev = { G, core, UI, actions };   // 浏览器里方便调试 / 跑平衡模拟
requestAnimationFrame(frame);
