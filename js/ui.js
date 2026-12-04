/* =========================================================
 *  星屑拾荒者 · 画布界面
 *  标题 / 选角 / 说明 / 升级 / 商店 / 暂停 / 结算 / 弹窗 / 提示
 *  竖屏按单列布局；宽屏（电脑网页）自动改成多列。
 * ========================================================= */
import {
  MAX_WAVE, isBossWave, WEAPON_SETS, TIER_COLORS, TIER_NAMES, TIER_ROMAN, DIFFICULTIES, STAT_DEFS, STAT_BY_KEY, statTip,
  LEVELUP_POOL, CHARACTERS, WEAPONS, ITEMS, xpForLevel,
} from './data.js';
import { G } from './state.js';
import { Sfx } from './audio.js';
import { storage } from './platform.js';
import { setSetting } from './settings.js';
import { shuffle, tierVal, clamp, rr } from './util.js';
import * as core from './core.js';
import { drawRobot } from './render.js';
import { sprite, frameIndex, drawFrame, loadProgress } from './sprites.js';
import { C, font, region, button, text, textStroke, measure, wrap, segLine, dustIcon, dustPill, drawGem, panel, overlay, icon, isPressed } from './ui-kit.js';

/* ---------------- 本地纪录 ---------------- */
const REC_KEY = 'stardust-scavenger-v1';
export const Records = {
  load() { try { return JSON.parse(storage.get(REC_KEY) || '{}') || {}; } catch (e) { return {}; } },
  write(r) { storage.set(REC_KEY, JSON.stringify(r)); },
  save(win) {
    const run = G.run, r = this.load();
    r.best = r.best || {}; r.wins = r.wins || {}; r.endless = r.endless || {};
    if (run.endless) {   // 无尽模式结束：通关那一局已经计过数，这里只更新无尽最高波次
      r.endless[run.char.id] = Math.max(r.endless[run.char.id] || 0, run.wave);
      this.write(r);
      return;
    }
    r.runs = (r.runs || 0) + 1;
    r.best[run.char.id] = Math.max(r.best[run.char.id] || 0, run.wave);
    if (win) r.wins[run.char.id] = (r.wins[run.char.id] || 0) + 1;
    if (win && run.diffKey !== 'easy') r.winsHard = (r.winsHard || 0) + 1;
    this.write(r);
  },
  setPref(charId, diff) { const r = this.load(); r.lastChar = charId; r.lastDiff = diff; this.write(r); },

  /* 累计成就进度，返回本次新解锁的内容 id 列表（角色 id / 'w:武器' / 'i:道具'） */
  progress() {
    const run = G.run, r = this.load();
    if (run) {
      r.kills = (r.kills || 0) + (run.kills - (run.countedKills || 0));
      run.countedKills = run.kills;
      r.dust = (r.dust || 0) + (run.totalDust - (run.countedDust || 0));
      run.countedDust = run.totalDust;
      r.maxDust = Math.max(r.maxDust || 0, run.totalDust);
      r.maxWeapons = Math.max(r.maxWeapons || 0, run.weapons.length);
      if (run.stats) r.maxArmor = Math.max(r.maxArmor || 0, Math.round(run.stats.armor));
      r.maxDrones = Math.max(r.maxDrones || 0, (run.special && run.special.drone) || 0);
      if (run.diffKey === 'hard' && !run.endless) r.bestHard = Math.max(r.bestHard || 0, run.wave);
    }
    r.unlocked = r.unlocked || {};
    const fresh = [];
    for (const u of UNLOCKS) if (!r.unlocked[u.id] && unlockDone(u, r)) { r.unlocked[u.id] = true; fresh.push(u.id); }
    this.write(r);
    syncLocked(r);
    return fresh;
  },
  isUnlocked(id, r = this.load()) { return !UNLOCK_BY_ID[id] || !!(r.unlocked && r.unlocked[id]); },
};

/* ---------------- 解锁条件（没列出的角色 / 装备一开始就能用） ----------------
 * id：角色 id，或 'w:武器 id' / 'i:道具 id'；prog 返回 [当前进度, 目标]
 * 强力装备由"用某个角色通关"解锁，这样每个角色都有值得一玩的目标
 */
const bestAny = r => Math.max(0, ...Object.values(r.best || {}));
const winsAll = r => Object.values(r.wins || {}).reduce((a, b) => a + b, 0);
const charName = id => CHARACTERS.find(c => c.id === id).name;
const clearWith = id => ({ desc: `用「${charName(id)}」通关一次（任意难度）`, by: id, prog: r => [(r.wins && r.wins[id]) || 0, 1] });
export const UNLOCKS = [
  // 第一批角色
  { id: 'furnace', desc: '任意角色到达第 10 波', prog: r => [bestAny(r), 10] },
  { id: 'cyclops', desc: '累计击杀 1500 只敌人', prog: r => [r.kills || 0, 1500] },
  { id: 'dice',    desc: '单局累计获得 1500 星屑', prog: r => [r.maxDust || 0, 1500] },
  { id: 'twin',    desc: '一局中同时持有 6 把武器', prog: r => [r.maxWeapons || 0, 6] },
  { id: 'bastion', desc: '通关一次（任意难度）', prog: r => [winsAll(r), 1] },
  { id: 'shade',   desc: '在标准或噩梦难度通关', prog: r => [r.winsHard || 0, 1] },
  // 第二批角色：通关解锁 / 成就解锁
  { id: 'brawler',  ...clearWith('canister') },
  { id: 'hawk',     ...clearWith('cyclops') },
  { id: 'quantum',  ...clearWith('spark') },
  { id: 'broker',   ...clearWith('magnet') },
  { id: 'mechanic', ...clearWith('cog') },
  { id: 'batwing',  ...clearWith('furnace') },
  { id: 'miner',    desc: '累计获得 5000 星屑', prog: r => [r.dust || 0, 5000] },
  { id: 'gunner',   desc: '累计击杀 5000 只敌人', prog: r => [r.kills || 0, 5000] },
  { id: 'thorn',    desc: '一局中护甲达到 20', prog: r => [r.maxArmor || 0, 20] },
  { id: 'hivebot',  desc: '一局中同时拥有 3 架无人机', prog: r => [r.maxDrones || 0, 3] },
  { id: 'desperado', desc: '噩梦难度到达第 10 波', prog: r => [r.bestHard || 0, 10] },
  { id: 'glass',    desc: '累计通关 5 次', prog: r => [winsAll(r), 5] },
  // 强力装备
  { id: 'w:laser',       ...clearWith('rivet') },
  { id: 'i:aegis',       ...clearWith('canister') },
  { id: 'i:overdrive',   ...clearWith('spark') },
  { id: 'i:goldheart',   ...clearWith('magnet') },
  { id: 'w:flamer',      ...clearWith('furnace') },
  { id: 'i:chrono',      ...clearWith('medic') },
  { id: 'w:singularity', ...clearWith('shade') },
  { id: 'w:swarm',       ...clearWith('bastion') },
  { id: 'w:tesla',       ...clearWith('quantum') },
];
const UNLOCK_BY_ID = Object.fromEntries(UNLOCKS.map(u => [u.id, u]));
function unlockDone(u, r) { const [a, b] = u.prog(r); return a >= b; }
/* 把还没解锁的装备同步给商店（core 里据此过滤） */
function syncLocked(r) {
  G.locked.clear();
  for (const u of UNLOCKS) if (u.id.includes(':') && !(r.unlocked && r.unlocked[u.id])) G.locked.add(u.id);
}
function unlockName(id) {
  if (id.startsWith('w:')) return WEAPONS[id.slice(2)].name;
  if (id.startsWith('i:')) return ITEMS[id.slice(2)].name;
  return charName(id);
}
/* 通关某角色可以解锁的内容（选角页展示） */
function rewardsOf(charId) { return UNLOCKS.filter(u => u.by === charId).map(u => u.id); }
function announceUnlocks(ids) {
  if (!ids.length) return;
  const chars = ids.filter(id => !id.includes(':')), gear = ids.filter(id => id.includes(':'));
  const parts = [];
  if (chars.length) parts.push('新角色' + chars.map(id => `「${unlockName(id)}」`).join(''));
  if (gear.length) parts.push('新装备' + gear.map(id => `「${unlockName(id)}」`).join(''));
  toast('解锁' + parts.join('，') + '！可在「解锁图鉴」查看', 4200);
  Sfx.play('crate', 0);
}

/* ---------------- 中途存档 ----------------
 * 每次进入升级 / 商店界面，以及在商店里买卖之后自动保存。
 * 小游戏切后台被系统关掉后，下次打开可以从"最近一次商店"继续。
 */
const SAVE_KEY = 'stardust-run-v1';
export const SaveGame = {
  save() {
    const run = G.run;
    if (!run) return;
    storage.set(SAVE_KEY, JSON.stringify({
      v: 1, char: run.char.id, diff: run.diffKey, wave: run.wave, endless: run.endless,
      stardust: run.stardust, totalDust: run.totalDust, xp: run.xp, level: run.level, pendingLevels: run.pendingLevels,
      weapons: run.weapons.map(w => [w.id, w.tier]), items: run.items, bonus: run.bonus,
      kills: run.kills, time: run.time, shop: run.shop, rerolls: run.rerolls, lastHarvest: run.lastHarvest, lastInterest: run.lastInterest,
      countedKills: run.countedKills || 0, countedDust: run.countedDust || 0,
    }));
  },
  load() {
    try {
      const s = JSON.parse(storage.get(SAVE_KEY) || 'null');
      if (!s || s.v !== 1 || !CHARACTERS.some(c => c.id === s.char)) return null;
      if (!s.weapons.every(([id]) => WEAPONS[id]) || !Object.keys(s.items).every(id => ITEMS[id])) return null;
      return s;
    } catch (e) { return null; }
  },
  clear() { storage.set(SAVE_KEY, ''); },
};
function autosave() { if (G.state === 'shop' || G.state === 'levelup') SaveGame.save(); }
function resumeSaved() {
  const s = SaveGame.load();
  if (!s) { toast('存档已失效'); SaveGame.clear(); return; }
  core.restoreRun(s);
  core.makeDemoWorld();
  UI.selChar = s.char; UI.selDiff = s.diff;
  if (G.run.pendingLevels > 0) showLevelUp(); else showShop();
  toast(`已读取存档：第 ${s.wave} 波结束时`);
}

/* ---------------- 界面状态 ---------------- */
export const UI = {
  screen: 'menu', modal: null, toast: null, t: 0,
  selChar: 'rivet', selDiff: 'normal', lvChoices: [], endWin: false, statSel: null, itemSel: null,
};

/* ---------------- 布局 ---------------- */
function L() {
  const pad = 12;
  const LW = Math.min(G.VW - pad * 2, 920);
  const x0 = (G.VW - LW) / 2;
  let top = G.safeTop + 12;
  if (G.menuBtn) top = Math.max(top, G.menuBtn.bottom + 10);
  const bottom = G.VH - Math.max(12, G.safeBottom + 8);
  return { LW, x0, top, bottom, H: bottom - top, wide: LW >= 640, cx: G.VW / 2 };
}

/* ---------------- 文本内容 ---------------- */
function fmtStat(key, v) {
  const d = STAT_BY_KEY[key], n = Math.round(v * 10) / 10;
  return `${n > 0 ? '+' : ''}${n}${d.pct ? '%' : ''} ${d.label}`;
}
const SCALE_NAMES = { melee: '近战', ranged: '远程', engineering: '工程' };

/* 条目：{ segs: [[文字, 颜色], ...] } 单行；{ para, c } 会自动折行 */
/* compare = true 用在商店商品上：额外显示"你已有的同名武器" / "买后属性变化" */
function weaponEntries(id, tier, full, compare) {
  const d = WEAPONS[id], P = d.proj || {}, sc = d.scale || {}, E = [];
  const parts = Object.keys(sc).filter(k => sc[k]).map(k => `${SCALE_NAMES[k]}×${sc[k]}`);
  E.push({ segs: [['伤害 ', C.text], [String(Math.round(core.weaponDamage(d, tier))), C.gold], [parts.length ? ` (${d.dmg[tier]} ${parts.join(' ')})` : '', C.muted]] });
  if (compare) {
    const owned = G.run.weapons.filter(w => w.id === id);
    if (owned.length) {
      const bt = Math.max(...owned.map(w => w.tier));
      E.push({ segs: [['已有 ', C.muted], [`${TIER_ROMAN[bt]} 级 ×${owned.length}`, TIER_COLORS[bt]], [`，伤害 ${Math.round(core.weaponDamage(d, bt))}`, C.muted]] });
    }
  }
  E.push({ segs: [[`间隔 ${core.weaponCooldown(d, tier).toFixed(2)} 秒 · 射程 ${Math.round(core.weaponRange(d))}`, C.text]] });
  const cnt = tierVal(P.count, tier);
  if (cnt > 1) E.push({ segs: [[`每次发射 ${cnt} 枚`, C.soft]] });
  if (d.critBonus) E.push({ segs: [[`暴击率 +${d.critBonus}%`, C.soft]] });
  if (d.critMult && d.critMult !== 2) E.push({ segs: [[`暴击伤害 ×${d.critMult}`, C.soft]] });
  if (d.aoe) E.push({ segs: [[`冲击波半径 ${d.aoe[tier]}`, C.soft]] });
  if (P.hitscan || P.pierce >= 99) E.push({ segs: [['无限穿透', C.soft]] });
  else if (P.pierce) E.push({ segs: [[`穿透 ${P.pierce} 个敌人`, C.soft]] });
  if (P.chain) E.push({ segs: [[`电流弹跳 ${tierVal(P.chain, tier)} 次`, C.soft]] });
  if (P.explode) E.push({ segs: [[`爆炸半径 ${tierVal(P.explode, tier)}`, C.soft]] });
  if (P.slow) E.push({ segs: [[`减速 ${Math.round(tierVal(P.slow, tier) * 100)}%`, C.soft]] });
  if (P.boomerang) E.push({ segs: [['飞出后折返', C.soft]] });
  if (d.tags) {   // 套装标签
    const segs = [['套装 ', C.muted]];
    d.tags.forEach((t, i) => { if (i) segs.push([' · ', C.muted]); segs.push([WEAPON_SETS[t].name, WEAPON_SETS[t].color]); });
    E.push({ segs });
  }
  if (full && d.desc) E.push({ para: d.desc, c: C.muted });
  return E;
}
function itemEntries(id, compare) {
  const it = ITEMS[id], E = [];
  for (const k in it.mods) {
    const v = it.mods[k], segs = [[fmtStat(k, v), v > 0 ? C.pos : C.neg]];
    if (compare && G.run) {   // 买后属性变化：当前 → 买后
      const cur = Math.round(G.run.stats[k] * 10) / 10, pct = STAT_BY_KEY[k].pct ? '%' : '';
      segs.push([`  ${cur}${pct}→${Math.round((cur + v) * 10) / 10}${pct}`, C.muted]);
    }
    E.push({ segs });
  }
  if (it.desc) E.push({ para: it.desc, c: C.spec });
  if (it.max) E.push({ para: `最多持有 ${it.max} 个`, c: C.muted });
  return E;
}
function layoutEntries(E, maxW, size) {
  const out = [];
  for (const e of E) {
    if (e.segs) out.push(e.segs);
    else for (const s of wrap(e.para, maxW, size, 400)) out.push([[s, e.c]]);
  }
  return out;
}
function ownedItems() { const run = G.run; return Object.keys(run.items).filter(id => run.items[id] > 0); }
function canCombine(i) {
  const run = G.run, w = run.weapons[i];
  return !!w && w.tier < 3 && run.weapons.some((o, k) => k !== i && o.id === w.id && o.tier === w.tier);
}

