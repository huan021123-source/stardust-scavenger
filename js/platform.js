/* =========================================================
 *  星屑拾荒者 · 平台适配层
 *  浏览器 / 微信小游戏（wx）/ 抖音小游戏（tt）的差异都收在这里，
 *  其余代码只调用本文件导出的函数。
 * ========================================================= */
/* global wx, tt */
const api = typeof tt !== 'undefined' ? tt : (typeof wx !== 'undefined' ? wx : null);

export const PLATFORM = typeof tt !== 'undefined' ? 'douyin' : (typeof wx !== 'undefined' ? 'wechat' : 'web');
export const isMini = !!api;
export const FONT = isMini ? 'sans-serif' : '"Microsoft YaHei","PingFang SC","Noto Sans SC",system-ui,sans-serif';

let mainCanvas = null;

/* 小游戏里第一次 createCanvas 得到的是上屏画布，之后创建的都是离屏画布 */
export function createMainCanvas() {
  mainCanvas = api ? api.createCanvas() : document.getElementById('game');
  return mainCanvas;
}
export function createOffscreenCanvas(w, h) {
  const c = api ? api.createCanvas() : document.createElement('canvas');
  c.width = Math.round(w); c.height = Math.round(h);
  return c;
}
export function sizeMainCanvas(w, h, dpr) {
  mainCanvas.width = Math.round(w * dpr);
  mainCanvas.height = Math.round(h * dpr);
  if (!api) { mainCanvas.style.width = w + 'px'; mainCanvas.style.height = h + 'px'; }
}

/* 屏幕尺寸（逻辑像素）、像素比、刘海 / 底部安全区 */
export function screenInfo() {
  if (!api) {
    return { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1, safeTop: 0, safeBottom: 0 };
  }
  let i = null;
  try { i = api.getWindowInfo ? api.getWindowInfo() : null; } catch (e) { i = null; }
  if (!i) { try { i = api.getSystemInfoSync(); } catch (e) { i = {}; } }
  const w = i.windowWidth || i.screenWidth || 375;
  const h = i.windowHeight || i.screenHeight || 667;
  const sa = i.safeArea || null;
  const safeTop = sa ? sa.top || 0 : (i.statusBarHeight || 0);
  const safeBottom = sa && sa.bottom ? Math.max(0, h - sa.bottom) : 0;
  return { w, h, dpr: i.pixelRatio || 2, safeTop, safeBottom };
}

/* 右上角"胶囊"菜单按钮的位置（浏览器里没有，返回 null） */
export function menuButtonRect() {
  if (!api || !api.getMenuButtonBoundingClientRect) return null;
  try {
    const r = api.getMenuButtonBoundingClientRect();
    if (r && r.width && r.bottom) return r;
  } catch (e) { /* 部分平台不支持 */ }
  return null;
}

/* 毫秒时间戳（微信 performance.now 的单位是微秒，所以小游戏里用 Date.now） */
export function now() { return api ? Date.now() : performance.now(); }

/* 本地存储：统一存字符串 */
export const storage = {
  get(key) {
    try {
      if (api) { const v = api.getStorageSync(key); return v === '' || v == null ? null : String(v); }
      return localStorage.getItem(key);
    } catch (e) { return null; }
  },
  set(key, val) {
    try { if (api) api.setStorageSync(key, String(val)); else localStorage.setItem(key, String(val)); } catch (e) { /* 存储不可用时忽略 */ }
  },
};

/* 触摸 / 鼠标：统一成 down / move / up(id, x, y) */
export function onPointer(h) {
  if (api) {
    const conv = fn => res => {
      const list = (res && res.changedTouches) || [];
      for (const t of list) fn(t.identifier, t.clientX != null ? t.clientX : t.x, t.clientY != null ? t.clientY : t.y);
    };
    api.onTouchStart(conv(h.down));
    api.onTouchMove(conv(h.move));
    api.onTouchEnd(conv(h.up));
    if (api.onTouchCancel) api.onTouchCancel(conv(h.up));
    return;
  }
  const c = mainCanvas;
  // 下面的 preventDefault 会阻止页面拿到焦点：嵌在 iframe / 预览面板里时键盘就失灵了，所以手动聚焦
  c.tabIndex = 0; c.style.outline = 'none';
  const grab = () => { try { window.focus(); c.focus({ preventScroll: true }); } catch (err) { /* ignore */ } };
  grab();
  c.addEventListener('pointerdown', e => {
    grab();
    try { c.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    h.down(e.pointerId, e.clientX, e.clientY);
    e.preventDefault();
  });
  c.addEventListener('pointermove', e => h.move(e.pointerId, e.clientX, e.clientY));
  window.addEventListener('pointerup', e => h.up(e.pointerId, e.clientX, e.clientY));
  window.addEventListener('pointercancel', e => h.up(e.pointerId, e.clientX, e.clientY));
  c.addEventListener('contextmenu', e => e.preventDefault());
}

/* 键盘（只有浏览器有） */
export function onKey(down, up) {
  if (api) return;
  window.addEventListener('keydown', down);
  window.addEventListener('keyup', up);
}

/* 切到后台时回调（用于自动暂停） */
export function onHide(fn) {
  if (api) { if (api.onHide) api.onHide(fn); return; }
  document.addEventListener('visibilitychange', () => { if (document.hidden) fn(); });
  window.addEventListener('blur', fn);
}
export function onResize(fn) {
  if (api) { if (api.onWindowResize) api.onWindowResize(fn); return; }
  window.addEventListener('resize', fn);
}

/* WebAudio：微信基础库 2.19.0+ 支持 createWebAudioContext；不支持的平台静音运行 */
export function createAudioContext() {
  try {
    if (api) return api.createWebAudioContext ? api.createWebAudioContext() : null;
    const AC = window.AudioContext || window.webkitAudioContext;
    return AC ? new AC() : null;
  } catch (e) { return null; }
}

export function vibrate() {
  try {
    if (api && api.vibrateShort) api.vibrateShort({ type: 'light' });
    else if (!api && navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(15);
  } catch (e) { /* ignore */ }
}

export function keepScreenOn() {
  try { if (api && api.setKeepScreenOn) api.setKeepScreenOn({ keepScreenOn: true }); } catch (e) { /* ignore */ }
}

/* 右上角菜单里的"转发 / 分享到朋友圈" */
export function setupShare(title) {
  if (!api) return;
  try { if (api.showShareMenu) api.showShareMenu({ withShareTicket: false, menus: ['shareAppMessage', 'shareTimeline'] }); } catch (e) { /* ignore */ }
  try { if (api.onShareAppMessage) api.onShareAppMessage(() => ({ title })); } catch (e) { /* ignore */ }
  try { if (api.onShareTimeline) api.onShareTimeline(() => ({ title })); } catch (e) { /* ignore */ }
}

/* 加载图片：浏览器用 Image，小游戏用 wx/tt.createImage；返回的对象都能直接 drawImage */
export function loadImage(src, onload, onerror) {
  const im = api ? api.createImage() : new Image();
  im.onload = () => onload && onload(im);
  im.onerror = () => onerror && onerror(im);
  im.src = src;
  return im;
}
