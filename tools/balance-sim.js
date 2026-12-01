/* =========================================================
 *  数值平衡模拟器（开发用，只在浏览器里运行，不会打包进小游戏）
 *  用法：用本地服务器打开 index.html?sim ，在浏览器控制台运行：
 *    simRun('rivet', 'normal', true)        // 跑一局，打印每波详情
 *    simMany('rivet', 'normal', 10, 0.6)     // 跑 10 局，机器人走位水平 0.6，统计通关率
 *  机器人会自动走位躲避、随机买商店里买得起的东西，用来粗略检验难度曲线。
 * ========================================================= */
import { ARENA } from '../js/data.js';

const { G, core, UI, actions } = globalThis.__dev;
let skill = 1, taken = 0, minHp = Infinity, bought = 0;

function bot() {
  const W = G.W, p = W.player, j = G.joy;
  let vx = 0, vy = 0;
  for (const e of W.enemies) {
    const dx = p.x - e.x, dy = p.y - e.y, dd = dx * dx + dy * dy + 1;
    if (dd < 320 * 320) { const k = skill * (e.d.bar ? 3 : 1) * 4000 / dd, l = Math.sqrt(dd); vx += dx / l * k; vy += dy / l * k; }
  }
  for (const b of W.ebullets) {
    const dx = p.x - b.x, dy = p.y - b.y, dd = dx * dx + dy * dy + 1;
    if (dd < 150 * 150) { const k = skill * 3000 / dd, l = Math.sqrt(dd); vx += dx / l * k; vy += dy / l * k; }
  }
  vx += (ARENA.w / 2 - p.x) * 0.0025; vy += (ARENA.h / 2 - p.y) * 0.0025;
  if (skill < 1) { W.simWa = (W.simWa || 0) + (Math.random() - 0.5) * 0.3; vx += Math.cos(W.simWa) * (1 - skill); vy += Math.sin(W.simWa) * (1 - skill); }
  let best = null, bd = 200 * 200;
  for (const k of W.pickups) { const dx = k.x - p.x, dy = k.y - p.y, dd = dx * dx + dy * dy; if (dd < bd) { bd = dd; best = k; } }
  if (best) { const dx = best.x - p.x, dy = best.y - p.y, l = Math.hypot(dx, dy) || 1; vx += dx / l * 0.4; vy += dy / l * 0.4; }
  const l = Math.hypot(vx, vy);
  j.active = l > 0.05; j.dx = l ? vx / Math.max(1, l) : 0; j.dy = l ? vy / Math.max(1, l) : 0;
}

function shop() {
  while (G.state === 'levelup') actions.pickLevel(0);
  if (G.state !== 'shop') return;
  const run = G.run;
  bought = 0;
  for (let round = 0; round < 4; round++) {
    let any = false;
    for (let i = 0; i < 4; i++) {
      const o = run.shop[i];
      if (o && !o.sold && run.stardust >= o.price && actions.buy(i)) { any = true; bought++; }
    }
    if (run.stardust >= core.rerollPrice() + 30) actions.reroll(); else if (!any) break;
  }
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < run.weapons.length; i++) {
      const w = run.weapons[i];
      const j = run.weapons.findIndex((o, k) => k !== i && o.id === w.id && o.tier === w.tier);
      if (w.tier < 3 && j >= 0) { run.weapons.splice(j, 1); w.tier++; }
    }
  }
  UI.modal = null;
  actions.nextWave();
}

globalThis.simRun = function (charId = 'rivet', diff = 'normal', verbose = false, botSkill = 1) {
  skill = botSkill;
  const realGameOver = G.hooks.gameOver;
  G.hooks.gameOver = () => {};                       // 模拟时不写入玩家纪录
  G.hooks.onHurt = amount => { taken += amount; minHp = Math.min(minHp, G.W.player.hp); };
  core.newRun(charId, diff);
  core.startWave();
  const log = [];
  for (;;) {
    let steps = 0, peak = 0;
    taken = 0; minHp = Infinity;
    const run = G.run, k0 = run.kills, d0 = run.totalDust;
    while (G.state === 'playing' && steps < 60 * 400) { bot(); core.update(1 / 60); steps++; peak = Math.max(peak, G.W.enemies.length); }
    if (verbose) {
      log.push(`W${run.wave} ${G.state} 最低血${minHp === Infinity ? '-' : Math.ceil(minHp)}/${run.stats.maxHp} 受伤${taken} Lv${run.level} ` +
        `星屑+${run.totalDust - d0} 击杀+${run.kills - k0} 同屏峰值${peak} 上波购买${bought} 道具${Object.values(run.items).reduce((a, b) => a + b, 0)} 用时${Math.round(G.W.time)}s`);
    }
    if (G.state === 'gameover' || G.state === 'victory') break;
    shop();
  }
  const res = { win: G.state === 'victory', wave: G.run.wave, level: G.run.level };
  G.hooks.gameOver = realGameOver;
  G.hooks.onHurt = null;
  G.joy.active = false;
  if (verbose) console.log(log.join('\n'));
  actions.toMenu();
  return verbose ? log : res;
};

globalThis.simMany = function (charId = 'rivet', diff = 'normal', n = 10, botSkill = 1) {
  const waves = [];
  let wins = 0;
  for (let i = 0; i < n; i++) { const r = globalThis.simRun(charId, diff, false, botSkill); waves.push(r.wave); if (r.win) wins++; }
  const out = `${charId}/${diff}/走位${botSkill}: 通关 ${wins}/${n}，止步波次 [${waves.join(', ')}]`;
  console.log(out);
  return out;
};

console.log('平衡模拟器已加载：simRun(角色, 难度, 详细?, 走位) / simMany(角色, 难度, 局数, 走位)');