/* ---------------- 小部件 ---------------- */
function card(x, y, w, h, tc, locked) {
  const g = G.ctx;
  g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, x, y + 3, w, h, 12); g.fill();          // 底部厚边
  const gr = g.createLinearGradient(0, y, 0, y + h);
  gr.addColorStop(0, '#2e2350'); gr.addColorStop(1, '#1a1430');
  g.fillStyle = gr; rr(g, x, y, w, h, 12); g.fill();
  g.save(); rr(g, x, y, w, h, 12); g.clip();
  const hg = g.createLinearGradient(0, y, 0, y + 64);                                  // 顶部一抹品阶色
  hg.addColorStop(0, tc + '40'); hg.addColorStop(1, tc + '00');
  g.fillStyle = hg; g.fillRect(x, y, w, 64);
  g.fillStyle = tc; g.fillRect(x, y, w, 3);
  g.restore();
  g.lineWidth = 2; g.strokeStyle = tc + 'cc'; rr(g, x, y, w, h, 12); g.stroke();
  if (locked) {
    g.save();
    if (g.setLineDash) g.setLineDash([6, 4]);
    g.strokeStyle = C.gold; g.lineWidth = 2;
    rr(g, x - 3.5, y - 3.5, w + 7, h + 7, 14); g.stroke();
    g.restore();
  }
}
/* 大图标：深色圆角底 + 品阶色光晕 */
function heroIcon(x, y, s, key, tier, tc) {
  const g = G.ctx;
  g.fillStyle = 'rgba(8,5,18,0.55)'; rr(g, x, y, s, s, s * 0.22); g.fill();
  g.save(); rr(g, x, y, s, s, s * 0.22); g.clip();
  const gl = g.createRadialGradient(x + s / 2, y + s * 0.55, 0, x + s / 2, y + s * 0.55, s * 0.7);
  gl.addColorStop(0, tc + '55'); gl.addColorStop(1, tc + '00');
  g.fillStyle = gl; g.fillRect(x, y, s, s);
  g.restore();
  g.lineWidth = 1.5; g.strokeStyle = tc + '66'; rr(g, x, y, s, s, s * 0.22); g.stroke();
  icon(key, x + s / 2, y + s / 2, s * 0.84, tier);
}
function iconBox(x, y, s, key, tier) {
  const g = G.ctx;
  g.fillStyle = 'rgba(255,255,255,0.07)'; rr(g, x, y, s, s, s * 0.25); g.fill();
  icon(key, x + s / 2, y + s / 2, s * 0.86, tier);
}
function slotBox(x, y, s, tc, dashed) {
  const g = G.ctx;
  g.fillStyle = C.deep; rr(g, x, y, s, s, 10); g.fill();
  g.save();
  if (dashed && g.setLineDash) g.setLineDash([4, 4]);
  g.lineWidth = 2; g.strokeStyle = tc; g.stroke();
  g.restore();
}
function chip(s, x, y, c) {
  const g = G.ctx, w = measure(s, 11, 700) + 12;
  g.globalAlpha = 0.16; g.fillStyle = c; rr(g, x, y, w, 17, 6); g.fill(); g.globalAlpha = 1;
  text(s, x + 6, y + 9, 11, c, 'left', 700);
}
function badge(s, x, y) {
  const g = G.ctx, w = measure(s, 10, 800) + 8;
  g.fillStyle = C.accent; rr(g, x, y, w, 15, 5); g.fill();
  text(s, x + w / 2, y + 8, 10, '#062019', 'center', 800);
}
function itemIcon(id, x, y, s) {
  const it = ITEMS[id], n = G.run.items[id];
  slotBox(x, y, s, TIER_COLORS[it.rarity - 1]);
  icon('i:' + id, x + s / 2, y + s / 2, s * 0.8);
  if (n > 1) {
    const g = G.ctx, t = String(n), w = measure(t, 10, 800) + 7;
    g.fillStyle = '#0d0918'; rr(g, x + s - w + 3, y + s - 12, w, 14, 5); g.fill();
    g.strokeStyle = C.line2; g.lineWidth = 1; g.stroke();
    text(t, x + s - w / 2 + 3, y + s - 5, 10, C.text, 'center', 800);
  }
}
function weaponIcon(w, x, y, s) {
  const d = WEAPONS[w.id], tc = TIER_COLORS[w.tier];
  slotBox(x, y, s, tc);
  icon('w:' + w.id, x + s / 2, y + s / 2 - s * 0.03, s * 0.8, w.tier);
  text(TIER_ROMAN[w.tier], x + s - 5, y + s - 7, Math.max(9, s * 0.2), tc, 'right', 800);
}
/* 一行行排开的标签（自动换行），返回占用高度；measureOnly 时只计算不绘制 */
function flowTokens(tokens, x, y, maxW, size, lineH, measureOnly) {
  const g = G.ctx;
  g.font = font(size, 600);
  let cx = x, lines = 1;
  for (const [s, c] of tokens) {
    const w = g.measureText(s).width;
    if (cx > x && cx + w > x + maxW) { cx = x; lines++; }
    if (!measureOnly) text(s, cx, y + (lines - 1) * lineH + lineH / 2, size, c, 'left', 600);
    cx += w + 12;
  }
  return tokens.length ? lines * lineH : 0;
}

/* ---------------- 提示 ---------------- */
export function toast(msg, ms = 2000) { UI.toast = { msg, t: ms / 1000 }; }
function drawToast(dt) {
  const tt = UI.toast;
  if (!tt) return;
  tt.t -= dt;
  if (tt.t <= 0) { UI.toast = null; return; }
  tt.age = (tt.age || 0) + dt;
  const g = G.ctx;
  const maxW = Math.min(320, G.VW - 48);
  const lines = wrap(tt.msg, maxW, 13, 600);
  const w = Math.max(...lines.map(s => measure(s, 13, 600))) + 32, h = lines.length * 18 + 20;
  const k = 1 - Math.pow(1 - Math.min(1, tt.age / 0.25), 3);
  const x = G.VW / 2 - w / 2, y = G.VH - G.safeBottom - 96 - h + (1 - k) * 16;
  g.globalAlpha = Math.min(1, tt.t * 4, k);
  g.fillStyle = 'rgba(0,0,0,0.5)'; rr(g, x, y + 3, w, h, 14); g.fill();
  const bg = g.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, 'rgba(46,34,84,0.97)'); bg.addColorStop(1, 'rgba(24,18,46,0.97)');
  g.fillStyle = bg; rr(g, x, y, w, h, 14); g.fill();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(160,140,230,0.55)'; g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.07)'; rr(g, x + 4, y + 3, w - 8, h * 0.4, 10); g.fill();
  lines.forEach((s, i) => text(s, G.VW / 2, y + 19 + i * 18, 13, '#f1ecff', 'center', 600));
  g.globalAlpha = 1;
}

/* ---------------- 流程 ---------------- */
export function toMenu() {
  G.state = 'menu';
  core.clearRun();
  core.makeDemoWorld();
  UI.screen = 'menu'; UI.modal = null;
}
function openCharSelect() {
  G.state = 'char';
  core.clearRun();
  if (!G.W || !G.W.demo) core.makeDemoWorld();
  UI.screen = 'char'; UI.modal = null;
}
function startGame(force) {
  if (!force && SaveGame.load()) { confirmBox('开始新的一局会覆盖现有存档，确定吗？', () => startGame(true)); return; }
  SaveGame.clear();
  Records.setPref(UI.selChar, UI.selDiff);
  core.newRun(UI.selChar, UI.selDiff);
  core.startWave();
}
function restartRun() {
  const run = G.run;
  SaveGame.clear();
  core.newRun(run.char.id, run.diffKey);
  core.startWave();
}
function showLevelUp() {
  G.state = 'levelup';
  UI.screen = 'levelup'; UI.modal = null;
  UI.lvT0 = UI.t;
  UI.lvChoices = shuffle(Object.keys(LEVELUP_POOL)).slice(0, 4).map(k => { const t = core.rollRarity(); return { k, t, v: LEVELUP_POOL[k][t] }; });
  autosave();
}
function pickLevel(i) {
  const run = G.run, c = UI.lvChoices[i];
  if (!c) return;
  run.bonus[c.k] = (run.bonus[c.k] || 0) + c.v;
  core.recomputeStats();
  run.pendingLevels--;
  Sfx.play('levelup', 0);
  if (run.pendingLevels > 0) showLevelUp(); else showShop();
}
function showShop() {
  const run = G.run;
  G.state = 'shop';
  UI.screen = 'shop'; UI.modal = null;
  if (run.crateLog.length) {
    toast('补给箱获得：' + run.crateLog.map(id => `「${ITEMS[id].name}」`).join(''), 3200);
    run.crateLog.length = 0;
  }
  autosave();
}
function nextWave() { G.run.wave++; core.startWave(); }
function toggleMute() { Sfx.toggle(); }
/* 一行两个按钮：音效开关 + 音乐开关 */
function soundButtons(prefix, x, y, w) {
  const bw = (w - 8) / 2;
  button(prefix + '-mute', x, y, bw, 44, Sfx.isMuted() ? '音效 关' : '音效 开', { icon: Sfx.isMuted() ? 'ui:mute' : 'ui:sound', size: 14 }, toggleMute);
  const mOn = Sfx.isMusicOn() && !Sfx.isMuted();
  button(prefix + '-music', x + bw + 8, y, bw, 44, Sfx.isMusicOn() ? '音乐 开' : '音乐 关', { icon: mOn ? 'ui:music' : 'ui:musicOff', size: 14, dim: Sfx.isMuted() },
    () => { Sfx.toggleMusic(); Sfx.play('click', 0); });
}
function confirmBox(msg, onYes) { UI.modal = { type: 'confirm', msg, onYes }; }

/* ---------------- 商店操作 ---------------- */
function buy(i) {
  const run = G.run, o = run.shop[i];
  if (!o || o.sold) return false;
  if (run.stardust < o.price) { Sfx.play('error', 0); toast('星屑不足'); return false; }
  if (o.kind === 'weapon') {
    if (run.weapons.length >= core.maxWeapons()) {
      const same = run.weapons.find(w => w.id === o.id && w.tier === o.tier && w.tier < 3);
      if (!same) { Sfx.play('error', 0); toast('武器栏已满：先出售旧武器，或购买同名同品质武器自动合成'); return false; }
      same.tier++;
      toast(`${WEAPONS[o.id].name} 合成为${TIER_NAMES[same.tier]}！`);
    } else run.weapons.push(core.makeWeapon(o.id, o.tier));
  } else {
    if (!core.canTakeItem(o.id)) { Sfx.play('error', 0); toast('该道具已达持有上限'); return false; }
    core.addItem(o.id);
  }
  run.stardust -= o.price;
  o.sold = true; o.locked = false;
  core.recomputeStats();          // 武器变化会影响套装加成
  Sfx.play('buy', 0);
  autosave();
  return true;
}
function reroll() {
  const run = G.run, p = core.rerollPrice();
  if (run.stardust < p) { Sfx.play('error', 0); toast('星屑不足'); return; }
  run.stardust -= p;
  run.rerolls++;
  core.rollShop();
  Sfx.play('click', 0);
  autosave();
}
function toggleLock(i) { const o = G.run.shop[i]; if (o && !o.sold) { o.locked = !o.locked; Sfx.play('click', 0); autosave(); } }
function combine(i) {
  if (!canCombine(i)) return;
  const run = G.run, w = run.weapons[i];
  const j = run.weapons.findIndex((o, k) => k !== i && o.id === w.id && o.tier === w.tier);
  run.weapons.splice(j, 1);
  w.tier++;
  core.recomputeStats();
  Sfx.play('levelup', 0);
  toast(`${WEAPONS[w.id].name} 合成为${TIER_NAMES[w.tier]}！`);
  UI.modal = { type: 'weapon', i: run.weapons.indexOf(w) };
  autosave();
}
function sell(i) {
  const run = G.run, w = run.weapons[i];
  if (!w) return;
  if (run.weapons.length <= 1) { Sfx.play('error', 0); toast('至少要保留一把武器'); return; }
  run.stardust += core.sellPrice(w);
  run.weapons.splice(i, 1);
  core.recomputeStats();
  UI.modal = null;
  Sfx.play('sell', 0);
  autosave();
}

/* 给模拟器 / 调试用 */
export const actions = { buy, reroll, nextWave, pickLevel, combine, sell, toMenu, startGame, restartRun };

/* =========================================================
 *  各个界面
 * ========================================================= */
