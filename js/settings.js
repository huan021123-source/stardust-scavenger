/* =========================================================
 *  星屑拾荒者 · 玩家设置（震动 / 伤害数字 / 画质 / 新手引导）
 *  音效和音乐开关由 audio.js 自己保存。
 * ========================================================= */
import { G } from './state.js';
import { storage } from './platform.js';

const KEY = 'ss-settings';
const DEFAULTS = { vibrate: true, dmgNums: true, quality: 'auto', tutorialDone: false };

export function loadSettings() {
  let s = {};
  try { s = JSON.parse(storage.get(KEY) || '{}') || {}; } catch (e) { s = {}; }
  G.settings = { ...DEFAULTS, ...s };
  applyQuality();
}
export function saveSettings() { storage.set(KEY, JSON.stringify(G.settings)); }
export function setSetting(k, v) { G.settings[k] = v; saveSettings(); if (k === 'quality') applyQuality(); }

/* 画质：自动 = 掉帧时自动降档；高 = 始终全特效；低 = 始终关闭光影等特效 */
export function applyQuality() {
  const q = G.settings.quality;
  if (q === 'high') G.fxLevel = 0;
  else if (q === 'low') G.fxLevel = Math.max(1, G.fxLevel);
  else if (G.fxLevel === 1) G.fxLevel = 0;
}