function drawMenu() {
  const g = G.ctx, VW = G.VW, VH = G.VH, l = L();
  const grd = g.createLinearGradient(0, 0, 0, VH);
  grd.addColorStop(0, 'rgba(13,9,24,0.35)'); grd.addColorStop(0.55, 'rgba(13,9,24,0.6)'); grd.addColorStop(1, 'rgba(13,9,24,0.93)');
  g.fillStyle = grd; g.fillRect(0, 0, VW, VH);
  const cx = VW / 2;
  let y = Math.max(l.top + 50, VH * 0.22);
  const ts = Math.min(68, VW / 6.4);
  {
    const hr = ts * 3, hg = g.createRadialGradient(cx, y, 0, cx, y, hr);
    hg.addColorStop(0, 'rgba(86,240,210,0.16)'); hg.addColorStop(0.5, 'rgba(160,110,255,0.08)'); hg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = hg; g.fillRect(cx - hr, y - hr, hr * 2, hr * 2);
  }
  g.font = font(ts, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = 7; g.strokeStyle = '#1a0f33'; g.strokeText('星屑拾荒者', cx, y + 4);
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillText('星屑拾荒者', cx, y + 6);
  g.strokeText('星屑拾荒者', cx, y);
  const tg = g.createLinearGradient(0, y - ts / 2, 0, y + ts / 2);
  tg.addColorStop(0, '#ffffff'); tg.addColorStop(0.45, '#b8fff1'); tg.addColorStop(0.7, '#56f0d2'); tg.addColorStop(1, '#ff79b8');
  g.fillStyle = tg; g.fillText('星屑拾荒者', cx, y);
  y += ts * 0.78;
  {
    const sub = '荒 星 拾 荒  ·  虫 群 求 生', sw = measure(sub, 12, 700);
    const g = G.ctx;
    g.strokeStyle = 'rgba(157,147,194,0.45)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(cx - sw / 2 - 34, y); g.lineTo(cx - sw / 2 - 10, y); g.moveTo(cx + sw / 2 + 10, y); g.lineTo(cx + sw / 2 + 34, y); g.stroke();
    text(sub, cx, y, 12, '#b9b0dc', 'center', 700);
  }
  y += 32;
  const tagW = Math.min(l.LW - 20, 420);
  for (const sentence of ['一台小小的拾荒机器人，', '迫降在被虫群占领的荒星。', '收集星屑、武装自己，', '撑过 20 波攻势，击败星屑虫后。']) {
    for (const s of wrap(sentence, tagW, 14, 400)) { text(s, cx, y, 14, '#d9d2f5', 'center', 400); y += 21; }
  }
  y += 18;
  const bw = Math.min(280, l.LW), bx = cx - bw / 2;
  const saved = SaveGame.load();
  if (saved) {
    const ch = CHARACTERS.find(c => c.id === saved.char);
    button('m-resume', bx, y, bw, 52, `继续 · ${ch.name} 第 ${saved.wave + 1} 波`, { kind: 'primary', size: 17 }, () => { Sfx.play('click', 0); resumeSaved(); });
    y += 60;
    button('m-play', bx, y, bw, 44, '开始新游戏', { size: 16 }, () => { Sfx.play('click', 0); openCharSelect(); });
    y += 54;
  } else {
    button('m-play', bx, y, bw, 52, '开始游戏', { kind: 'primary', size: 18 }, () => { Sfx.play('click', 0); openCharSelect(); });
    y += 62;
  }
  const hw = (bw - 12) / 3;
  button('m-help', bx, y, hw, 44, '玩法说明', { size: 14 }, () => { UI.screen = 'help'; });
  button('m-unl', bx + hw + 6, y, hw, 44, '解锁图鉴', { size: 14 }, () => openUnlocks('menu'));
  button('m-set', bx + (hw + 6) * 2, y, hw, 44, '设置', { size: 14 }, () => { UI.settingsFrom = 'menu'; UI.screen = 'settings'; });
  y += 54;
  soundButtons('m', bx, y, bw);
  y += 62;
  const r = Records.load();
  const wins = Object.values(r.wins || {}).reduce((a, b) => a + b, 0);
  text(r.runs ? `已出征 ${r.runs} 次 · 通关 ${wins} 次` : '按住屏幕拖动来移动，武器会自动攻击', cx, y, 12, C.muted, 'center', 400);
  // 健康游戏忠告
  const hb = l.bottom - 6;
  // 底部空位：展示上次使用的角色（站在发光的小平台上，周围漂着星屑）
  const top = y + 24, bot = hb - 34;
  if (bot - top > 100) {
    const ch = CHARACTERS.find(c => c.id === (saved ? saved.char : UI.selChar)) || CHARACTERS[0];
    const k = Math.min(2.3, (bot - top) / 66), fy = bot - 10 * k, t = UI.t;
    const pg = g.createRadialGradient(cx, fy, 0, cx, fy, 46 * k);
    pg.addColorStop(0, 'rgba(86,240,210,0.28)'); pg.addColorStop(1, 'rgba(86,240,210,0)');
    g.fillStyle = pg; g.beginPath(); g.ellipse(cx, fy, 46 * k, 11 * k, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(86,240,210,0.5)'; g.lineWidth = 2;
    g.beginPath(); g.ellipse(cx, fy, 26 * k, 8 * k, 0, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 5; i++) {
      const a = t * 0.6 + i / 5 * Math.PI * 2, rx = 40 * k, ry = 12 * k;
      const gx = cx + Math.cos(a) * rx, gy = fy - 22 * k + Math.sin(a) * ry + Math.sin(t * 2 + i) * 3;
      g.globalAlpha = Math.sin(a) > 0 ? 1 : 0.55;
      drawGem(g, gx, gy, 5 + k * 1.2, Math.sin(t + i) * 0.3);
    }
    g.globalAlpha = 1;
    g.save(); g.translate(cx, fy - 17 * k); g.scale(k, k);
    drawRobot(g, ch, { face: 1, t });
    g.restore();
  }
  text('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', cx, hb - 16, 10.5, 'rgba(255,255,255,0.42)', 'center', 400);
  text('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', cx, hb, 10.5, 'rgba(255,255,255,0.42)', 'center', 400);
}

const DIFF_COLORS = { easy: '#7cffb2', normal: '#56f0d2', hard: '#ff6b81' };
function drawChar() {
  overlay(0.74);
  const l = L(), g = G.ctx, t = UI.t;
  let y = l.top;
  const rec = Records.load();
  const nUnl = CHARACTERS.filter(c => Records.isUnlocked(c.id, rec)).length;
  text('选择你的拾荒机', l.x0, y + 12, 20, C.text, 'left', 900);
  {                                                               // 解锁进度条
    const pw = Math.min(150, l.LW - 220), py = y + 33;
    text(`已解锁 ${nUnl}/${CHARACTERS.length}`, l.x0, py, 12, C.muted, 'left', 700);
    const bx = l.x0 + measure(`已解锁 ${nUnl}/${CHARACTERS.length}`, 12, 700) + 8;
    if (pw > 40) {
      g.fillStyle = C.deep; rr(g, bx, py - 4, pw, 8, 4); g.fill();
      g.fillStyle = C.accent; rr(g, bx, py - 4, Math.max(8, pw * nUnl / CHARACTERS.length), 8, 4); g.fill();
    }
  }
  button('c-unl', l.x0 + l.LW - 96, y, 96, 38, '解锁图鉴', { size: 13, icon: 'ui:unlock' }, () => openUnlocks('char'));
  y += 52;

  // 角色格子
  const n = CHARACTERS.length, cols = l.wide ? 12 : 8, gap = l.wide ? 8 : 6;
  const cw = (l.LW - gap * (cols - 1)) / cols, chh = Math.min(l.wide ? 100 : 80, cw * 1.75);
  const nameSize = Math.min(13, cw / 3.3);
  CHARACTERS.forEach((ch, i) => {
    const sel = ch.id === UI.selChar, locked = !Records.isUnlocked(ch.id, rec);
    const cx = l.x0 + (i % cols) * (cw + gap), cy = y + Math.floor(i / cols) * (chh + gap) - (sel ? 3 : 0);
    g.fillStyle = 'rgba(0,0,0,0.4)'; rr(g, cx, cy + 3 + (sel ? 3 : 0), cw, chh, 10); g.fill();
    const bg = g.createLinearGradient(0, cy, 0, cy + chh);
    bg.addColorStop(0, locked ? '#16112a' : '#251c42'); bg.addColorStop(1, locked ? '#120d22' : ch.color + (sel ? '66' : '33'));
    g.fillStyle = bg; rr(g, cx, cy, cw, chh, 10); g.fill();
    if (sel) { g.lineWidth = 5; g.strokeStyle = 'rgba(86,240,210,0.25)'; g.stroke(); }
    g.lineWidth = sel ? 2.5 : 1.5; g.strokeStyle = sel ? C.accent : locked ? '#2a2246' : C.line; rr(g, cx, cy, cw, chh, 10); g.stroke();
    const sc = Math.min(cw / 44, (chh - 22) / 54);
    g.save(); g.translate(cx + cw / 2, cy + 4 + 33 * sc); g.scale(sc, sc);
    if (locked) g.globalAlpha = 0.16;
    drawRobot(g, ch, { face: 1, t: sel && !locked ? t : 0, moving: sel && !locked, walkT: t * 9 });
    g.restore();
    if (locked) icon('ui:lock', cx + cw / 2, cy + 4 + 26 * sc, Math.min(22, cw * 0.42));
    text(ch.name, cx + cw / 2, cy + chh - 10, nameSize, locked ? '#6d6490' : sel ? '#ffffff' : C.text, 'center', 800);
    if (rec.wins && rec.wins[ch.id]) star(cx + cw - 8, cy + 8, 5.5);
    region('char' + i, cx, cy, cw, chh, () => { UI.selChar = ch.id; Sfx.play('click', 0); });
  });
  y += Math.ceil(n / cols) * (chh + gap) + 6;

  // 底部：按钮 + 难度（固定在下方），中间剩下的都给角色展示台
  const by = l.bottom - 50, dy = by - 70;
  const ch = CHARACTERS.find(c => c.id === UI.selChar) || CHARACTERS[0];
  const chLocked = !Records.isUnlocked(ch.id, rec);
  const dh = dy - 12 - y;
  if (dh >= 110) drawCharStage(l, y, dh, ch, chLocked, rec, t);
  drawDiffAndGo(l, dy, by, ch, chLocked);
}
function drawCharStage(l, y, dh, ch, chLocked, rec, t) {
  const g = G.ctx;
  panel(l.x0, y, l.LW, dh, { fill: 'rgba(26,20,48,0.88)', stroke: C.line, r: 14 });
  // 竖屏且空间够高：上下布局（上面展示台、下面信息）；否则左右布局
  const vert = !l.wide && dh >= 300;
  const sw = vert ? l.LW : Math.min(160, l.LW * 0.38), sh = vert ? Math.min(210, dh * 0.46) : dh;
  const scx = vert ? l.x0 + l.LW / 2 : l.x0 + sw / 2 + 4;
  const k = vert ? Math.max(1.8, Math.min(3.2, (sh - 34) / 56)) : Math.max(1.6, Math.min(3, (dh - 50) / 60, sw / 52));
  const fy = y + sh - (vert ? 28 : 26);
  g.save(); rr(g, l.x0, y, l.LW, dh, 14); g.clip();
  {
    const sg = g.createLinearGradient(0, y, 0, y + sh);                              // 展示台背景：角色主色
    sg.addColorStop(0, ch.color + '00'); sg.addColorStop(1, ch.color + '30');
    g.fillStyle = sg; g.fillRect(l.x0, y, sw + (vert ? 0 : 8), sh);
    if (!chLocked) rays(scx, fy - 26 * k, sh * 0.9, '255,255,255', t, 10, 0.07);
    const pg = g.createRadialGradient(scx, fy, 0, scx, fy, 44 * k);
    pg.addColorStop(0, ch.color + '70'); pg.addColorStop(1, ch.color + '00');
    g.fillStyle = pg; g.beginPath(); g.ellipse(scx, fy, 44 * k, 11 * k, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = ch.color + 'aa'; g.lineWidth = 2; g.beginPath(); g.ellipse(scx, fy, 24 * k, 6 * k, 0, 0, Math.PI * 2); g.stroke();
  }
  g.restore();
  g.save(); g.translate(scx, fy - 17 * k); g.scale(k, k);
  if (chLocked) g.globalAlpha = 0.2;
  drawRobot(g, ch, { face: 1, t, moving: !chLocked, walkT: t * 9 });
  g.restore();
  if (chLocked) icon('ui:lock', scx, fy - 30 * k, 40);

  // 信息
  const tx = vert ? l.x0 + 14 : l.x0 + sw + 16, tw = vert ? l.LW - 28 : l.LW - sw - 26;
  let ty = vert ? y + sh + 20 : y + 24;
  text(ch.name, tx, ty, 22, '#ffffff', 'left', 900);
  {
    const nw = measure(ch.name, 22, 900), tl = ch.title, w2 = measure(tl, 11, 800) + 12;
    g.fillStyle = ch.color + '40'; rr(g, tx + nw + 8, ty - 9, w2, 18, 6); g.fill();
    text(tl, tx + nw + 8 + w2 / 2, ty, 11, ch.color, 'center', 800);
  }
  ty += 20;
  if (chLocked) {
    const u = UNLOCK_BY_ID[ch.id], [a2, b2] = u.prog(rec);
    wrap(`解锁条件：${u.desc}（${Math.min(a2, b2)}/${b2}）`, tw, 12.5, 600).forEach(s2 => { text(s2, tx, ty + 9, 12.5, C.gold, 'left', 600); ty += 19; });
  }
  const tokens = [];
  Object.entries(ch.stats).forEach(([kk, v]) => tokens.push([fmtStat(kk, v), v > 0 ? C.pos : C.neg]));
  ch.notes.forEach(nt => tokens.push([nt, C.spec]));
  const fh = flowTokens(tokens, tx, ty, tw, 12.5, 19, false);
  ty += fh + 8;
  g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + tw, ty); g.stroke();
  ty += 8;
  const startW = ch.weapons || [ch.weapon];
  const row = (label, keys, txt, tier) => {                       // 一行：标签 + 图标 + 名字
    text(label, tx, ty + 14, 11, C.muted, 'left', 700);
    let ix = tx + 50;
    keys.slice(0, 3).forEach(kk => { iconBox(ix, ty, 28, kk, tier); ix += 32; });
    const lines = wrap(txt, tx + tw - ix - 4, 12, 600);
    lines.slice(0, 2).forEach((s2, j) => text(s2, ix + 2, ty + 14 + (j - (lines.length > 1 ? 0.5 : 0)) * 15, 12, C.text, 'left', 600));
    ty += 34;
  };
  row('初始武器', startW.map(id => 'w:' + id), WEAPONS[startW[0]].name + (startW.length > 1 ? ` ×${startW.length}` : ''), 0);
  if (ch.items) row('初始道具', ch.items.map(id => 'i:' + id), ch.items.map(id => ITEMS[id].name).join('、'));
  const rw = rewardsOf(ch.id);
  if (rw.length && ty + 34 < y + dh - 20) {
    const got = rw.every(id => Records.isUnlocked(id, rec));
    row('通关奖励', rw.filter(id => id.includes(':')).map(id => id), rw.map(unlockName).join('、') + (got ? '（已获得）' : ''));
  }
  const best = rec.best && rec.best[ch.id] ? `最佳 第 ${rec.best[ch.id]} 波` : '尚未挑战';
  const wins = rec.wins && rec.wins[ch.id] ? ` · 通关 ${rec.wins[ch.id]} 次` : '';
  const endl = rec.endless && rec.endless[ch.id] ? ` · 无尽 ${rec.endless[ch.id]} 波` : '';
  text(best + wins + endl, tx, Math.max(ty + 6, y + dh - 16), 11, C.muted, 'left', 400);

}
function drawDiffAndGo(l, dy, by, ch, chLocked) {
  const g = G.ctx;
  // 难度：分段选择器
  {
    const keys = Object.keys(DIFFICULTIES), sx = l.x0 + 46, swid = l.LW - 46, segw = swid / keys.length;
    text('难度', l.x0, dy + 18, 15, C.text, 'left', 800);
    g.fillStyle = C.deep; rr(g, sx, dy, swid, 36, 18); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = C.line; g.stroke();
    keys.forEach((kk, i) => {
      const on = kk === UI.selDiff, x = sx + i * segw, col = DIFF_COLORS[kk] || C.accent;
      if (on) {
        g.fillStyle = col + '30'; rr(g, x + 3, dy + 3, segw - 6, 30, 15); g.fill();
        g.lineWidth = 2; g.strokeStyle = col; g.stroke();
      }
      const lw = measure(DIFFICULTIES[kk].name, 14, 800);
      g.fillStyle = col; g.globalAlpha = on ? 1 : 0.45; g.beginPath(); g.arc(x + segw / 2 - lw / 2 - 8, dy + 18, 4, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1;
      text(DIFFICULTIES[kk].name, x + segw / 2 + 4, dy + 18.5, 14, on ? '#ffffff' : C.muted, 'center', 800);
      region('diff-' + kk, x, dy, segw, 36, () => { UI.selDiff = kk; Sfx.play('click', 0); });
    });
    text(DIFFICULTIES[UI.selDiff].desc, sx + 6, dy + 52, 12, C.muted, 'left', 400);
  }

  button('c-back', l.x0, by, 96, 46, '返回', {}, () => toMenu());
  if (chLocked) button('c-go', l.x0 + 106, by, l.LW - 106, 46, '尚未解锁 · 查看指引', { size: 15, dim: true, icon: 'ui:lock' }, () => { Sfx.play('click', 0); openUnlocks('char'); });
  else button('c-go', l.x0 + 106, by, l.LW - 106, 46, `出发 · ${ch.name}`, { kind: 'primary', size: 17 }, () => startGame());
}
/* 金色小星星（通关标记） */
function star(x, y, r) {
  const g = G.ctx;
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  g.closePath(); g.fillStyle = C.gold; g.fill(); g.lineWidth = 1.2; g.strokeStyle = '#5a3a00'; g.stroke();
}

/* ---------------- 解锁图鉴：全部解锁条件 + 进度 ---------------- */
function openUnlocks(from) { UI.unlFrom = from; UI.unlTab = UI.unlTab || 'c'; UI.unlPage = 0; UI.screen = 'unlocks'; Sfx.play('click', 0); }
function drawUnlocks() {
  overlay(0.9);
  const l = L(), g = G.ctx, rec = Records.load(), t = UI.t;
  const pw = Math.min(l.LW, 560), px = l.cx - pw / 2;
  let y = l.top;
  // 标题 + 总进度
  const total = UNLOCKS.length, gotAll = UNLOCKS.filter(u => Records.isUnlocked(u.id, rec)).length;
  text('解锁图鉴', px, y + 14, 22, C.text, 'left', 900);
  {
    const bw = Math.min(150, pw - 150), bx = px + pw - bw;
    text(`总进度 ${Math.round(gotAll / total * 100)}%`, px + pw, y + 6, 11, C.muted, 'right', 700);
    g.fillStyle = C.deep; rr(g, bx, y + 16, bw, 9, 4.5); g.fill();
    const gr = g.createLinearGradient(bx, 0, bx + bw, 0);
    gr.addColorStop(0, '#56f0d2'); gr.addColorStop(1, '#ffd166');
    g.fillStyle = gr; rr(g, bx, y + 16, Math.max(9, bw * gotAll / total), 9, 4.5); g.fill();
  }
  y += 40;
  // 页签：分段选择器（带数量）
  const isC = u => !u.id.includes(':');
  const tabs = [['c', '角色', UNLOCKS.filter(isC)], ['g', '强力装备', UNLOCKS.filter(u => !isC(u))]];
  {
    const tw = pw / 2;
    g.fillStyle = C.deep; rr(g, px, y, pw, 38, 19); g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.line; g.stroke();
    tabs.forEach(([k, name, list], i) => {
      const on = UI.unlTab === k, x = px + i * tw;
      const n = k === 'c' ? CHARACTERS.filter(c => Records.isUnlocked(c.id, rec)).length : list.filter(u => Records.isUnlocked(u.id, rec)).length;
      const m = k === 'c' ? CHARACTERS.length : list.length;
      if (on) { g.fillStyle = 'rgba(86,240,210,0.18)'; rr(g, x + 3, y + 3, tw - 6, 32, 16); g.fill(); g.lineWidth = 2; g.strokeStyle = C.accent; g.stroke(); }
      const lab = `${name}`, cnt = ` ${n}/${m}`, w1 = measure(lab, 14, 800), w2 = measure(cnt, 11, 700);
      text(lab, x + tw / 2 - (w1 + w2) / 2, y + 19.5, 14, on ? '#ffffff' : C.muted, 'left', 800);
      text(cnt, x + tw / 2 - (w1 + w2) / 2 + w1, y + 20, 11, on ? C.accent : C.muted, 'left', 700);
      region('u-t' + k, x, y, tw, 38, () => { if (UI.unlTab !== k) { UI.unlTab = k; UI.unlPage = 0; Sfx.play('click', 0); } });
    });
  }
  y += 48;
  const all = UI.unlTab === 'c' ? tabs[0][2] : tabs[1][2];
  if (UI.unlTab === 'g') {
    for (const s2 of wrap('强力装备解锁后才会出现在商店里；它们都很强，但各有明显代价，需要围绕它搭配构筑。', pw, 12, 400)) { text(s2, px, y + 6, 12, C.muted, 'left', 400); y += 17; }
    y += 6;
  }
  const rowH = 64, footer = 62;
  const per = Math.max(1, Math.floor((l.bottom - footer - y) / (rowH + 7)));
  const pages = Math.ceil(all.length / per);
  UI.unlPage = clamp(UI.unlPage || 0, 0, pages - 1);
  const list = all.slice(UI.unlPage * per, UI.unlPage * per + per);
  for (const u of list) {
    const done = Records.isUnlocked(u.id, rec);
    const [a, b] = u.prog(rec), pf = done ? 1 : clamp(a / b, 0, 1), near = !done && pf >= 0.5;
    const isGear = u.id.includes(':');
    const ch = isGear ? null : CHARACTERS.find(c => c.id === u.id);
    const tierCol = isGear ? TIER_COLORS[u.id.startsWith('w:') ? 3 : ((ITEMS[u.id.slice(2)] || {}).rarity || 4) - 1] : ch.color;
    // 卡片
    g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, px, y + 3, pw, rowH, 12); g.fill();
    const bg = g.createLinearGradient(px, 0, px + pw, 0);
    bg.addColorStop(0, done ? tierCol + '30' : '#1a1430'); bg.addColorStop(0.45, done ? '#221a3e' : '#18122c'); bg.addColorStop(1, done ? '#221a3e' : '#18122c');
    g.fillStyle = bg; rr(g, px, y, pw, rowH, 12); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = done ? tierCol + '88' : near ? 'rgba(255,209,102,0.5)' : C.line; g.stroke();
    // 图标底板
    const ib = 48, ixb = px + 9, iyb = y + (rowH - ib) / 2, ix = ixb + ib / 2, iy = iyb + ib / 2;
    g.fillStyle = 'rgba(8,5,18,0.6)'; rr(g, ixb, iyb, ib, ib, 11); g.fill();
    if (done) {
      g.save(); rr(g, ixb, iyb, ib, ib, 11); g.clip();
      const gl = g.createRadialGradient(ix, iy + 6, 0, ix, iy + 6, ib * 0.7);
      gl.addColorStop(0, tierCol + '66'); gl.addColorStop(1, tierCol + '00');
      g.fillStyle = gl; g.fillRect(ixb, iyb, ib, ib); g.restore();
    }
    if (isGear) { g.globalAlpha = done ? 1 : 0.35; icon(u.id, ix, iy, 38); g.globalAlpha = 1; }
    else {
      g.save(); rr(g, ixb, iyb, ib, ib, 11); g.clip();
      g.translate(ix, iy + 3); g.scale(0.82, 0.82); if (!done) g.globalAlpha = 0.28;
      drawRobot(g, ch, { face: 1, t: done ? t : 0 });
      g.restore();
    }
    if (!done) icon('ui:lock', ix + 15, iy + 15, 16);
    // 文字
    const tx = ixb + ib + 12, bw2 = px + pw - 14 - tx;
    const nm = unlockName(u.id), tag = u.id.startsWith('w:') ? '武器' : u.id.startsWith('i:') ? '道具' : ch.title;
    text(nm, tx, y + 17, 15, done ? '#ffffff' : '#cfc8e8', 'left', 800);
    {
      const nw = measure(nm, 15, 800), w2 = measure(tag, 10, 800) + 10;
      g.fillStyle = tierCol + (done ? '40' : '22'); rr(g, tx + nw + 6, y + 9, w2, 16, 5); g.fill();
      text(tag, tx + nw + 6 + w2 / 2, y + 17.5, 10, done ? readable(tierCol) : '#8d84b0', 'center', 800);
    }
    if (done) {                                                   // 绿色对勾
      const cx = px + pw - 22, cy = y + 18;
      g.fillStyle = '#2bd47f'; g.beginPath(); g.arc(cx, cy, 9, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#06301a'; g.lineWidth = 2.4; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); g.moveTo(cx - 4, cy); g.lineTo(cx - 1, cy + 3.5); g.lineTo(cx + 4.5, cy - 3.5); g.stroke();
    } else text(near ? `快了！${Math.min(a, b)}/${b}` : `${Math.min(a, b)} / ${b}`, px + pw - 14, y + 17, 12, near ? C.gold : C.muted, 'right', 800);
    segLine([[u.desc, done ? C.muted : '#a59cc8']], tx, y + 37, 12, bw2, 400);
    g.fillStyle = 'rgba(255,255,255,0.07)'; rr(g, tx, y + 49, bw2, 7, 3.5); g.fill();
    if (pf > 0) {
      const pg = g.createLinearGradient(tx, 0, tx + bw2, 0);
      if (done) { pg.addColorStop(0, '#2bd47f'); pg.addColorStop(1, '#7cffb2'); } else { pg.addColorStop(0, near ? '#ff9b3d' : '#8a6cff'); pg.addColorStop(1, near ? '#ffd166' : '#b38bff'); }
      g.fillStyle = pg; rr(g, tx, y + 49, Math.max(7, bw2 * pf), 7, 3.5); g.fill();
    }
    if (isGear) region('u-r-' + u.id, px, y, pw, rowH, () => { UI.modal = { type: 'view', id: u.id }; });
    y += rowH + 7;
  }
  const by = l.bottom - 48;
  if (pages > 1) {
    button('u-prev', px, by, 52, 44, '‹', { size: 20, dim: UI.unlPage === 0 }, () => { if (UI.unlPage > 0) UI.unlPage--; });
    for (let i = 0; i < pages; i++) {                             // 翻页圆点
      g.fillStyle = i === UI.unlPage ? C.accent : C.line2;
      g.beginPath(); g.arc(px + 80 + i * 14 - (pages - 1) * 7 + 14, by + 20, i === UI.unlPage ? 4.5 : 3.5, 0, Math.PI * 2); g.fill();
    }
    button('u-next', px + 120, by, 52, 44, '›', { size: 20, dim: UI.unlPage >= pages - 1 }, () => { if (UI.unlPage < pages - 1) UI.unlPage++; });
  }
  const bx = pages > 1 ? px + 184 : px;
  button('u-back', bx, by, px + pw - bx, 44, '返回', { kind: 'primary', size: 16 }, () => { UI.screen = UI.unlFrom || 'menu'; });
}

const HELP = [
  ['移动', '手指按住屏幕任意位置拖动（电脑上用 WASD / 方向键）'],
  ['攻击', '全自动，每把武器各自瞄准射程内最近的敌人'],
  ['波次', '撑到倒计时结束即过关，共 20 波；第 5 / 10 / 15 / 18 波有精英（5 种精英随机出现），第 20 波要击败星屑虫后'],
  ['新敌人', '自爆虫靠近会闪烁后爆炸；狙击虫亮红色激光时快躲开；钻地虫在地下打不到，会从脚边钻出'],
  ['无尽', '通关后可以带着当前构筑继续挑战无尽模式，每 5 波出精英，每 10 波轮流出现三个首领'],
  ['解锁', '共 24 个角色，一半需要解锁；强力武器 / 道具要用指定角色通关才会出现在商店。标题页的「解锁图鉴」里能看到全部条件和进度'],
  ['回复塔', '难度较高时可以买回复塔：每波开始在身边部署，会不断向你发射治疗弹回血'],
  ['星屑', '敌人掉落，既是货币也是经验，靠近会自动吸取；波次结束时地上的星屑自动收回'],
  ['升级', '每波结束后结算，每升一级选一项属性强化'],
  ['商店', '买武器（最多 6 把）和道具；锁定的商品刷新时保留；点卡片看完整说明'],
  ['合成', '两把同名同品质的武器可以合成为更高品质'],
  ['套装', '武器带有工具 / 能量 / 重击 / 精准标签，同标签武器越多加成越高；商店里点武器栏右上角的标签查看'],
  ['存档', '每次进入商店自动存档，游戏被关掉后可以在标题页继续'],
  ['回复', '每波开始时生命回满；绿色电池回血，补给箱随机给一件道具'],
];
/* ---------------- 设置页 ---------------- */
/* 颜色太暗时换成浅色，保证在深色底上看得清 */
function readable(hex) {
  const n = parseInt(hex.slice(1, 7), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b < 110 ? C.soft : hex;
}
/* 拨动开关：右对齐到 rx，垂直居中 cy；动画位置记在 UI.sw[key] */
function switchCtl(key, on, rx, cy, onTap) {
  const g = G.ctx, w = 52, h = 28, x = rx - w, y = cy - h / 2;
  UI.sw = UI.sw || {};
  const p0 = UI.sw[key] == null ? (on ? 1 : 0) : UI.sw[key];
  const p = UI.sw[key] = p0 + ((on ? 1 : 0) - p0) * 0.3;
  g.fillStyle = 'rgba(0,0,0,0.35)'; rr(g, x, y + 2, w, h, h / 2); g.fill();
  g.fillStyle = p > 0.5 ? '#2cc9ac' : '#2a2246'; rr(g, x, y, w, h, h / 2); g.fill();
  g.globalAlpha = p; g.fillStyle = '#56f0d2'; rr(g, x, y, w, h, h / 2); g.fill(); g.globalAlpha = 1;
  g.lineWidth = 1.5; g.strokeStyle = p > 0.5 ? '#a8fff0' : C.line2; rr(g, x, y, w, h, h / 2); g.stroke();
  const kx = x + h / 2 + p * (w - h);
  g.fillStyle = 'rgba(0,0,0,0.3)'; g.beginPath(); g.arc(kx, cy + 2, h / 2 - 3, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#ffffff'; g.beginPath(); g.arc(kx, cy, h / 2 - 3, 0, Math.PI * 2); g.fill();
  region(key, x - 6, y - 8, w + 12, h + 16, onTap);
}
/* 设置项的小图标（画在 r 半径的圆形底板里） */
function settingGlyph(kind, x, y, col) {
  const g = G.ctx;
  g.fillStyle = col + '2a'; g.beginPath(); g.arc(x, y, 16, 0, Math.PI * 2); g.fill();
  g.strokeStyle = col; g.fillStyle = col; g.lineWidth = 2; g.lineCap = 'round'; g.lineJoin = 'round';
  if (kind === 'sfx') icon('ui:sound', x, y, 20);
  else if (kind === 'music') icon('ui:music', x, y, 20);
  else if (kind === 'vib') {
    rr(g, x - 5, y - 8, 10, 16, 2.5); g.stroke();
    g.beginPath(); g.moveTo(x - 9, y - 4); g.lineTo(x - 11, y); g.lineTo(x - 9, y + 4); g.moveTo(x + 9, y - 4); g.lineTo(x + 11, y); g.lineTo(x + 9, y + 4); g.stroke();
  } else if (kind === 'dmg') {
    g.font = font(13, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3; g.strokeStyle = '#150b22'; g.strokeText('99', x, y + 1); g.fillText('99', x, y + 1);
  } else if (kind === 'quality') {
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, q = i % 2 ? 3.5 : 9; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill();
  } else if (kind === 'tut') {
    g.beginPath(); g.arc(x, y, 8, 0, Math.PI * 2); g.stroke();
    g.font = font(11, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('?', x, y + 0.5);
  }
}
function drawSettings() {
  overlay(0.88);
  const l = L(), S = G.settings, g = G.ctx;
  const pw = Math.min(l.LW, 440), px = l.cx - pw / 2;
  const rowH = 58;
  const groups = [
    ['声音', [
      ['sfx', '#56f0d2', '音效', '打击、拾取等声音', 'switch', !Sfx.isMuted(), () => Sfx.toggle()],
      ['music', '#b38bff', '背景音乐', '菜单 / 战斗 / 首领战音乐', 'switch', Sfx.isMusicOn(), () => Sfx.toggleMusic()],
    ]],
    ['游戏', [
      ['vib', '#ffd166', '震动', '受伤时手机轻微震动', 'switch', S.vibrate, () => setSetting('vibrate', !S.vibrate)],
      ['dmg', '#ff8fa3', '伤害数字', '关掉后画面更干净', 'switch', S.dmgNums, () => setSetting('dmgNums', !S.dmgNums)],
    ]],
    ['画面', [
      ['quality', '#7cc8ff', '画质', S.quality === 'auto' ? '掉帧时自动降低特效' : S.quality === 'high' ? '始终开启全部特效' : '关闭光影等特效，更省电', 'quality'],
    ]],
  ];
  const contentH = 44 + groups.reduce((a, [, rows]) => a + 26 + rows.length * rowH + 12, 0) + 52;
  let y = Math.max(l.top + 10, Math.min(l.bottom - 60 - contentH, (l.top + l.bottom - 60) / 2 - contentH / 2));
  text('设置', px, y + 14, 22, C.text, 'left', 900);
  y += 44;
  for (const [title, rows] of groups) {
    text(title, px + 4, y + 9, 12, C.muted, 'left', 800);
    y += 22;
    const gh = rows.length * rowH;
    g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, px, y + 3, pw, gh, 14); g.fill();
    panel(px, y, pw, gh, { fill: '#1f1838', stroke: C.line, r: 14 });
    rows.forEach(([kind, col, label, sub, ctl, on, onTap], i) => {
      const ry = y + i * rowH, cy = ry + rowH / 2;
      if (i > 0) { g.strokeStyle = C.line; g.lineWidth = 1; g.beginPath(); g.moveTo(px + 56, ry); g.lineTo(px + pw - 12, ry); g.stroke(); }
      settingGlyph(kind, px + 30, cy, col);
      text(label, px + 56, cy - 8, 15, C.text, 'left', 800);
      text(sub, px + 56, cy + 11, 11, C.muted, 'left', 400);
      if (ctl === 'switch') switchCtl('st-' + kind, on, px + pw - 14, cy, () => { onTap(); Sfx.play('click', 0); });
      else {                                                        // 画质：分段选择器
        const opts = [['auto', '自动'], ['high', '高'], ['low', '低']], sw = 138, sx = px + pw - 14 - sw, segw = sw / 3;
        g.fillStyle = C.deep; rr(g, sx, cy - 15, sw, 30, 15); g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.line; g.stroke();
        opts.forEach(([k, name], j) => {
          const onq = S.quality === k, x = sx + j * segw;
          if (onq) { g.fillStyle = col + '33'; rr(g, x + 2, cy - 13, segw - 4, 26, 13); g.fill(); g.lineWidth = 1.5; g.strokeStyle = col; g.stroke(); }
          text(name, x + segw / 2, cy + 0.5, 13, onq ? '#ffffff' : C.muted, 'center', 800);
          region('st-q-' + k, x, cy - 15, segw, 30, () => { setSetting('quality', k); Sfx.play('click', 0); });
        });
      }
    });
    y += gh + 12;
  }
  button('st-tut', px, y, pw, 42, '下一局重新显示新手引导', { size: 13, draw: (x, yy, w, h) => settingGlyph('tut', x + 26, yy + h / 2, '#9d93c2') },
    () => { setSetting('tutorialDone', false); toast('下一局开始时会再显示一次引导'); });
  button('st-back', px, l.bottom - 50, pw, 46, '返回', { kind: 'primary', size: 16 }, () => { UI.screen = UI.settingsFrom || 'menu'; });
}

/* ---------------- 新手引导：第一局第 1 波，屏幕下方依次提示 ---------------- */
const TUT_STEPS = [
  { title: '移动', col: '#56f0d2', text: '按住屏幕任意位置拖动来移动（电脑上用 WASD）', done: tu => tu.moved > 1.2 || tu.t > 7, dur: 0 },
  { title: '自动攻击', col: '#ff8fa3', text: '武器会自动攻击射程内最近的敌人，你只管走位', done: tu => tu.t > 4.5, dur: 4.5 },
  { title: '收集星屑', col: '#8affe0', text: '敌人掉落青色星屑，靠近自动吸取，既是金币也是经验', done: tu => tu.t > 5, dur: 5 },
  { title: '撑过倒计时', col: '#ffd166', text: '撑到右上角的倒计时归零，这一波就过关了', done: () => false, dur: 0 },
];
const easeOut = k => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
/* 指向目标的弹跳箭头：(tx, ty) 是箭头尖，ang 是箭头来的方向 */
function tutArrow(tx, ty, ang, col, t) {
  const g = G.ctx, bob = 6 + Math.sin(t * 7) * 5;
  g.save(); g.translate(tx + Math.cos(ang) * bob, ty + Math.sin(ang) * bob); g.rotate(ang + Math.PI);
  g.beginPath(); g.moveTo(0, 0); g.lineTo(-16, -13); g.lineTo(-16, -6); g.lineTo(-34, -6); g.lineTo(-34, 6); g.lineTo(-16, 6); g.lineTo(-16, 13); g.closePath();
  g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#1a0f33'; g.stroke();
  g.fillStyle = col; g.fill();
  g.restore();
}
function tutPulse(x, y, r, col, t) {
  const g = G.ctx, ph = (t * 1.2) % 1;
  g.lineWidth = 3; g.strokeStyle = col;
  g.globalAlpha = 0.9 * (1 - ph); g.beginPath(); g.arc(x, y, r + ph * 14, 0, Math.PI * 2); g.stroke();
  g.globalAlpha = 0.8; g.setLineDash([6, 5]); g.lineDashOffset = -t * 20;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); g.setLineDash([]);
  g.globalAlpha = 1;
}
/* 卡片左侧的小动画 */
function tutGlyph(step, cx, cy, col, t) {
  const g = G.ctx;
  if (step === 0) {                                               // 小摇杆来回推
    g.lineWidth = 2.5; g.strokeStyle = col + 'aa'; g.beginPath(); g.arc(cx, cy, 15, 0, Math.PI * 2); g.stroke();
    const a = t * 2.4, kx = cx + Math.cos(a) * 8, ky = cy + Math.sin(a) * 8;
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(kx, ky, 7, 0, Math.PI * 2); g.fill();
  } else if (step === 1) {                                        // 旋转准星
    g.save(); g.translate(cx, cy); g.rotate(t * 1.5);
    g.lineWidth = 2.5; g.strokeStyle = col; g.beginPath(); g.arc(0, 0, 12, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < 4; i++) { g.rotate(Math.PI / 2); g.beginPath(); g.moveTo(8, 0); g.lineTo(18, 0); g.stroke(); }
    g.restore();
    g.fillStyle = col; g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
  } else if (step === 2) {
    drawGem(g, cx, cy + Math.sin(t * 3) * 3, 14, Math.sin(t * 2) * 0.25);
  } else {                                                        // 倒计时圆环
    const f = 1 - (t * 0.25) % 1;
    g.lineWidth = 4; g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(cx, cy, 14, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = col; g.lineCap = 'round'; g.beginPath(); g.arc(cx, cy, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * f); g.stroke(); g.lineCap = 'butt';
    text(String(Math.ceil(f * 9)), cx, cy + 1, 13, '#ffffff', 'center', 900);
  }
}
function drawTutorial(dt) {
  const S = G.settings;
  if (S.tutorialDone || G.state !== 'playing' || UI.screen || !G.run || G.run.wave !== 1 || !G.W || G.W.ending) return;
  const tu = UI.tut || (UI.tut = { step: 0, t: 0, moved: 0 });
  tu.t += dt;
  if (G.W.player.moving) tu.moved += dt;
  const st0 = TUT_STEPS[tu.step];
  if (st0.done(tu) && tu.step < TUT_STEPS.length - 1) { tu.step++; tu.t = 0; }
  const st = TUT_STEPS[tu.step], col = st.col, t = UI.t, g = G.ctx, VW = G.VW, VH = G.VH;
  const enter = easeOut(tu.t / 0.35);

  // ---------- 场景里的指引 ----------
  g.globalAlpha = enter;
  if (tu.step === 0 && !G.joy.active) {                           // 虚拟摇杆演示
    const jx = VW / 2, jy = Math.max(VH * 0.56, VH - G.safeBottom - 340), a = Math.sin(t * 2.2) * 1.2;
    g.fillStyle = 'rgba(12,8,26,0.45)'; g.beginPath(); g.arc(jx, jy, 46, 0, Math.PI * 2); g.fill();
    g.lineWidth = 2.5; g.strokeStyle = 'rgba(160,140,230,0.7)'; g.stroke();
    const kx = jx + Math.sin(a) * 28, ky = jy - Math.cos(a) * 10 + 10;
    g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.arc(kx, ky, 18, 0, Math.PI * 2); g.fill();
    // 手指：圆头 + 手掌
    g.fillStyle = '#fff1e0'; g.strokeStyle = '#1a0f33'; g.lineWidth = 2.5;
    rr(g, kx - 7, ky + 2, 14, 30, 7); g.fill(); g.stroke();
    rr(g, kx - 13, ky + 20, 26, 22, 9); g.fill(); g.stroke();
    text('按住拖动', jx, jy + 66, 14, '#ffffff', 'center', 900);
  } else if (tu.step === 1) {                                     // 角色周围的攻击范围
    const p = G.W.player, Z = G.ZOOM;
    tutPulse((p.x - G.cam.x) * Z + VW / 2, (p.y - G.cam.y) * Z + VH / 2, 70 * Z + 18, col, t);
  } else if (tu.step === 2 && G.hudAnchor && G.hudAnchor.dust) {
    const d = G.hudAnchor.dust;
    tutPulse(d.x, d.y, 15, col, t);
    tutArrow(d.x + 6, d.y + 20, Math.PI * 0.42, col, t);
  } else if (tu.step === 3 && G.hudAnchor && G.hudAnchor.ring) {
    const r = G.hudAnchor.ring;
    tutPulse(r.x, r.y, r.r + 5, col, t);
    tutArrow(r.x - r.r - 10, r.y, Math.PI, col, t);
  }
  g.globalAlpha = 1;

  // ---------- 底部引导卡片 ----------
  const l = L(), w = Math.min(l.LW - 8, 360), x = l.cx - w / 2;
  const tw = w - 92;
  const lines = wrap(st.text, tw, 13, 600);
  const h = Math.max(78, 46 + lines.length * 18 + 14);
  const y = VH - G.safeBottom - 150 - h + (1 - enter) * 24;
  g.globalAlpha = enter;
  g.fillStyle = 'rgba(0,0,0,0.5)'; rr(g, x, y + 4, w, h, 16); g.fill();
  const bg = g.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, 'rgba(40,30,74,0.97)'); bg.addColorStop(1, 'rgba(22,16,42,0.97)');
  g.fillStyle = bg; rr(g, x, y, w, h, 16); g.fill();
  g.lineWidth = 2; g.strokeStyle = col + 'aa'; g.stroke();
  // 图标块
  const ix = x + 12, iy = y + 12, is = 52;
  const ig = g.createLinearGradient(0, iy, 0, iy + is);
  ig.addColorStop(0, col + '40'); ig.addColorStop(1, col + '14');
  g.fillStyle = ig; rr(g, ix, iy, is, is, 12); g.fill();
  g.lineWidth = 1.5; g.strokeStyle = col + '66'; g.stroke();
  tutGlyph(tu.step, ix + is / 2, iy + is / 2, col, t);
  // 标题行：第 N 步 · 标题
  const tx = ix + is + 12;
  text(`${tu.step + 1}/${TUT_STEPS.length}`, tx, y + 22, 11, col, 'left', 900);
  text(st.title, tx + 28, y + 22, 16, '#ffffff', 'left', 900);
  lines.forEach((s2, i) => text(s2, tx, y + 46 + i * 18, 13, '#d9d2f5', 'left', 600));
  // 步骤点
  for (let i = 0; i < TUT_STEPS.length; i++) {
    const dx = x + w / 2 - (TUT_STEPS.length - 1) * 8 + i * 16, dy = y + h + 12;
    g.fillStyle = i === tu.step ? col : i < tu.step ? col + '88' : 'rgba(255,255,255,0.22)';
    if (i === tu.step) { rr(g, dx - 7, dy - 3, 14, 6, 3); g.fill(); } else { g.beginPath(); g.arc(dx, dy, 3, 0, Math.PI * 2); g.fill(); }
  }
  // 自动前进的步骤：卡片底部进度
  if (st.dur) {
    const f = clamp(tu.t / st.dur, 0, 1);
    g.save(); rr(g, x, y, w, h, 16); g.clip();
    g.fillStyle = col + 'cc'; g.fillRect(x, y + h - 3, w * f, 3);
    g.restore();
  }
  // 跳过
  const sw = 46, sx = x + w - sw - 8, sy = y + 8, pr = isPressed('tut-skip');
  g.fillStyle = pr ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.08)'; rr(g, sx, sy, sw, 22, 11); g.fill();
  text('跳过', sx + sw / 2, sy + 11.5, 11, '#b9b0dc', 'center', 800);
  region('tut-skip', sx - 6, sy - 6, sw + 12, 34, () => { setSetting('tutorialDone', true); UI.tut = null; toast('已跳过新手引导，可以在设置里重新打开', 2200); });
  g.globalAlpha = 1;
}

/* 玩法说明分组：[页签名, 主题色, [条目名, 图标]...]；条目文字取自 HELP */
const HELP_TABS = [
  ['操作', '#56f0d2', [['移动', 's:speed'], ['攻击', 's:dmgPct'], ['星屑', 'gem'], ['回复', 's:regen']]],
  ['成长', '#ffd166', [['升级', 't:↑'], ['商店', 'i:toolbox'], ['合成', 't:合'], ['套装', 't:套']]],
  ['关卡', '#ff8fa3', [['波次', 't:20'], ['新敌人', 's:armor'], ['无尽', 't:∞'], ['回复塔', 'i:healtower']]],
  ['其他', '#b38bff', [['解锁', 'ui:unlock'], ['存档', 't:存']]],
];
const HELP_TEXT = Object.fromEntries(HELP);
function drawHelpScene(tab, x, y, w, h, col) {
  const g = G.ctx, t = UI.t, cx = x + w / 2, fy = y + h - 30;
  g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, x, y + 3, w, h, 14); g.fill();
  const bg = g.createLinearGradient(0, y, 0, y + h);
  bg.addColorStop(0, '#1a1430'); bg.addColorStop(1, col + '30');
  g.fillStyle = bg; rr(g, x, y, w, h, 14); g.fill();
  g.lineWidth = 1.5; g.strokeStyle = C.line; g.stroke();
  g.save(); rr(g, x, y, w, h, 14); g.clip();
  const pg = g.createRadialGradient(cx, fy, 0, cx, fy, w * 0.45);
  pg.addColorStop(0, col + '40'); pg.addColorStop(1, col + '00');
  g.fillStyle = pg; g.beginPath(); g.ellipse(cx, fy, w * 0.45, 22, 0, 0, Math.PI * 2); g.fill();
  const k = Math.min(2.2, (h - 50) / 60);
  if (tab === 0) {                                                // 操作：角色在走，星屑绕圈
    const ch = CHARACTERS.find(c => c.id === UI.selChar) || CHARACTERS[0];
    for (let i = 0; i < 6; i++) {
      const a = t * 0.8 + i / 6 * Math.PI * 2, gx = cx + Math.cos(a) * 34 * k, gy = fy - 20 * k + Math.sin(a) * 9 * k;
      if (Math.sin(a) < 0) drawGem(g, gx, gy, 4 + k * 1.5, Math.sin(t + i) * 0.3);
    }
    g.save(); g.translate(cx, fy - 17 * k); g.scale(k, k); drawRobot(g, ch, { face: 1, t, moving: true, walkT: t * 9 }); g.restore();
    for (let i = 0; i < 6; i++) {
      const a = t * 0.8 + i / 6 * Math.PI * 2, gx = cx + Math.cos(a) * 34 * k, gy = fy - 20 * k + Math.sin(a) * 9 * k;
      if (Math.sin(a) >= 0) drawGem(g, gx, gy, 4 + k * 1.5, Math.sin(t + i) * 0.3);
    }
  } else if (tab === 1) {                                         // 成长：同一把武器的 4 个品阶
    const n = 4, step = Math.min(78, (w - 30) / n), s2 = step * 0.78, x0 = cx - step * (n - 1) / 2;
    for (let i = 0; i < n; i++) {
      const ix = x0 + i * step, iy = y + h / 2 - 8 + Math.sin(t * 2 + i) * 3, tc = TIER_COLORS[i];
      const gl = g.createRadialGradient(ix, iy, 0, ix, iy, s2 * 0.7);
      gl.addColorStop(0, tc + '55'); gl.addColorStop(1, tc + '00');
      g.fillStyle = gl; g.fillRect(ix - s2, iy - s2, s2 * 2, s2 * 2);
      icon('w:shotgun', ix, iy, s2 * 0.9, i);
      text(TIER_ROMAN[i] + ' ' + TIER_NAMES[i], ix, iy + s2 * 0.62, 11, tc, 'center', 800);
      if (i < n - 1) text('›', ix + step / 2, iy, 18, C.muted, 'center', 900);
    }
  } else if (tab === 2) {                                         // 关卡：虫群，最后是虫后
    const list = [['crawler', 34], ['spitter', 38], ['bomber', 34], ['brute', 50], ['queen', 74]];
    const total = list.reduce((a, [, s3]) => a + s3, 0) + 12 * (list.length - 1);
    const kk = Math.min(1, (w - 30) / total, (h - 40) / 100);
    let ex = cx - total * kk / 2;
    for (const [id, sz] of list) {
      const sp = sprite(id), s3 = sz * kk, ey = fy - s3 * 0.45;
      if (sp) drawFrame(g, sp, frameIndex(true, t, t * 7 + ex), ex + s3 / 2, ey, s3 / (sp.s.w / sp.s.k) * 1.25, false, 0);
      ex += s3 + 12 * kk;
    }
  } else {                                                        // 其他：角色合影
    const ids = ['rivet', 'canister', 'spark', 'magnet', 'cog'];
    const step = Math.min(64, (w - 20) / ids.length), kk = Math.min(1.5, step / 40, (h - 50) / 60);
    ids.forEach((id, i) => {
      const ch = CHARACTERS.find(c => c.id === id), ix = cx + (i - (ids.length - 1) / 2) * step;
      g.save(); g.translate(ix, fy - 17 * kk - (i % 2 ? 0 : 6)); g.scale(kk, kk); drawRobot(g, ch, { face: 1, t: t + i }); g.restore();
    });
  }
  g.restore();
}
function drawHelp() {
  overlay(0.88);
  const l = L(), g = G.ctx;
  const pw = Math.min(l.LW, 520), px = l.cx - pw / 2;
  UI.helpTab = UI.helpTab || 0;
  let y = l.top;
  text('玩法说明', px, y + 14, 22, C.text, 'left', 900);
  y += 40;
  {                                                               // 页签
    const tw = pw / HELP_TABS.length;
    g.fillStyle = C.deep; rr(g, px, y, pw, 38, 19); g.fill(); g.lineWidth = 1.5; g.strokeStyle = C.line; g.stroke();
    HELP_TABS.forEach(([name, col], i) => {
      const on = UI.helpTab === i, x = px + i * tw;
      if (on) { g.fillStyle = col + '2e'; rr(g, x + 3, y + 3, tw - 6, 32, 16); g.fill(); g.lineWidth = 2; g.strokeStyle = col; g.stroke(); }
      text(name, x + tw / 2, y + 19.5, 14, on ? '#ffffff' : C.muted, 'center', 800);
      region('h-t' + i, x, y, tw, 38, () => { if (UI.helpTab !== i) { UI.helpTab = i; Sfx.play('click', 0); } });
    });
  }
  y += 50;
  const [, col, items] = HELP_TABS[UI.helpTab];
  for (const [key, ic] of items) {
    const lines = wrap(HELP_TEXT[key] || '', pw - 86, 13, 400);
    const h = Math.max(64, 34 + lines.length * 19);
    g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, px, y + 3, pw, h, 14); g.fill();
    panel(px, y, pw, h, { fill: '#1f1838', stroke: C.line, r: 14 });
    g.fillStyle = col; rr(g, px, y + 14, 3, h - 28, 2); g.fill();
    const cx = px + 34, cy = y + 32;                              // 图标圆
    g.fillStyle = col + '26'; g.beginPath(); g.arc(cx, cy, 20, 0, Math.PI * 2); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = col + '88'; g.stroke();
    if (ic === 'gem') drawGem(g, cx, cy, 13);
    else if (ic.startsWith('t:')) {
      const s2 = ic.slice(2), fs = s2.length > 1 ? 15 : 19;
      g.font = font(fs, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = '#150b22'; g.strokeText(s2, cx, cy + 1);
      g.fillStyle = col; g.fillText(s2, cx, cy + 1);
    } else icon(ic, cx, cy, 26);
    text(key, px + 68, y + 20, 15, '#ffffff', 'left', 800);
    lines.forEach((s2, i) => text(s2, px + 68, y + 41 + i * 19, 13, '#d9d2f5', 'left', 400));
    y += h + 8;
  }
  // 插图：用剩下的空间画一幅小场景
  const by = l.bottom - 48, sh = Math.min(220, by - 12 - y);
  if (sh >= 120) drawHelpScene(UI.helpTab, px, y + 4, pw, sh - 4, col);
  // 翻页按钮
  const last = UI.helpTab >= HELP_TABS.length - 1;
  button('h-ok', px, by, pw, 46, last ? '知道了' : `下一页 · ${HELP_TABS[UI.helpTab + 1][0]}`, { kind: last ? 'primary' : 'normal', size: 16 },
    () => { if (last) { UI.screen = 'menu'; UI.helpTab = 0; } else UI.helpTab++; Sfx.play('click', 0); });
  if (!last) button('h-skip', px + pw - 70, l.top, 70, 30, '跳过', { size: 12 }, () => { UI.screen = 'menu'; UI.helpTab = 0; });
}

function drawLevelUp() {
  overlay(0.82);
  const l = L(), run = G.run, g = G.ctx, t = UI.t;
  const lt = t - (UI.lvT0 || t);                                 // 打开后经过的时间：卡片依次弹出
  const rows = l.wide ? 1 : 2, contentH = 110 + rows * 178 + (rows - 1) * 12;
  let y = Math.max(l.top + 40, (l.top + l.bottom) / 2 - contentH / 2 + 30);
  rays(l.cx, y + 4, 170, '255,209,102', t, 14, 0.14);
  bigTitle('升级！', l.cx, y, 42, ['#fff6d8', '#ffd166', '#ff9b3d']);
  y += 40;
  {                                                               // 等级徽章
    const lv = `Lv.${run.level - run.pendingLevels + 1}`, w = measure(lv, 14, 900) + 26;
    g.fillStyle = '#3a2a10'; rr(g, l.cx - w / 2, y - 11 + 3, w, 24, 12); g.fill();
    const bg = g.createLinearGradient(0, y - 11, 0, y + 13);
    bg.addColorStop(0, '#ffe08f'); bg.addColorStop(1, '#f0a53a');
    g.fillStyle = bg; rr(g, l.cx - w / 2, y - 11, w, 24, 12); g.fill();
    text(lv, l.cx, y + 1, 14, '#3a2200', 'center', 900);
  }
  y += 26;
  text(run.pendingLevels > 1 ? `还有 ${run.pendingLevels} 次升级待选择` : '选择一项属性强化', l.cx, y, 13, C.muted, 'center', 400);
  y += 22;
  const cols = l.wide ? 4 : 2, gap = 12, total = Math.min(l.LW, 760);
  const cw = (total - gap * (cols - 1)) / cols, chh = 178, gx = l.cx - total / 2;
  UI.lvChoices.forEach((c, i) => {
    const d = STAT_BY_KEY[c.k], tc = TIER_COLORS[c.t];
    const x = gx + (i % cols) * (cw + gap), yy0 = y + Math.floor(i / cols) * (chh + gap);
    const k = clamp((lt - i * 0.07) / 0.28, 0, 1), e = k < 1 ? 1 + 0.12 * Math.sin(k * Math.PI) - 0.15 * (1 - k) : 1;
    const pr = isPressed('lv' + i);
    g.save();
    g.globalAlpha = k;
    g.translate(x + cw / 2, yy0 + chh / 2 + (pr ? 3 : 0)); g.scale(e * (pr ? 0.97 : 1), e * (pr ? 0.97 : 1)); g.translate(-(x + cw / 2), -(yy0 + chh / 2));
    const yy = yy0;
    card(x, yy, cw, chh, tc);
    if (c.t >= 2) sheen(x, yy, cw, chh, t + i * 0.4);
    const icx = x + cw / 2, icy = yy + 42;                      // 图标：品阶色光圈
    const gl = g.createRadialGradient(icx, icy, 0, icx, icy, 34);
    gl.addColorStop(0, tc + '55'); gl.addColorStop(1, tc + '00');
    g.fillStyle = gl; g.fillRect(icx - 34, icy - 34, 68, 68);
    g.fillStyle = 'rgba(8,5,18,0.6)'; g.beginPath(); g.arc(icx, icy, 25, 0, Math.PI * 2); g.fill();
    g.lineWidth = 2; g.strokeStyle = tc + 'aa'; g.stroke();
    icon('s:' + c.k, icx, icy, 34);
    const val = `+${c.v}${d.pct ? '%' : ''}`;
    g.font = font(28, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = 5; g.strokeStyle = '#120a24'; g.strokeText(val, icx, yy + 90);
    g.fillStyle = tc; g.fillText(val, icx, yy + 90);
    text(d.label, icx, yy + 118, 15, '#ffffff', 'center', 800);
    if (run.stats && run.stats[c.k] != null) {
      const cur = Math.round(run.stats[c.k] * 10) / 10, pct = d.pct ? '%' : '';
      text(`${cur}${pct} → ${Math.round((cur + c.v) * 10) / 10}${pct}`, icx, yy + 139, 11.5, C.muted, 'center', 400);
    }
    const tn = TIER_NAMES[c.t], tw = measure(tn, 10.5, 800) + 14;
    g.fillStyle = tc + '33'; rr(g, icx - tw / 2, yy + chh - 24, tw, 16, 6); g.fill();
    text(tn, icx, yy + chh - 16, 10.5, tc, 'center', 800);
    g.restore();
    region('lv' + i, x, yy0, cw, chh, () => pickLevel(i));
  });
}

/* 旋转光芒（标题 / 角色背后） */
function rays(cx, cy, r, rgb, t, n = 12, a = 0.16) {
  const g = G.ctx;
  g.save(); g.translate(cx, cy); g.rotate(t * 0.25);
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, r);
  gr.addColorStop(0, `rgba(${rgb},${a})`); gr.addColorStop(1, `rgba(${rgb},0)`);
  g.fillStyle = gr;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2;
    g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, a0, a0 + Math.PI / n); g.closePath(); g.fill();
  }
  g.restore();
}
/* 大标题：深色描边 + 投影 + 竖向渐变 */
function bigTitle(s, cx, y, size, stops) {
  const g = G.ctx;
  g.font = font(size, 900); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineJoin = 'round'; g.lineWidth = Math.max(5, size * 0.16); g.strokeStyle = '#1a0f33';
  g.strokeText(s, cx, y + 3); g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillText(s, cx, y + 5); g.strokeText(s, cx, y);
  const tg = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
  stops.forEach((c, i) => tg.addColorStop(i / (stops.length - 1), c));
  g.fillStyle = tg; g.fillText(s, cx, y);
}
/* 卡片扫光（史诗 / 传说） */
function sheen(x, y, w, h, t) {
  const g = G.ctx, p = ((t * 0.5) % 1.6) - 0.3, sx = x + p * (w + h);
  g.save(); rr(g, x, y, w, h, 12); g.clip();
  const gr = g.createLinearGradient(sx - 30, y, sx + 30, y + 30);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.13)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(x, y, w, h);
  g.restore();
}

function offerNote(o) {
  const run = G.run;
  if (o.kind === 'item') return run.items[o.id] ? { s: `已有 ×${run.items[o.id]}`, c: C.accent } : null;
  if (run.weapons.length < core.maxWeapons()) return null;
  return run.weapons.some(w => w.id === o.id && w.tier === o.tier && w.tier < 3)
    ? { s: '购买后自动合成', c: C.accent } : { s: '武器栏已满', c: C.neg };
}

function drawOffer(o, i, x, y, w, h) {
  const g = G.ctx, run = G.run;
  if (o.sold) {
    g.save();
    if (g.setLineDash) g.setLineDash([6, 5]);
    g.strokeStyle = C.line; g.lineWidth = 2; rr(g, x, y, w, h, 12); g.stroke();
    g.restore();
    text('已售出', x + w / 2, y + h / 2, 13, C.muted, 'center', 700);
    return;
  }
  const isW = o.kind === 'weapon', def = isW ? WEAPONS[o.id] : ITEMS[o.id], tc = TIER_COLORS[o.tier];
  card(x, y, w, h, tc, o.locked);
  region('offer' + i, x, y, w, h, () => { UI.modal = { type: 'offer', i }; });
  const is = Math.min(56, Math.max(40, h * 0.27));
  heroIcon(x + 9, y + 11, is, (isW ? 'w:' : 'i:') + o.id, o.tier, tc);
  const tx = x + is + 17, tw = w - is - 23;
  segLine([[def.name, '#ffffff'], [isW ? ' ' + TIER_ROMAN[o.tier] : '', tc]], tx, y + 11 + is * 0.3, 15, tw, 800);
  const tag = isW ? `${def.type === 'melee' ? '近战' : '远程'}武器` : '道具';
  {
    const g = G.ctx, ty = y + 11 + is * 0.72, tn = TIER_NAMES[o.tier];
    const w1 = measure(tn, 10.5, 800) + 10;
    g.fillStyle = tc + '33'; rr(g, tx, ty - 8, w1, 16, 5); g.fill();
    text(tn, tx + w1 / 2, ty, 10.5, tc, 'center', 800);
    text(tag, tx + w1 + 6, ty, 11, C.muted, 'left', 400);
  }
  let ly = y + 11 + is + 8;
  const note = offerNote(o);
  if (note) { chip(note.s, x + 9, ly, note.c); ly += 21; }
  const lines = layoutEntries(isW ? weaponEntries(o.id, o.tier, false, true) : itemEntries(o.id, true), w - 18, 12);
  const maxL = Math.max(0, Math.floor((y + h - 46 - ly) / 17));
  for (let k = 0; k < Math.min(maxL, lines.length); k++) {
    const more = k === maxL - 1 && lines.length > maxL;
    segLine(more ? [['… 点开看全部', C.muted]] : lines[k], x + 9, ly + 8 + k * 17, 12, w - 18);
  }
  const can = run.stardust >= o.price;
  button('buy' + i, x + 8, y + h - 40, w - 54, 34, '', { price: o.price, dim: !can, size: 15, kind: can ? 'gold' : 'normal' }, () => buy(i));
  button('lock' + i, x + w - 40, y + h - 40, 32, 34, '', { icon: o.locked ? 'ui:lock' : 'ui:unlock', size: 16, kind: o.locked ? 'on' : 'normal' }, () => toggleLock(i));
}

function drawShop() {
  overlay(0.84);
  const l = L(), run = G.run;
  let y = l.top;
  {
    const g = G.ctx;
    g.fillStyle = 'rgba(30,22,54,0.85)'; rr(g, l.x0 - 4, y - 4, l.LW + 8, 50, 12); g.fill();
    g.lineWidth = 1.5; g.strokeStyle = C.line2; g.stroke();
    drawGem(g, l.x0 + 17, y + 21, 17, -0.15);
  }
  text('星屑补给站', l.x0 + 38, y + 11, 18, C.text, 'left', 900);
  const info = [`第 ${run.wave} 波完成`];
  if (run.lastHarvest) info.push(`收获 ${run.lastHarvest > 0 ? '+' : ''}${run.lastHarvest}`);
  if (run.lastInterest) info.push(`利息 +${run.lastInterest}`);
  info.push(`击杀 ${run.kills}`);
  text(info.join(' · '), l.x0 + 38, y + 32, 11, C.muted, 'left', 400);
  dustPill(l.x0 + l.LW - 4, y + 21, run.stardust, 20);
  y += 58;

  // 底栏
  const bh = 46, by = l.bottom - bh, rw = 104, sw = 62;
  const rp = core.rerollPrice();
  button('s-reroll', l.x0, by, rw, bh, '刷新', { price: rp, dim: run.stardust < rp, size: 14 }, reroll);
  button('s-stats', l.x0 + rw + 8, by, sw, bh, '属性', { size: 14 }, () => { UI.modal = { type: 'stats' }; UI.statSel = null; });
  const nx = l.x0 + rw + sw + 16;
  const nw = run.wave + 1;
  const nextLabel = !run.endless && nw >= MAX_WAVE ? '开始最终波' : isBossWave(nw) ? `第 ${nw} 波 · 首领战` : `开始第 ${nw} 波`;
  button('s-next', nx, by, l.x0 + l.LW - nx, bh, nextLabel, { kind: 'primary', size: 16 }, nextWave);

  // 道具行 / 武器行（自下而上排）
  const ih = 34, iy = by - 12 - ih, ilabelY = iy - 11;
  const mw = core.maxWeapons();
  const ss = Math.min(54, (l.LW - 5 * 8) / 6);
  const wy = ilabelY - 14 - ss, wlabelY = wy - 11;

  // 商品卡片
  const cols = l.wide ? 4 : 2, rows = 4 / cols, gap = 8;
  const cw = (l.LW - gap * (cols - 1)) / cols;
  const chh = Math.min(l.wide ? 250 : 240, (wlabelY - 14 - y - gap * (rows - 1)) / rows);
  run.shop.forEach((o, i) => drawOffer(o, i, l.x0 + (i % cols) * (cw + gap), y + Math.floor(i / cols) * (chh + gap), cw, chh));

  text(`武器 ${run.weapons.length}/${mw}`, l.x0, wlabelY, 12, C.muted, 'left', 700);
  // 套装进度小标签（点开看详情）
  {
    const g = G.ctx;
    let cx = l.x0 + l.LW;
    const shown = (run.sets || []).filter(s => s.count > 0).reverse();
    for (const s of shown) {
      const st = WEAPON_SETS[s.key], label = `${st.name}${s.count}`;
      const w = measure(label, 11, 700) + 12;
      cx -= w;
      g.globalAlpha = s.level ? 1 : 0.45;
      g.fillStyle = s.level ? st.color : 'rgba(255,255,255,0.08)'; rr(g, cx, wlabelY - 8, w, 16, 5); g.fill();
      text(label, cx + w / 2, wlabelY, 11, s.level ? '#120d24' : st.color, 'center', 700);
      g.globalAlpha = 1;
      cx -= 4;
    }
    if (!shown.length) text('点武器可合成 / 出售', l.x0 + l.LW, wlabelY, 11, C.muted, 'right', 400);
    else region('s-sets', cx, wlabelY - 10, l.x0 + l.LW - cx, 20, () => { UI.modal = { type: 'sets' }; });
  }
  for (let i = 0; i < 6; i++) {
    const sx = l.x0 + i * (ss + 8), w = run.weapons[i];
    if (w) {
      weaponIcon(w, sx, wy, ss);
      if (canCombine(i)) badge('合', sx - 4, wy - 5);
      region('wslot' + i, sx, wy, ss, ss, () => { UI.modal = { type: 'weapon', i }; });
    } else if (i < mw) slotBox(sx, wy, ss, C.line, true);
    else {
      const g = G.ctx, cx = sx + ss / 2, cy = wy + ss / 2;
      g.globalAlpha = 0.35; slotBox(sx, wy, ss, C.line, true);
      g.strokeStyle = C.muted; g.lineWidth = 2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(cx - 6, cy - 6); g.lineTo(cx + 6, cy + 6); g.moveTo(cx + 6, cy - 6); g.lineTo(cx - 6, cy + 6); g.stroke();
      g.globalAlpha = 1;
    }
  }

  const ids = ownedItems(), total = ids.reduce((a, id) => a + run.items[id], 0);
  text(`道具 ${total} 件`, l.x0, ilabelY, 12, C.muted, 'left', 700);
  if (ids.length) text('查看全部 ›', l.x0 + l.LW, ilabelY, 11, C.accent, 'right', 700);
  const step = ih + 6, maxN = Math.max(1, Math.floor((l.LW + 6) / step));
  const show = ids.length > maxN ? ids.slice(0, maxN - 1) : ids;
  show.forEach((id, i) => itemIcon(id, l.x0 + i * step, iy, ih));
  if (ids.length > maxN) {
    const x = l.x0 + (maxN - 1) * step;
    slotBox(x, iy, ih, C.line2);
    text(`+${ids.length - maxN + 1}`, x + ih / 2, iy + ih / 2, 12, C.text, 'center', 800);
  }
  if (!ids.length) text('还没有道具', l.x0, iy + ih / 2, 12, C.muted, 'left', 400);
  else region('s-items', l.x0, ilabelY - 9, l.LW, ih + 22, () => { UI.modal = { type: 'items' }; UI.itemSel = null; });
}

/* 角色构筑一览（暂停、结算用）：返回绘制后的 y */
function drawBuild(l, y, maxH) {
  const run = G.run;
  const ws = 40, step = ws + 6;
  text('武器', l.x0, y + 8, 12, C.muted, 'left', 700);
  y += 18;
  run.weapons.forEach((w, i) => weaponIcon(w, l.x0 + i * step, y, ws));
  y += ws + 12;
  const ids = ownedItems();
  text(`道具 ${ids.reduce((a, id) => a + run.items[id], 0)} 件`, l.x0, y + 8, 12, C.muted, 'left', 700);
  y += 18;
  if (!ids.length) { text('无', l.x0, y + 10, 12, C.muted, 'left', 400); return y + 26; }
  const is = 34, istep = is + 6, cols = Math.max(1, Math.floor((l.LW + 6) / istep));
  const maxRows = Math.max(1, Math.floor((maxH - 76) / istep));
  const cap = cols * maxRows;
  const show = ids.length > cap ? ids.slice(0, cap - 1) : ids;
  show.forEach((id, i) => itemIcon(id, l.x0 + (i % cols) * istep, y + Math.floor(i / cols) * istep, is));
  if (ids.length > cap) {
    const i = cap - 1, x = l.x0 + (i % cols) * istep, yy = y + Math.floor(i / cols) * istep;
    slotBox(x, yy, is, C.line2); text(`+${ids.length - cap + 1}`, x + is / 2, yy + is / 2, 11, C.text, 'center', 800);
  }
  return y + Math.ceil(show.length / cols) * istep + 4;
}

const PAUSE_STATS = ['maxHp', 'dmgPct', 'atkSpd', 'crit', 'armor', 'dodge', 'speed', 'luck'];
function drawPause() {
  overlay(0.84);
  let l = L();
  const run = G.run, g = G.ctx, t = UI.t, W = G.W;
  let y = l.top + 22;
  bigTitle('已暂停', l.cx, y, 28, ['#ffffff', '#cfe0ff', '#8fa8ff']);
  y += 28;
  const twoCol = l.wide && G.VW > G.VH * 1.05;                     // 横屏：左边信息、右边按钮
  if (!twoCol && l.LW > 560) l = { ...l, LW: 560, x0: l.cx - 280 };  // 竖屏的宽窗口：单栏居中，别拉得太宽
  const bw = twoCol ? 280 : Math.min(300, l.LW);
  const bx = twoCol ? l.x0 + l.LW - bw : l.cx - bw / 2;
  const btnTop = twoCol ? Math.max(y, (y + l.bottom) / 2 - (5 * 52 - 8) / 2) : l.bottom - 5 * 52 + 8;
  if (twoCol) l = { ...l, LW: l.LW - bw - 20 };

  // 角色卡：小展示台 + 名字 + 信息标签 + 生命 / 经验条
  const hh = 104;
  panel(l.x0, y, l.LW, hh, { fill: 'rgba(30,22,54,0.92)', stroke: C.line2, r: 14 });
  {
    const ch = run.char, sx = l.x0 + 46, fy = y + hh - 18;
    g.save(); rr(g, l.x0, y, l.LW, hh, 14); g.clip();
    const sg = g.createLinearGradient(0, y, 0, y + hh);
    sg.addColorStop(0, ch.color + '00'); sg.addColorStop(1, ch.color + '38');
    g.fillStyle = sg; g.fillRect(l.x0, y, 92, hh);
    g.restore();
    g.fillStyle = ch.color + '55'; g.beginPath(); g.ellipse(sx, fy, 30, 7, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(sx, fy - 17 * 1.35); g.scale(1.35, 1.35);
    drawRobot(g, ch, { face: 1, t });
    g.restore();
    const tx = l.x0 + 100, tw = l.LW - 112;
    text(ch.name, tx, y + 20, 18, '#ffffff', 'left', 900);
    const nw = measure(ch.name, 18, 900), w2 = measure(ch.title, 10.5, 800) + 12;
    g.fillStyle = ch.color + '40'; rr(g, tx + nw + 8, y + 12, w2, 17, 6); g.fill();
    text(ch.title, tx + nw + 8 + w2 / 2, y + 20.5, 10.5, ch.color, 'center', 800);
    dustPill(l.x0 + l.LW - 10, y + 20, run.stardust, 14);
    // 标签：难度 / 波次 / 等级
    let cx = tx;
    const tag = (s2, col) => { const w = measure(s2, 11, 800) + 14; g.fillStyle = col + '26'; rr(g, cx, y + 36, w, 19, 7); g.fill(); text(s2, cx + w / 2, y + 46, 11, col, 'center', 800); cx += w + 6; };
    tag(run.diff.name, DIFF_COLORS[run.diffKey] || C.accent);
    tag(run.endless ? `无尽 第 ${run.wave} 波` : `第 ${run.wave} / ${MAX_WAVE} 波`, C.soft);
    tag(`Lv.${run.level}`, C.gold);
    // 生命 / 经验
    const bar = (yy, f, c1, c2, label) => {                       // 数值写在条里面，不再挤在条和条之间
      g.fillStyle = c2; rr(g, tx, yy, tw, 15, 7.5); g.fill();
      g.fillStyle = c1; rr(g, tx, yy, Math.max(15, tw * clamp(f, 0, 1)), 15, 7.5); g.fill();
      textStroke(label, tx + 8, yy + 8, 10.5, '#ffffff', 'left', 800, 3);
    };
    const hp = W && W.player ? W.player.hp : run.stats.maxHp;
    bar(y + 59, hp / run.stats.maxHp, '#ff4d6d', '#4a1626', `生命 ${Math.max(0, Math.ceil(hp))}/${run.stats.maxHp}`);
    const need = xpForLevel(run.level);
    bar(y + 80, (run.xp || 0) / need, '#56f0d2', '#123a36', `经验 ${Math.floor(run.xp || 0)}/${need}`);
  }
  y += hh + 10;

  // 主要属性：4 列小格子，点开看全部
  {
    const cols = l.LW >= 640 ? 8 : 4, gap = 6, cw = (l.LW - gap * (cols - 1)) / cols, ch = 50;
    PAUSE_STATS.forEach((kk, i) => {
      const d = STAT_BY_KEY[kk], v = Math.round((run.stats[kk] || 0) * 10) / 10;
      const x = l.x0 + (i % cols) * (cw + gap), yy = y + Math.floor(i / cols) * (ch + gap);
      panel(x, yy, cw, ch, { fill: '#1f1838', stroke: C.line, r: 9 });
      icon('s:' + kk, x + 14, yy + 16, 16);
      const col = kk === 'maxHp' ? C.text : v > 0 ? C.pos : v < 0 ? C.neg : C.text;
      text(`${v}${d.pct ? '%' : ''}`, x + 26, yy + 17, 14, col, 'left', 900);
      segLine([[d.label, C.muted]], x + 8, yy + 37, 10.5, cw - 12, 400);
    });
    const rows = Math.ceil(PAUSE_STATS.length / cols);
    region('p-statgrid', l.x0, y, l.LW, rows * (ch + gap), () => { UI.modal = { type: 'stats' }; UI.statSel = null; });
    y += rows * (ch + gap) + 4;
  }

  // 本局构筑（按内容高度，不留大块空白）
  const icols = Math.max(1, Math.floor((l.LW - 20 + 6) / 40)), nIt = ownedItems().length;
  const buildH = 24 + 18 + 40 + 12 + 18 + Math.max(1, Math.ceil(nIt / icols)) * 40 + 6;
  const ph = Math.min((twoCol ? l.bottom : btnTop) - y - 12, buildH);
  if (ph > 80) {
    panel(l.x0, y, l.LW, ph, { fill: 'rgba(26,20,48,0.7)', stroke: C.line, r: 12 });
    text('本局构筑', l.x0 + 10, y + 14, 12, '#ffffff', 'left', 800);
    drawBuild({ ...l, x0: l.x0 + 10, LW: l.LW - 20 }, y + 24, ph - 30);
  }

  let by = twoCol ? btnTop : Math.min(btnTop, y + (ph > 80 ? ph : 0) + 18);   // 竖屏高窗口：按钮紧跟在构筑下面
  button('p-resume', bx, by, bw, 46, '继续游戏', { kind: 'primary', size: 17 }, () => core.resumeGame()); by += 52;
  {
    const hw = (bw - 8) / 2;
    button('p-stats', bx, by, hw, 44, '查看属性', { size: 14 }, () => { UI.modal = { type: 'stats' }; UI.statSel = null; });
    button('p-set', bx + hw + 8, by, hw, 44, '设置', { size: 14 }, () => { UI.settingsFrom = 'pause'; UI.screen = 'settings'; });
    by += 52;
  }
  soundButtons('p', bx, by, bw); by += 52;
  button('p-restart', bx, by, bw, 44, '重新开始', {}, () => confirmBox('确定重新开始吗？本局进度会丢失。', restartRun)); by += 52;
  button('p-quit', bx, by, bw, 44, '返回标题', { kind: 'danger' }, () => confirmBox('确定返回标题吗？本局进度会丢失。', toMenu));
}

function drawEnd() {
  overlay(0.86);
  const l = L(), run = G.run, win = UI.endWin, g = G.ctx, t = UI.t;
  const endless = run.endless && !win;
  const theme = win ? { rgb: '255,209,102', stops: ['#fff6d8', '#ffd166', '#ff9b3d'] }
    : endless ? { rgb: '255,140,240', stops: ['#ffe8fb', '#ffb3f3', '#c77dff'] }
      : { rgb: '255,90,110', stops: ['#ffe0e5', '#ff8fa3', '#e0435f'] };
  let y = l.top + 22;
  bigTitle(win ? '任务完成！' : endless ? '无尽之旅结束' : '拾荒机损毁', l.cx, y, 32, theme.stops);
  y += 30;
  const sub = win ? '你击败了星屑虫后！还能带着这套构筑继续挑战无尽模式。'
    : endless ? `在无尽模式坚持到了第 ${run.wave} 波。` : `倒在了第 ${run.wave} 波。调整构筑，再来一次！`;
  wrap(sub, l.LW, 13, 400).forEach(s2 => { text(s2, l.cx, y, 13, C.muted, 'center', 400); y += 19; });

  // 角色展示：通关有光芒和星屑雨；失败时角色歪倒、冒烟
  const by = l.bottom - 46;
  const nIt = ownedItems().length, icols = Math.max(1, Math.floor((l.LW - 8 + 6) / 40));
  const buildH = 24 + 18 + 40 + 12 + 18 + Math.max(1, Math.min(3, Math.ceil(nIt / icols))) * 40 + 6;
  const cellsH = Math.ceil(6 / (l.wide ? 3 : 2)) * 56 + 4;
  const hero = Math.min(140, Math.max(0, by - (win ? 58 : 0) - y - 10 - 44 - cellsH - buildH - 14));
  if (hero >= 70) {
    const k = hero / 66, fy = y + hero - 12;
    rays(l.cx, fy - 22 * k, 120 * k * 0.7, theme.rgb, t, 12, win ? 0.2 : 0.1);
    const pg = g.createRadialGradient(l.cx, fy, 0, l.cx, fy, 40 * k);
    pg.addColorStop(0, `rgba(${theme.rgb},0.3)`); pg.addColorStop(1, `rgba(${theme.rgb},0)`);
    g.fillStyle = pg; g.beginPath(); g.ellipse(l.cx, fy, 40 * k, 10 * k, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.translate(l.cx, fy - 17 * k);
    if (win || endless) {
      g.translate(0, -Math.abs(Math.sin(t * 4)) * 6);             // 开心地跳
      g.scale(k, k); drawRobot(g, run.char, { face: 1, t, moving: true, walkT: t * 9 });
    } else {
      g.rotate(-0.35); g.scale(k, k); g.globalAlpha = 0.85;
      drawRobot(g, run.char, { face: 1, t: 0 });
    }
    g.restore();
    if (win || endless) {                                          // 星屑雨
      for (let i = 0; i < 9; i++) {
        const ph = (t * 0.35 + i * 0.37) % 1, gx = l.cx + Math.sin(i * 2.3) * 110 + Math.sin(t + i) * 6;
        g.globalAlpha = Math.sin(ph * Math.PI);
        drawGem(g, gx, y + ph * hero, 6, t * 2 + i);
      }
      g.globalAlpha = 1;
    } else {                                                       // 黑烟 + 火花
      for (let i = 0; i < 4; i++) {
        const ph = (t * 0.5 + i / 4) % 1;
        g.globalAlpha = 0.35 * (1 - ph); g.fillStyle = '#2a2236';
        g.beginPath(); g.arc(l.cx + 8 + Math.sin(i * 3 + t) * 8, fy - 40 * k * 0.6 - ph * 50, 6 + ph * 14, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      if (Math.sin(t * 7) > 0.6) { g.fillStyle = '#ffd166'; g.beginPath(); g.arc(l.cx - 14, fy - 30, 2.5, 0, Math.PI * 2); g.fill(); }
    }
    y += hero;
  }
  y += 10;

  // 波次进度条
  {
    const bw = l.LW, bh = 14, segs = MAX_WAVE, reached = Math.min(run.wave, MAX_WAVE);
    text('到达波次', l.x0, y + 6, 12, C.muted, 'left', 700);
    text(run.endless ? `无尽 第 ${run.wave} 波` : `${run.wave} / ${MAX_WAVE}`, l.x0 + bw, y + 6, 14, '#ffffff', 'right', 900);
    y += 18;
    g.fillStyle = C.deep; rr(g, l.x0, y, bw, bh, 7); g.fill();
    const sw = (bw - 4) / segs;
    for (let i = 0; i < segs; i++) {
      const on = i < reached, boss = isBossWave(i + 1);
      g.fillStyle = on ? (boss ? '#ffd166' : `rgba(${theme.rgb},0.9)`) : 'rgba(255,255,255,0.06)';
      rr(g, l.x0 + 2 + i * sw + 1, y + 2, sw - 2, bh - 4, 3); g.fill();
    }
    g.lineWidth = 1.5; g.strokeStyle = C.line2; rr(g, l.x0, y, bw, bh, 7); g.stroke();
    y += bh + 12;
  }

  // 数据格子
  const mm = Math.floor(run.time / 60), ss = Math.floor(run.time % 60);
  const rec = Records.load(), prev = UI.endPrev || {};
  const best = run.endless ? (rec.endless && rec.endless[run.char.id]) || run.wave : (rec.best && rec.best[run.char.id]) || run.wave;
  const pb = run.endless ? (prev.endless || 0) : (prev.best || 0), newRec = pb > 0 && run.wave > pb;   // 第一次玩不算破纪录
  const cells = [
    ['击杀', String(run.kills), '#ff8fa3'], ['累计星屑', String(run.totalDust), '#7ff5dc'],
    ['用时', `${mm}:${String(ss).padStart(2, '0')}`, C.text], ['等级', `Lv.${run.level}`, '#ffd166'],
    [`${run.char.name} · ${run.diff.name}`, run.char.title || '', C.soft],
    [run.endless ? '无尽最佳' : '该角色最佳', `第 ${best} 波`, '#c9a7ff', newRec],
  ];
  const cols = l.wide ? 3 : 2, gap = 8, cw = (l.LW - gap * (cols - 1)) / cols, ch = 48;
  cells.forEach((c, i) => {
    const x = l.x0 + (i % cols) * (cw + gap), yy = y + Math.floor(i / cols) * (ch + gap);
    g.fillStyle = 'rgba(0,0,0,0.3)'; rr(g, x, yy + 3, cw, ch, 10); g.fill();
    panel(x, yy, cw, ch, { fill: '#221a3c', stroke: C.line, r: 10 });
    g.fillStyle = c[2]; rr(g, x, yy + 10, 3, ch - 20, 2); g.fill();
    text(c[0], x + 14, yy + 15, 11, C.muted, 'left', 400);
    segLine([[c[1], c[2]]], x + 14, yy + 33, 16, cw - 20, 900);
    if (c[3]) {
      const bw2 = measure('新纪录', 10, 900) + 10, bx = x + cw - bw2 - 6;
      g.fillStyle = '#ffd166'; rr(g, bx, yy + 6, bw2, 15, 5); g.fill();
      text('新纪录', bx + bw2 / 2, yy + 14, 10, '#3a2200', 'center', 900);
    }
  });
  y += Math.ceil(cells.length / cols) * (ch + gap) + 4;

  // 本局构筑面板
  const cy = win ? by - 58 : by;
  const ph = Math.min(cy - y - 12, buildH);
  if (ph > 60) {
    panel(l.x0 - 6, y, l.LW + 12, ph, { fill: 'rgba(26,20,48,0.7)', stroke: C.line, r: 12 });
    text('本局构筑', l.x0 + 4, y + 14, 12, '#ffffff', 'left', 800);
    drawBuild({ ...l, x0: l.x0 + 4, LW: l.LW - 8 }, y + 24, ph - 30);
  }
  if (win) button('e-endless', l.x0, cy, l.LW, 50, '继续挑战 · 无尽模式', { kind: 'gold', size: 17 }, () => { Sfx.play('click', 0); core.continueEndless(); });
  const bw = (l.LW - 16) / 3;
  button('e-again', l.x0, by, bw, 46, '再来一局', { kind: 'primary', size: 15 }, restartRun);
  button('e-change', l.x0 + bw + 8, by, bw, 46, '更换角色', { size: 15 }, openCharSelect);
  button('e-title', l.x0 + (bw + 8) * 2, by, bw, 46, '返回标题', { size: 15 }, toMenu);
}

/* =========================================================
 *  弹窗
 * ========================================================= */
function modalPanel(l, mw, ph, tc, noClose) {
  const g = G.ctx, px = l.cx - mw / 2;
  const py = clamp(G.VH / 2 - ph / 2, l.top, Math.max(l.top, l.bottom - ph));
  const col = tc || C.line2;
  g.fillStyle = 'rgba(0,0,0,0.45)'; rr(g, px, py + 5, mw, ph, 18); g.fill();       // 厚边投影
  const bg = g.createLinearGradient(0, py, 0, py + ph);
  bg.addColorStop(0, '#2c2250'); bg.addColorStop(1, '#17122b');
  g.fillStyle = bg; rr(g, px, py, mw, ph, 18); g.fill();
  g.save(); rr(g, px, py, mw, ph, 18); g.clip();
  const hg = g.createLinearGradient(0, py, 0, py + 80);                                // 顶部一抹主题色
  hg.addColorStop(0, col + '38'); hg.addColorStop(1, col + '00');
  g.fillStyle = hg; g.fillRect(px, py, mw, 80);
  g.fillStyle = col; g.fillRect(px, py, mw, 3);
  g.restore();
  g.lineWidth = 2; g.strokeStyle = col + 'cc'; rr(g, px, py, mw, ph, 18); g.stroke();
  region('modal-panel', px, py, mw, ph, null);
  if (!noClose) {                                                                      // 右上角关闭
    const cx = px + mw - 22, cy = py + 22, pr = isPressed('m-x');
    g.fillStyle = pr ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.08)'; g.beginPath(); g.arc(cx, cy, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = C.muted; g.lineWidth = 2; g.lineCap = 'round';
    g.beginPath(); g.moveTo(cx - 4.5, cy - 4.5); g.lineTo(cx + 4.5, cy + 4.5); g.moveTo(cx + 4.5, cy - 4.5); g.lineTo(cx - 4.5, cy + 4.5); g.stroke();
    region('m-x', cx - 18, cy - 18, 36, 36, closeModal);
  }
  return { px, py };
}
/* 弹窗标题：左侧小色条 + 文字 */
function modalTitle(s2, px, py, col) {
  const g = G.ctx;
  g.fillStyle = col || C.accent; rr(g, px + 16, py + 18, 4, 18, 2); g.fill();
  text(s2, px + 28, py + 28, 17, '#ffffff', 'left', 900);
}
function closeModal() { UI.modal = null; }
/* 解锁图鉴里查看装备（不在对局中，只展示基础数值） */
function drawViewModal(m, l) {
  const isW = m.id.startsWith('w:'), id = m.id.slice(2), def = isW ? WEAPONS[id] : ITEMS[id];
  const tier = isW ? 0 : def.rarity - 1, tc = TIER_COLORS[tier], mw = Math.min(360, l.LW);
  const rows = [];
  if (isW) {
    rows.push([`伤害 ${def.dmg.join(' / ')}（按品质）`, C.text]);
    rows.push([`冷却 ${def.cd.map(v => v + ' 秒').join(' / ')}`, C.text]);
    rows.push([`射程 ${def.range} · 价格 ${def.price} 起`, C.text]);
  } else {
    Object.entries(def.mods || {}).forEach(([k, v]) => rows.push([fmtStat(k, v), v > 0 ? C.pos : C.neg]));
    rows.push([`价格 ${def.price} 起${def.max ? ` · 最多持有 ${def.max} 个` : ''}`, C.text]);
  }
  const desc = wrap(def.desc || '', mw - 32, 13, 400);
  const ph = 16 + 50 + 14 + rows.length * 20 + desc.length * 19 + 16 + 42 + 16;
  const { px, py } = modalPanel(l, mw, ph, tc);
  heroIcon(px + 16, py + 16, 48, m.id, tier, tc);
  text(def.name, px + 74, py + 32, 17, '#ffffff', 'left', 900);
  text(isW ? `${def.type === 'melee' ? '近战' : '远程'}武器` : `道具 · ${TIER_NAMES[tier]}`, px + 74, py + 52, 12, tc, 'left', 700);
  let y = py + 88;
  rows.forEach(([t, c]) => { text(t, px + 16, y, 13, c, 'left', 600); y += 20; });
  desc.forEach(t => { text(t, px + 16, y, 13, C.spec, 'left', 400); y += 19; });
  button('mv-close', px + 16, py + ph - 58, mw - 32, 42, '关闭', { size: 14 }, closeModal);
}

function drawDetailModal(m, l) {
  const run = G.run;
  let isW, id, tier, entries, btns = [];
  if (m.type === 'offer') {
    const o = run.shop[m.i];
    if (!o || o.sold) { closeModal(); return; }
    isW = o.kind === 'weapon'; id = o.id; tier = o.tier;
    entries = isW ? weaponEntries(id, tier, true, true) : itemEntries(id, true);
    btns.push({ key: 'md-buy', label: '购买', price: o.price, kind: run.stardust >= o.price ? 'gold' : 'normal', dim: run.stardust < o.price, tap: () => { if (buy(m.i)) closeModal(); } });
    btns.push({ key: 'md-lock', label: o.locked ? '已锁定' : '锁定', icon: o.locked ? 'ui:lock' : 'ui:unlock', tap: () => toggleLock(m.i) });
  } else {
    const w = run.weapons[m.i];
    if (!w) { closeModal(); return; }
    isW = true; id = w.id; tier = w.tier;
    entries = weaponEntries(id, tier, true);
    if (canCombine(m.i)) btns.push({ key: 'md-comb', label: `合成为${TIER_NAMES[tier + 1]}`, kind: 'primary', tap: () => combine(m.i) });
    btns.push({ key: 'md-sell', label: '出售 +', price: core.sellPrice(w), tap: () => sell(m.i) });
  }
  btns.push({ key: 'md-close', label: '关闭', tap: closeModal });
  const def = isW ? WEAPONS[id] : ITEMS[id], tc = TIER_COLORS[tier];
  const mw = Math.min(360, l.LW);
  const lines = layoutEntries(entries, mw - 32, 13);
  const ph = 16 + 50 + 12 + lines.length * 20 + 14 + 16 + 42 + 16;
  const { px, py } = modalPanel(l, mw, ph, tc);
  heroIcon(px + 16, py + 16, 48, (isW ? 'w:' : 'i:') + id, tier, tc);
  segLine([[def.name, '#ffffff'], [isW ? ' ' + TIER_ROMAN[tier] : '', tc]], px + 74, py + 32, 17, mw - 120, 900);
  const owned = !isW && run.items[id] ? ` · 已有 ×${run.items[id]}` : '';
  text(isW ? `${def.type === 'melee' ? '近战' : '远程'}武器 · ${TIER_NAMES[tier]}` : `道具 · ${TIER_NAMES[tier]}${owned}`, px + 74, py + 52, 12, tc, 'left', 700);
  {
    const g = G.ctx;                                              // 说明区：深色内框
    g.fillStyle = 'rgba(8,5,18,0.45)'; rr(g, px + 10, py + 74, mw - 20, lines.length * 20 + 14, 10); g.fill();
  }
  lines.forEach((segs, k) => segLine(segs, px + 18, py + 91 + k * 20, 13, mw - 36));
  const gap = 8, bw = (mw - 32 - gap * (btns.length - 1)) / btns.length, by = py + ph - 16 - 42;
  btns.forEach((b, k) => button(b.key, px + 16 + k * (bw + gap), by, bw, 42, b.label, { kind: b.kind, price: b.price, dim: b.dim, icon: b.icon, size: 14 }, b.tap));
}

function drawItemsModal(l) {
  const ids = ownedItems();
  if (!ids.length) { closeModal(); return; }
  const mw = Math.min(380, l.LW), is = 40, gap = 6, cols = Math.max(1, Math.floor((mw - 32 + gap) / (is + gap)));
  const rows = Math.ceil(ids.length / cols);
  const sel = UI.itemSel && ids.includes(UI.itemSel) ? UI.itemSel : null;
  const lines = sel ? layoutEntries(itemEntries(sel), mw - 32, 13) : [];
  const detailH = sel ? 30 + lines.length * 19 : 22;
  const ph = 16 + 30 + rows * (is + gap) + 10 + detailH + 14 + 42 + 16;
  const { px, py } = modalPanel(l, mw, ph, '#4fc3f7');
  modalTitle(`已有道具 · ${ids.reduce((a, id) => a + G.run.items[id], 0)} 件`, px, py, '#4fc3f7');
  const gy = py + 48;
  ids.forEach((id, i) => {
    const x = px + 16 + (i % cols) * (is + gap), y = gy + Math.floor(i / cols) * (is + gap);
    itemIcon(id, x, y, is);
    if (id === sel) { const g = G.ctx; g.strokeStyle = '#ffffff'; g.lineWidth = 2.5; rr(g, x - 2, y - 2, is + 4, is + 4, 11); g.stroke(); }
    region('mi-' + id, x, y, is, is, () => { UI.itemSel = id; });
  });
  let y = gy + rows * (is + gap) + 10;
  if (sel) {
    const it = ITEMS[sel], g = G.ctx;
    g.fillStyle = 'rgba(8,5,18,0.45)'; rr(g, px + 10, y - 6, mw - 20, detailH + 4, 10); g.fill();
    icon('i:' + sel, px + 27, y + 10, 24);
    segLine([[it.name, TIER_COLORS[it.rarity - 1]], [` · ${TIER_NAMES[it.rarity - 1]}`, C.muted]], px + 44, y + 10, 14, mw - 60, 800);
    y += 28;
    lines.forEach((segs, k) => segLine(segs, px + 16, y + k * 19, 13, mw - 32));
  } else text('点道具查看效果', px + 16, y + 10, 12, C.muted, 'left', 400);
  button('mi-close', px + 16, py + ph - 58, mw - 32, 42, '关闭', { size: 14 }, closeModal);
}

function drawStatsModal(l) {
  const run = G.run, s = run.stats;
  const mw = Math.min(360, l.LW);
  const rowH = clamp((l.H - 170) / STAT_DEFS.length, 18, 25);
  const sel = UI.statSel;
  const tipLines = sel ? wrap(statTip(sel, Math.round(s[sel] * 10) / 10), mw - 32, 12, 400) : ['点某一项查看说明'];
  const ph = 16 + 30 + STAT_DEFS.length * rowH + 10 + tipLines.length * 17 + 14 + 42 + 16;
  const { px, py } = modalPanel(l, mw, ph);
  modalTitle(`属性 · Lv.${run.level}`, px, py, C.accent);
  let y = py + 48;
  for (const d of STAT_DEFS) {
    const v = Math.round(s[d.key] * 10) / 10;
    const col = d.key === 'maxHp' || v > 0 ? C.pos : v < 0 ? C.neg : '#6f6796';
    {
      const g = G.ctx, k = STAT_DEFS.indexOf(d);                 // 隔行底色 + 选中高亮
      if (d.key === sel) { g.fillStyle = 'rgba(86,240,210,0.16)'; rr(g, px + 8, y, mw - 16, rowH, 6); g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(86,240,210,0.5)'; g.stroke(); }
      else if (k % 2 === 0) { g.fillStyle = 'rgba(255,255,255,0.035)'; rr(g, px + 8, y, mw - 16, rowH, 6); g.fill(); }
    }
    icon('s:' + d.key, px + 26, y + rowH / 2, Math.min(22, rowH));
    text(d.label, px + 42, y + rowH / 2, 13, C.text, 'left', 500);
    text(`${v}${d.pct ? '%' : ''}`, px + mw - 18, y + rowH / 2, 13, col, 'right', 800);
    region('st-' + d.key, px + 8, y, mw - 16, rowH, () => { UI.statSel = d.key; });
    y += rowH;
  }
  y += 10;
  { const g = G.ctx; g.fillStyle = 'rgba(8,5,18,0.45)'; rr(g, px + 10, y - 4, mw - 20, tipLines.length * 17 + 8, 8); g.fill(); }
  tipLines.forEach((t, i) => text(t, px + 18, y + 8 + i * 17, 12, sel ? C.spec : C.muted, 'left', 400));
  button('st-close', px + 16, py + ph - 58, mw - 32, 42, '关闭', { size: 14 }, closeModal);
}

/* 武器套装说明：每个套装的数量、各档加成，已达到的档高亮 */
function drawSetsModal(l) {
  const run = G.run, sets = run.sets || [];
  const mw = Math.min(360, l.LW);
  const rows = sets.map(s => {
    const st = WEAPON_SETS[s.key];
    const lines = st.tiers.map(([need, mods], i) => ({
      on: s.level === i + 1,
      s: `${need} 件：` + Object.entries(mods).map(([k, v]) => fmtStat(k, v)).join('，'),
    }));
    const members = Object.keys(WEAPONS).filter(id => (WEAPONS[id].tags || []).includes(s.key)).map(id => WEAPONS[id].name).join('、');
    return { s, st, lines, members: wrap(members, mw - 32, 11, 400) };
  });
  const ph = 16 + 44 + rows.reduce((a, r) => a + 24 + r.lines.length * 18 + r.members.length * 15 + 10, 0) + 14 + 42 + 16;
  const { px, py } = modalPanel(l, mw, ph, C.gold);
  modalTitle('武器套装', px, py, C.gold);
  text('同标签武器越多加成越高', px + 28, py + 48, 11, C.muted, 'left', 400);
  let y = py + 64;
  for (const r of rows) {
    { const g = G.ctx; g.fillStyle = r.st.color + '1c'; rr(g, px + 10, y - 2, mw - 20, 24 + r.lines.length * 18 + r.members.length * 15 + 4, 10); g.fill(); }
    text(`${r.st.name}`, px + 18, y + 10, 15, r.st.color, 'left', 800);
    text(`当前 ${r.s.count} 件${r.s.next ? ` · 下一档 ${r.s.next} 件` : ' · 已满'}`, px + mw - 18, y + 10, 11, C.muted, 'right', 400);
    y += 24;
    for (const ln of r.lines) { text(ln.s, px + 24, y + 8, 12, ln.on ? C.pos : C.muted, 'left', ln.on ? 700 : 400); y += 18; }
    for (const m of r.members) { text(m, px + 24, y + 7, 11, '#6f6796', 'left', 400); y += 15; }
    y += 10;
  }
  button('sets-close', px + 16, py + ph - 58, mw - 32, 42, '关闭', { size: 14 }, closeModal);
}

function drawConfirm(m, l) {
  const g = G.ctx, mw = Math.min(320, l.LW);
  const lines = wrap(m.msg, mw - 40, 14, 500);
  const ph = 76 + lines.length * 22 + 20 + 44 + 18;
  const { px, py } = modalPanel(l, mw, ph, '#ff6b81', true);
  const cx = px + mw / 2, cy = py + 40;                           // 警示图标
  g.fillStyle = 'rgba(255,107,129,0.18)'; g.beginPath(); g.arc(cx, cy, 22, 0, Math.PI * 2); g.fill();
  g.lineWidth = 2; g.strokeStyle = '#ff6b81'; g.stroke();
  g.font = font(24, 900); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ff8fa3'; g.fillText('!', cx, cy + 1);
  lines.forEach((s2, i) => text(s2, cx, py + 82 + i * 22, 14, C.text, 'center', 600));
  const bw = (mw - 40) / 2, by = py + ph - 18 - 44;
  button('cf-no', px + 16, by, bw, 44, '取消', {}, closeModal);
  button('cf-yes', px + 24 + bw, by, bw, 44, '确定', { kind: 'danger' }, () => { UI.modal = null; m.onYes(); });
}

function drawModal() {
  const m = UI.modal, l = L();
  region('modal-bg', 0, 0, G.VW, G.VH, closeModal);
  G.ctx.fillStyle = 'rgba(5,3,12,0.6)';
  G.ctx.fillRect(0, 0, G.VW, G.VH);
  const now = Date.now() / 1000;                                   // 弹出：轻微放大 + 淡入（用真实时钟，暂停时也会播完）
  if (m._t0 == null) m._t0 = now;
  const k = clamp((now - m._t0) / 0.16, 0, 1), e = 0.9 + 0.1 * (1 - (1 - k) * (1 - k));
  G.ctx.save(); G.ctx.globalAlpha = k;
  G.ctx.translate(G.VW / 2, G.VH / 2); G.ctx.scale(e, e); G.ctx.translate(-G.VW / 2, -G.VH / 2);
  drawModalBody(m, l);
  G.ctx.restore();
}
function drawModalBody(m, l) {
  if (m.type === 'offer' || m.type === 'weapon') drawDetailModal(m, l);
  else if (m.type === 'items') drawItemsModal(l);
  else if (m.type === 'stats') drawStatsModal(l);
  else if (m.type === 'sets') drawSetsModal(l);
  else if (m.type === 'confirm') drawConfirm(m, l);
  else if (m.type === 'view') drawViewModal(m, l);
}

/* =========================================================
 *  每帧入口 / 初始化 / 键盘
 * ========================================================= */
/* ---------------- 加载界面：等精灵图集下载完再淡出到主菜单 ----------------
 * 至少显示 0.8 秒避免一闪而过；最多等 12 秒，超时就直接进（缺的图用代码绘制） */
const BOOT_TIPS = [
  '「拾取范围」越大，星屑隔得越远就会被吸过来',
  '买下同名同品质的武器会自动合成，升一个品质',
  '第 5、10、15、18 波有精英，第 20 波是首领',
  '「幸运」越高，商店越容易刷出高品质商品',
  '护盾能挡下一次伤害，每 8 秒恢复一层',
  '武器会自动开火，专心走位就好',
];
const boot = { on: true, t0: -1, p: 0, fade: 0, tip: Math.floor(Math.random() * BOOT_TIPS.length) };
const BOOT_STARS = Array.from({ length: 70 }, (_, i) => {
  const r = (n) => { const x = Math.sin(i * 127.1 + n * 311.7) * 43758.5453; return x - Math.floor(x); };
  return [r(1), r(2), 0.5 + r(3) * 1.6, r(4) * 6.28];
});
function drawBoot(dt, t) {
  if (!boot.on) return;
  const g = G.ctx, VW = G.VW, VH = G.VH, cx = VW / 2;
  if (boot.t0 < 0) boot.t0 = t;
  dt = Math.min(0.25, Math.max(0, t - (boot.lt == null ? t : boot.lt))); boot.lt = t;   // 用真实时间，卡顿 / 后台降帧时也能按时进入
  const el = t - boot.t0, target = loadProgress();
  boot.p += (target - boot.p) * Math.min(1, dt * 8);
  if (target >= 1 && target - boot.p < 0.01) boot.p = 1;
  if (boot.fade > 0 || (boot.p >= 1 && el > 0.8) || el > 12) boot.fade += dt / 0.45;
  if (boot.fade >= 1) { boot.on = false; return; }
  g.save();
  g.globalAlpha = 1 - Math.max(0, boot.fade);
  region('boot', 0, 0, VW, VH, null);                             // 加载中挡住点击
  // 背景：深紫径向渐变 + 闪烁星点
  const bg = g.createRadialGradient(cx, VH * 0.4, 10, cx, VH * 0.4, Math.max(VW, VH) * 0.8);
  bg.addColorStop(0, '#2a1a52'); bg.addColorStop(0.55, '#140d2b'); bg.addColorStop(1, '#0a0716');
  g.fillStyle = bg; g.fillRect(0, 0, VW, VH);
  const a0 = g.globalAlpha;
  for (const [sx, sy, sr, ph] of BOOT_STARS) {
    g.globalAlpha = a0 * (0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 2 + ph)));
    g.fillStyle = sr > 1.7 ? '#bdfcf0' : '#ffffff'; g.fillRect(sx * VW, sy * VH, sr, sr);
  }
  g.globalAlpha = a0;
  // 标题 + 环绕的星屑
  const ty = VH * 0.36, fs = Math.min(56, VW / 6.5);
  rays(cx, ty, Math.min(VW, 520) * 0.62, '255,209,102', t, 12, 0.12);
  for (let i = 0; i < 6; i++) {
    const a = t * 0.9 + i / 6 * Math.PI * 2, rx = fs * 3.1, ry = fs * 0.68;
    const gx = cx + Math.cos(a) * rx, gy = ty + Math.sin(a) * ry, front = Math.sin(a) > 0;
    if (!front) { g.globalAlpha = a0 * 0.45; drawGem(g, gx, gy, 9, a * 0.7); g.globalAlpha = a0; }
  }
  bigTitle('星屑拾荒者', cx, ty + Math.sin(t * 2) * 3, fs, ['#ffffff', '#fff1c4', '#ffc35c']);
  for (let i = 0; i < 6; i++) {
    const a = t * 0.9 + i / 6 * Math.PI * 2, rx = fs * 3.1, ry = fs * 0.68;
    if (Math.sin(a) > 0) drawGem(g, cx + Math.cos(a) * rx, ty + Math.sin(a) * ry, 12, a * 0.7);
  }
  text('STARDUST SCAVENGER', cx, ty + fs * 1.02, 12, 'rgba(189,252,240,0.6)', 'center', 800);
  // 进度条：角色在条上跑
  const bw = Math.min(300, VW - 80), bx = cx - bw / 2, by = VH * 0.62, bh = 16;
  g.fillStyle = 'rgba(0,0,0,0.55)'; rr(g, bx - 3, by - 1.5, bw + 6, bh + 6, 11); g.fill();
  g.fillStyle = '#1c1238'; rr(g, bx, by, bw, bh, 8); g.fill();
  const fw = Math.max(bh, bw * boot.p);
  const fg = g.createLinearGradient(0, by, 0, by + bh); fg.addColorStop(0, '#8affe0'); fg.addColorStop(1, '#22b89a');
  g.fillStyle = fg; rr(g, bx, by, fw, bh, 8); g.fill();
  g.save(); rr(g, bx, by, fw, bh, 8); g.clip();                    // 斜纹流动
  g.fillStyle = 'rgba(255,255,255,0.16)';
  for (let k = -1; k < bw / 14 + 1; k++) {
    const sx = bx + k * 14 + (t * 30) % 14;
    g.beginPath(); g.moveTo(sx, by + bh); g.lineTo(sx + 7, by + bh); g.lineTo(sx + 14, by); g.lineTo(sx + 7, by); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(255,255,255,0.3)'; rr(g, bx + 4, by + 2, fw - 8, 4, 2); g.fill();
  g.restore();
  g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,255,255,0.14)'; rr(g, bx, by, bw, bh, 8); g.stroke();
  const ch = CHARACTERS.find(c => c.id === UI.selChar) || CHARACTERS[0];
  g.save(); g.translate(bx + fw - 4, by - 15); g.scale(0.85, 0.85);
  drawRobot(g, ch, { face: 1, t, moving: true, walkT: t * 9 });
  g.restore();
  text(`正在收集星屑…  ${Math.round(boot.p * 100)}%`, cx, by + bh + 22, 13, '#e3dcff', 'center', 800);
  // 小贴士（每 3 秒换一条）
  const tip = BOOT_TIPS[(boot.tip + Math.floor(el / 3)) % BOOT_TIPS.length], tf = (el % 3) / 3;
  g.globalAlpha = a0 * Math.min(1, tf * 6, (1 - tf) * 6);
  text('小贴士：' + tip, cx, by + bh + 52, 12, 'rgba(255,209,102,0.85)', 'center', 600);
  g.globalAlpha = a0;
  // 健康游戏忠告
  const hb = VH - G.safeBottom - 22;
  text('抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。', cx, hb - 16, 10.5, 'rgba(255,255,255,0.42)', 'center', 400);
  text('适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', cx, hb, 10.5, 'rgba(255,255,255,0.42)', 'center', 400);
  g.restore();
}

export function drawUI(dt, t) {
  UI.t = t;
  G.ctx.setTransform(G.DPR, 0, 0, G.DPR, 0, 0);
  const s = UI.screen;
  if (s && s !== 'menu') region('blocker', 0, 0, G.VW, G.VH, null);
  if (s === 'menu') drawMenu();
  else if (s === 'char') drawChar();
  else if (s === 'help') drawHelp();
  else if (s === 'levelup') drawLevelUp();
  else if (s === 'shop') drawShop();
  else if (s === 'pause') drawPause();
  else if (s === 'end') drawEnd();
  else if (s === 'settings') drawSettings();
  else if (s === 'unlocks') drawUnlocks();
  drawTutorial(dt);
  if (UI.modal) drawModal();
  drawToast(dt);
  drawBoot(dt, t);
}

export function initUI() {
  const r = Records.load();
  if (r.lastChar && CHARACTERS.some(c => c.id === r.lastChar)) UI.selChar = r.lastChar;
  if (r.lastDiff && DIFFICULTIES[r.lastDiff]) UI.selDiff = r.lastDiff;
  G.hooks.waveStart = () => { UI.screen = null; UI.modal = null; UI.toast = null; UI.tut = null; };
  G.hooks.afterWave = () => {
    const fresh = Records.progress();
    if (G.run.pendingLevels > 0) showLevelUp(); else showShop();
    if (!G.settings.tutorialDone) {   // 新手引导最后一步：商店提示
      setSetting('tutorialDone', true);
      toast('在商店买武器和道具来变强，点卡片可以看详细说明和买后属性变化', 4200);
    }
    announceUnlocks(fresh);
  };
  G.hooks.pause = () => { UI.screen = 'pause'; UI.modal = null; };
  G.hooks.resume = () => { UI.screen = null; UI.modal = null; };
  G.hooks.gameOver = win => {
    { const r0 = Records.load(), id = G.run.char.id; UI.endPrev = { best: (r0.best || {})[id] || 0, endless: (r0.endless || {})[id] || 0 }; }
    Records.save(win); SaveGame.clear();
    UI.endWin = win; UI.screen = 'end'; UI.modal = null;
    announceUnlocks(Records.progress());
  };
  const fresh0 = Records.progress();               // 老存档：按新规则补发解锁，并同步商店锁定
  if (fresh0.length) setTimeout(() => announceUnlocks(fresh0), 600);
  if (!Records.isUnlocked(UI.selChar, Records.load())) UI.selChar = 'rivet';
  if (r.runs && !G.settings.tutorialDone) setSetting('tutorialDone', true);   // 老玩家不再显示新手引导
}

export function handleKey(code) {
  if (code === 'Escape' || code === 'KeyP') {
    if (UI.modal) { UI.modal = null; return; }
    if (G.state === 'playing') core.pauseGame();
    else if (G.state === 'paused') core.resumeGame();
  } else if (code === 'KeyM') toggleMute();
  else if (code === 'KeyR' && G.state === 'shop' && !UI.modal) reroll();
}
