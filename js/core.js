/* =========================================================
 *  星屑拾荒者 · 核心玩法（与平台、界面无关）
 *  一局数据 run、每波战场 W、战斗 / 刷怪 / 掉落 / 商店经济
 * ========================================================= */
import {
  ARENA, MAX_WAVE, MAX_ENEMIES, DIFFICULTIES, BASE_STATS, STAT_DEFS, CHARACTERS, WEAPONS, WEAPON_PRICE_MUL,
  ITEMS, ENEMIES, SPAWN_TABLE, TIER_COLORS, ELITE_TYPES, waveDuration, isBossWave, bossFor, eliteCount, spawnRate, enemyHpMul, enemyDmgMul,
  priceMul, dropRate, xpForLevel, setArenaForScreen, setStatus, enemySpdMul,
} from './data.js';
import { G } from './state.js';
import { Sfx } from './audio.js';
import { vibrate } from './platform.js';
import { TAU, rand, clamp, pick, tierVal, d2, weightedPick, lerpAngle, angDiff, segDist2, shuffle } from './util.js';

let run = null;   // 一局游戏的持久数据
let W = null;     // 当前这一波的战场
function setRun(r) { run = r; G.run = r; }
function setW(w) { W = w; G.W = w; }
export function clearRun() { setRun(null); }

/* ---------------- 一局的数据 ---------------- */
export function newRun(charId, diffKey) {
  setArenaForScreen(G.VW, G.VH);
  const ch = CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
  setRun({
    char: ch, diffKey, diff: DIFFICULTIES[diffKey] || DIFFICULTIES.normal,
    wave: 1, stardust: 0, totalDust: 0, xp: 0, level: 1, pendingLevels: 0,
    weapons: [], items: {}, bonus: {}, stats: null, special: {},
    kills: 0, time: 0, shop: [], rerolls: 0, lastHarvest: 0, lastInterest: 0, crateLog: [],
  });
  run.endless = false;                                   // 通关第 20 波后选择继续，就进入无尽模式
  (ch.weapons || [ch.weapon]).forEach(id => run.weapons.push(makeWeapon(id, 0)));
  (ch.items || []).forEach(id => { run.items[id] = (run.items[id] || 0) + 1; });
  recomputeStats();
}
/* 从存档恢复一局（存档只在波次之间保存，所以恢复后进入升级 / 商店） */
export function restoreRun(s) {
  newRun(s.char, s.diff);
  Object.assign(run, {
    wave: s.wave, endless: !!s.endless, stardust: s.stardust, totalDust: s.totalDust, xp: s.xp, level: s.level,
    pendingLevels: s.pendingLevels, items: { ...s.items }, bonus: { ...s.bonus }, kills: s.kills, time: s.time,
    shop: s.shop || [], rerolls: s.rerolls || 0, lastHarvest: s.lastHarvest || 0, lastInterest: s.lastInterest || 0,
    countedKills: s.countedKills || 0, countedDust: s.countedDust || 0,
  });
  run.weapons = s.weapons.map(([id, tier]) => makeWeapon(id, tier));
  recomputeStats();
  if (run.shop.length < 4) rollShop();
  G.state = 'between';
}
export function makeWeapon(id, tier) { return { id, tier, cd: 0, atk: null, aim: 0, bx: 0, by: 0, recoil: 0, ext: 0, slotA: 0 }; }
export function maxWeapons() { return run.char.maxWeapons || 6; }

export function recomputeStats() {
  const s = {};
  for (const d of STAT_DEFS) s[d.key] = 0;
  const add = m => { if (m) for (const k in m) s[k] = (s[k] || 0) + m[k]; };
  add(BASE_STATS); add(run.char.stats); add(run.bonus);
  if (run.char.meleePerWave) s.melee = (s.melee || 0) + run.char.meleePerWave * (run.wave - 1);   // 拳王：越打越强
  const sp = {};
  for (const id in run.items) {
    const n = run.items[id], it = ITEMS[id];
    if (!it || n <= 0) continue;
    for (const k in it.mods) s[k] += it.mods[k] * n;
    if (it.special) for (const k in it.special) sp[k] = (sp[k] || 0) + it.special[k] * n;
  }
  run.sets = setStatus(run.weapons.map(w => w.id));    // 武器套装加成
  for (const st of run.sets) add(st.mods);
  s.maxHp = Math.max(1, Math.round(s.maxHp));
  run.stats = s;
  run.special = sp;
}
export function canTakeItem(id) { const it = ITEMS[id]; return !it.max || (run.items[id] || 0) < it.max; }
export function addItem(id) {
  const before = run.stats.maxHp;
  run.items[id] = (run.items[id] || 0) + 1;
  recomputeStats();
  if (W && !W.demo && W.player && G.state === 'playing') {
    const p = W.player;
    if (run.stats.maxHp > before) p.hp += run.stats.maxHp - before;
    p.hp = Math.min(p.hp, run.stats.maxHp);
    const sp = ITEMS[id].special;
    if (sp && sp.turret) placeTurret();
    if (sp && sp.healTower) placeHealer();
    if (sp && sp.shield) p.shield = Math.min(p.shield + 1, run.special.shield);
  }
}

/* ---------------- 数值计算 ---------------- */
export function weaponRange(def) { const s = run.stats; return Math.max(40, def.range + (def.type === 'melee' ? s.range * 0.5 : s.range)); }
export function weaponCooldown(def, tier) { return def.cd[tier] / Math.max(0.25, 1 + run.stats.atkSpd / 100); }
export function dmgMultiplier() {
  const s = run.stats, sp = run.special;
  let m = 1 + s.dmgPct / 100;
  if (sp.rage && W && W.player && !W.demo && W.player.hp < s.maxHp * 0.5) m += 0.3 * sp.rage;
  if (sp.killStack && W && !W.demo) m += Math.min(0.35 * sp.killStack, (W.waveKills || 0) * 0.003 * sp.killStack);
  if (run.char.stillBonus && W && !W.demo && W.player && !W.player.moving) m += run.char.stillBonus / 100;   // 堡垒：站着不动加伤害
  return Math.max(0.1, m);
}
function critMult(def) { return (def.critMult || 2) + (run.char.critMultBonus || 0); }
export function weaponBaseDamage(def, tier) {
  const s = run.stats, sc = def.scale || {};
  return def.dmg[tier] + (sc.melee || 0) * s.melee + (sc.ranged || 0) * s.ranged + (sc.engineering || 0) * s.engineering;
}
export function weaponDamage(def, tier) { return Math.max(1, weaponBaseDamage(def, tier) * dmgMultiplier()); }
function critChance(def) { return run.stats.crit + (def.critBonus || 0); }
function structDamage(base, k) { return Math.max(1, Math.round(base + k * run.stats.engineering)); }
function pickupRadius() { return 70 * Math.max(0.3, 1 + run.stats.pickup / 100); }
function moveSpeed() { return 235 * Math.max(0.35, 1 + run.stats.speed / 100); }
function armorMult(a) { return a >= 0 ? 1 / (1 + a / 15) : 1 + -a / 15; }

/* ---------------- 商店经济 ---------------- */
function discountMul() { return 1 - (run.char.discount || 0); }
export function weaponPrice(id, tier) { return Math.max(1, Math.round(WEAPONS[id].price * WEAPON_PRICE_MUL[tier] * priceMul(run.wave) * discountMul())); }
export function itemPrice(id) { return Math.max(1, Math.round(ITEMS[id].price * priceMul(run.wave) * discountMul())); }
export function sellPrice(w) { return Math.max(1, Math.round(WEAPONS[w.id].price * WEAPON_PRICE_MUL[w.tier] * priceMul(run.wave) * 0.35)); }
export function rerollPrice() {
  if (run.char.freeReroll && run.rerolls < run.char.freeReroll) return 0;   // 骰子：每个商店头一次刷新免费
  const paid = run.rerolls - (run.char.freeReroll || 0);
  return Math.max(1, Math.floor(run.wave * 0.5) + 1) + paid * Math.max(1, Math.floor(run.wave / 3));
}

export function rollRarity() {
  const w = run.wave, lf = Math.max(0, 1 + run.stats.luck / 100);
  const p4 = w >= 8 ? Math.min(0.12, (w - 7) * 0.012) * lf : 0;
  const p3 = w >= 4 ? Math.min(0.3, (w - 3) * 0.025) * lf : 0;
  const p2 = w >= 2 ? Math.min(0.55, (w - 1) * 0.06) * lf : 0;
  const r = Math.random();
  if (r < p4) return 3;
  if (r < p4 + p3) return 2;
  if (r < p4 + p3 + p2) return 1;
  return 0;
}
function randomItemId(tier) {
  for (let t = tier; t >= 0; t--) {
    const pool = Object.keys(ITEMS).filter(id => ITEMS[id].rarity - 1 === t && canTakeItem(id) && !G.locked.has('i:' + id));
    if (pool.length) return pick(pool);
  }
  return 'battery';
}
function genOffer() {
  const tier = rollRarity();
  if (Math.random() < 0.38) {
    const only = run.char.onlyType;
    const entries = Object.keys(WEAPONS)
      .filter(id => !G.locked.has('w:' + id) && (!only || WEAPONS[id].type === only))
      .map(id => [id, run.weapons.some(w => w.id === id) ? 2.2 : 1]);
    const id = weightedPick(entries);
    return { kind: 'weapon', id, tier, price: weaponPrice(id, tier), locked: false, sold: false };
  }
  const id = randomItemId(tier);
  return { kind: 'item', id, tier: ITEMS[id].rarity - 1, price: itemPrice(id), locked: false, sold: false };
}
export function rollShop() {
  for (let i = 0; i < 4; i++) {
    const o = run.shop[i];
    if (o && o.locked && !o.sold) {
      o.price = o.kind === 'weapon' ? weaponPrice(o.id, o.tier) : itemPrice(o.id);
      continue;
    }
    run.shop[i] = genOffer();
  }
}

/* ---------------- 波次流程 ---------------- */
/* 本波精英：每个精英位随机挑一种，数量不超过种类数时互不重复 */
function pickElites(n) {
  const out = [];
  while (out.length < n) out.push(...shuffle(ELITE_TYPES.slice()));
  return out.slice(0, n);
}

export function startWave() {
  recomputeStats();
  const s = run.stats;
  const elites = pickElites(eliteCount(run.wave) || 0);
  setW({
    demo: false, time: 0, timer: isBossWave(run.wave) ? Infinity : waveDuration(run.wave), groupT: 0.6,
    player: {
      x: ARENA.w / 2, y: ARENA.h / 2, r: 17, hp: s.maxHp, iframe: 1.0, regenAcc: 0,
      face: 1, moving: false, walkT: 0, shield: run.special.shield || 0, shieldT: 0,
      dead: false, lastSteal: -1, hurtT: 0,
    },
    enemies: [], newEnemies: [], bullets: [], ebullets: [], pickups: [], markers: [], hazards: [],
    particles: [], texts: [], rings: [], beams: [], turrets: [], healers: [], healOrbs: [], vortices: [], mines: [], boomQ: [],
    freezeT: 12, drainT: 3,
    waveKills: 0, mineT: 1.5, droneAng: 0, dronePos: [], shake: 0, lastVib: -9,
    eliteTypes: elites,
    ending: false, endT: 0, eliteDone: false, bossDone: false, bossDead: false, winT: 0, deathT: 0,
    banner: {
      text: run.wave === MAX_WAVE ? '最终波' : (run.endless ? `无尽 · 第 ${run.wave} 波` : `第 ${run.wave} 波`),
      sub: isBossWave(run.wave) ? `击败${ENEMIES[bossFor(run.wave)].name}！` : (elites.length ? `精英来袭：${[...new Set(elites)].map(t => ENEMIES[t].name).join('、')}` : ''),
      t: 2.2,
    },
  });
  for (const w of run.weapons) { w.cd = rand(0.15, 0.5); w.atk = null; w.recoil = 0; w.ext = 0; w.aim = -Math.PI / 2; }
  for (let i = 0; i < (run.special.turret || 0); i++) placeTurret();
  for (let i = 0; i < (run.special.healTower || 0); i++) placeHealer();
  updateCamera(0, W.player.x, W.player.y, true);
  G.state = 'playing';
  if (G.hooks.waveStart) G.hooks.waveStart();
  Sfx.play('waveStart', 0);
}

function beginWaveEnd() {
  W.ending = true; W.endT = 1.3; W.timer = 0;
  for (const e of W.enemies) if (!e.dead) { e.dead = true; burst(e.x, e.y, e.d.color, 6, 120); }
  W.enemies.length = 0; W.newEnemies.length = 0; W.markers.length = 0;
  W.ebullets.length = 0; W.bullets.length = 0; W.hazards.length = 0; if (W.healOrbs) W.healOrbs.length = 0;
  W.banner = { text: `第 ${run.wave} 波 完成！`, sub: '', t: 1.4 };
  Sfx.play('waveEnd', 0);
}

function finishWave() {
  for (const k of W.pickups) collect(k, true);
  W.pickups.length = 0;
  const h = Math.round(run.stats.harvest);
  run.lastHarvest = h;
  if (h > 0) { run.stardust += h; run.totalDust += h; gainXP(h); }
  else if (h < 0) run.stardust = Math.max(0, run.stardust + h);
  run.lastInterest = 0;
  if (run.special.interest) {
    const add = Math.min(20 * run.special.interest, Math.floor(run.stardust * 0.1 * run.special.interest));
    run.stardust += add; run.lastInterest = add;
  }
  run.rerolls = 0;
  rollShop();
  G.state = 'between';
  resetJoy();
  if (G.hooks.afterWave) G.hooks.afterWave();
}

/* 通关后选择"继续"：本局转为无尽模式，照常结算这一波、进商店，然后从第 21 波继续 */
export function continueEndless() {
  if (G.state !== 'victory') return;
  run.endless = true;
  W.bossDead = false;
  finishWave();
}

function gameOver(win) {
  G.state = win ? 'victory' : 'gameover';
  resetJoy();
  if (G.hooks.gameOver) G.hooks.gameOver(win);
}

function resetJoy() { const j = G.joy; j.active = false; j.id = null; j.dx = 0; j.dy = 0; }

export function pauseGame() {
  if (G.state !== 'playing') return;
  G.state = 'paused';
  for (const k in G.keys) G.keys[k] = false;
  resetJoy();
  if (G.hooks.pause) G.hooks.pause();
}
export function resumeGame() {
  if (G.state !== 'paused') return;
  G.state = 'playing';
  if (G.hooks.resume) G.hooks.resume();
}

/* ---------------- 主更新 ---------------- */
export function update(dt) {
  W.time += dt; run.time += dt;
  const p = W.player;
  if (W.banner) { W.banner.t -= dt; if (W.banner.t <= 0) W.banner = null; }
  if (W.shake > 0) W.shake = Math.max(0, W.shake - dt * 30);

  if (!p.dead) updatePlayer(dt);
  if (!W.ending && !p.dead && !W.bossDead) {
    if (W.timer !== Infinity) W.timer -= dt;
    updateSpawns(dt);
  }
  updateMarkers(dt);
  if (!p.dead && !W.ending) { updateWeapons(dt); updateStructures(dt); }
  else if (!p.dead) idleWeapons(dt);                       // 波次收尾：武器和环绕无人机跟着角色走，只是不再攻击
  updateBullets(dt);
  updateEnemies(dt);
  updateEBullets(dt);
  updateHazards(dt);
  processBooms();
  if (W.newEnemies.length) { for (const e of W.newEnemies) W.enemies.push(e); W.newEnemies.length = 0; }
  W.enemies = W.enemies.filter(e => !e.dead);
  updatePickups(dt);
  updateEffects(dt);
  updateCamera(dt, p.x, p.y);

  if (p.dead) { W.deathT -= dt; if (W.deathT <= 0) gameOver(false); return; }
  if (W.bossDead) {
    W.winT -= dt;
    if (W.winT <= 0) {
      if (run.endless) { W.bossDead = false; beginWaveEnd(); }   // 无尽模式的 Boss 波：打完照常进商店
      else { gameOver(true); return; }
    } else return;
  }
  if (!W.ending && W.timer <= 0) beginWaveEnd();
  // 无尽模式的 Boss 波最多 150 秒：没打死就撤退，避免卡关
  if (!W.ending && run.endless && isBossWave(run.wave) && W.time > 150) {
    const b = W.enemies.find(e => e.d.boss);
    beginWaveEnd();
    if (b) W.banner = { text: `${b.d.name} 撤退了`, sub: '', t: 1.6 };
  }
  if (W.ending) { W.endT -= dt; if (W.endT <= 0) finishWave(); }
}

/* 镜头：跟随玩家；顶部给 HUD 多留出空间，避免玩家被血条挡住 */
export function updateCamera(dt, tx, ty, snap) {
  const Z = G.ZOOM, vw = G.VW / Z, vh = G.VH / Z, m = 70;
  const mTop = Math.max(m, (G.hudBottom || 0) / Z + 10);
  const cx = vw >= ARENA.w + m * 2 ? ARENA.w / 2 : clamp(tx, vw / 2 - m, ARENA.w - vw / 2 + m);
  const cy = vh >= ARENA.h + mTop + m ? ARENA.h / 2 - (mTop - m) / 2 : clamp(ty, vh / 2 - mTop, ARENA.h - vh / 2 + m);
  const k = snap ? 1 : Math.min(1, dt * 7);
  G.cam.x += (cx - G.cam.x) * k;
  G.cam.y += (cy - G.cam.y) * k;
}

/* ---------------- 玩家 ---------------- */
function updatePlayer(dt) {
  const p = W.player, s = run.stats, keys = G.keys, joy = G.joy;
  let mx = 0, my = 0;
  if (keys.KeyA || keys.ArrowLeft) mx -= 1;
  if (keys.KeyD || keys.ArrowRight) mx += 1;
  if (keys.KeyW || keys.ArrowUp) my -= 1;
  if (keys.KeyS || keys.ArrowDown) my += 1;
  if (joy.active) { mx += joy.dx; my += joy.dy; }
  const len = Math.hypot(mx, my);
  if (len > 1) { mx /= len; my /= len; }
  const sp = moveSpeed();
  p.x = clamp(p.x + mx * sp * dt, p.r, ARENA.w - p.r);
  p.y = clamp(p.y + my * sp * dt, p.r, ARENA.h - p.r);
  p.moving = len > 0.1;
  if (p.moving) { p.walkT += dt * 12; if (Math.abs(mx) > 0.1) p.face = Math.sign(mx); }
  if (p.iframe > 0) p.iframe -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (s.regen > 0 && p.hp < s.maxHp) {
    p.regenAcc += s.regen * 0.1 * dt;
    if (p.regenAcc >= 1) { const n = Math.floor(p.regenAcc); p.regenAcc -= n; heal(n); }
  }
  if (run.special.hpDrain) {      // 超载核心：持续流失生命，但不会因此死亡
    W.drainT -= dt;
    if (W.drainT <= 0) { W.drainT = 3 / run.special.hpDrain; if (p.hp > 1) { p.hp--; addText(p.x, p.y - 30, '-1', '#ff8a80', 12); } }
  }
  const sm = run.special.shield || 0;
  if (sm > 0 && p.shield < sm) {
    p.shieldT += dt;
    if (p.shieldT >= 8) { p.shieldT = 0; p.shield++; }
  }
}

function heal(n) {
  const p = W.player, max = run.stats.maxHp;
  if (p.dead || p.hp >= max) return;
  const v = Math.min(n, max - p.hp);
  p.hp += v;
  addText(p.x + rand(-8, 8), p.y - 30, '+' + Math.round(v), '#7CFFB2', 15, 0.8, 'heal');
}

function hurtPlayer(dmg, src) {
  const p = W.player, s = run.stats;
  if (p.dead || p.iframe > 0 || W.ending || W.bossDead) return;
  if (Math.random() * 100 < Math.min(60, s.dodge)) {
    p.iframe = 0.25;
    addText(p.x, p.y - 30, '闪避', '#9be7ff', 15);
    Sfx.play('dodge');
    return;
  }
  if (p.shield > 0) {
    p.shield--; p.shieldT = 0; p.iframe = 0.4;
    W.rings.push({ x: p.x, y: p.y, r: 20, maxR: 60, life: 0.35, max: 0.35, color: '#80deea', width: 4 });
    addText(p.x, p.y - 30, '护盾', '#80deea', 15);
    Sfx.play('shield');
    return;
  }
  if (src && run.char.blockMul) dmg *= run.char.blockMul;          // 拳王格挡：被怪物身体撞到时减伤
  const amount = Math.max(1, Math.round(dmg * armorMult(s.armor)));
  p.hp -= amount; p.iframe = 0.45; p.hurtT = 0.2;
  W.hurtFlash = 0.35;
  W.shake = Math.max(W.shake, 7);
  addText(p.x, p.y - 30, '-' + amount, '#ff5252', 21, 0.85, 'hurt');
  Sfx.play('hurt');
  burst(p.x, p.y, '#ff6b6b', 8, 160);
  if (G.settings.vibrate && W.time - W.lastVib > 0.25) { W.lastVib = W.time; vibrate(); }
  if (G.hooks.onHurt) G.hooks.onHurt(amount, src);
  if (src && !src.dead && run.special.thorns) {
    const t = Math.round((4 + Math.max(0, s.armor) * 1.5 + run.wave * 0.6) * run.special.thorns);
    damageEnemy(src, Math.max(1, t), {});
  }
  if (p.hp <= 0) {
    if ((run.items.phoenix || 0) > 0) revive();
    else {
      p.hp = 0; p.dead = true; W.deathT = 1.6; W.shake = 14;
      burst(p.x, p.y, run.char.color, 40, 320); burst(p.x, p.y, '#ffffff', 16, 200);
      Sfx.play('death', 0);
    }
  }
}

function revive() {
  const p = W.player;
  run.items.phoenix--;
  if (run.items.phoenix <= 0) delete run.items.phoenix;
  recomputeStats();
  p.hp = run.stats.maxHp; p.iframe = 2.2;
  for (const e of W.enemies) {
    if (e.dead) continue;
    const dd = Math.hypot(e.x - p.x, e.y - p.y) || 1;
    if (dd < 280) {
      const kr = 1 - (e.d.knockRes || 0) * 0.7;
      e.kx += (e.x - p.x) / dd * 900 * kr; e.ky += (e.y - p.y) / dd * 900 * kr;
      damageEnemy(e, Math.round(15 + run.wave * 3), {});
    }
  }
  W.ebullets.length = 0;
  W.rings.push({ x: p.x, y: p.y, r: 30, maxR: 280, life: 0.6, max: 0.6, color: '#ffab40', width: 8 });
  burst(p.x, p.y, '#ffab40', 40, 400); burst(p.x, p.y, '#fff3c4', 20, 250);
  W.banner = { text: '凤凰涅槃！', sub: '满血复活', t: 1.6 };
  W.shake = 12;
  Sfx.play('levelup', 0);
}

/* ---------------- 刷怪 ---------------- */
/* 刷怪点优先放在当前画面之内，竖屏时玩家能看到刷怪预警 */
function randomSpawnPos(minD = 260) {
  const p = W.player, Z = G.ZOOM;
  const hw = G.VW / Z / 2 - 30, hh = G.VH / Z / 2 - 30;
  const x0 = Math.max(50, G.cam.x - hw), x1 = Math.min(ARENA.w - 50, G.cam.x + hw);
  const y0 = Math.max(50, G.cam.y - hh + (G.hudBottom || 0) / Z), y1 = Math.min(ARENA.h - 50, G.cam.y + hh);
  for (let i = 0; i < 30; i++) {
    const inView = i < 20 && x1 > x0 && y1 > y0;
    const x = inView ? rand(x0, x1) : rand(50, ARENA.w - 50);
    const y = inView ? rand(y0, y1) : rand(50, ARENA.h - 50);
    if (d2(x, y, p.x, p.y) > minD * minD) return { x, y };
  }
  return { x: p.x < ARENA.w / 2 ? ARENA.w - 80 : 80, y: p.y < ARENA.h / 2 ? ARENA.h - 80 : 80 };
}
function countType(t) {
  let n = 0;
  for (const e of W.enemies) if (e.type === t && !e.dead) n++;
  for (const m of W.markers) if (m.type === t) n++;
  return n;
}
function pickEnemyType() {
  const w = run.wave;
  let t = weightedPick(SPAWN_TABLE.filter(e => w >= e[2]).map(e => [e[0], e[1]]));
  if (t === 'hive' && countType('hive') >= 3) t = 'crawler';
  return t;
}
function addMarker(x, y, type, t) { W.markers.push({ x, y, type, t, max: t }); }

function updateSpawns(dt) {
  const w = run.wave, p = W.player;
  if (isBossWave(w) && !W.bossDone && W.time > 1.2) {
    W.bossDone = true;
    addMarker(ARENA.w / 2, p.y > ARENA.h / 2 ? 220 : ARENA.h - 220, bossFor(w), 2.0);
    Sfx.play('boss', 0);
  }
  const elites = eliteCount(w);
  if (elites && !W.eliteDone && W.time > 4) {
    W.eliteDone = true;
    const types = W.eliteTypes || pickElites(elites);
    for (let i = 0; i < elites; i++) { const pos = randomSpawnPos(380); addMarker(pos.x, pos.y, types[i] || 'elite', 1.8); }
    Sfx.play('boss', 0);
  }
  W.groupT -= dt;
  if (W.groupT > 0) return;
  const interval = rand(1.1, 1.9);
  W.groupT = interval;
  let rate = spawnRate(w) * run.diff.rate;
  if (isBossWave(w)) rate *= 0.4;
  rate *= 0.55 + 0.45 * Math.min(1, W.time / 8);
  const alive = W.enemies.length + W.markers.length;
  if (alive >= MAX_ENEMIES) return;
  let count = Math.max(1, Math.round(rate * interval * rand(0.8, 1.25)));
  count = Math.min(count, MAX_ENEMIES - alive);
  const c = randomSpawnPos();
  const spread = 40 + count * 6;
  for (let i = 0; i < count; i++) {
    const x = clamp(c.x + rand(-spread, spread), 30, ARENA.w - 30);
    const y = clamp(c.y + rand(-spread, spread), 30, ARENA.h - 30);
    addMarker(x, y, pickEnemyType(), rand(0.75, 1.05));
  }
}

function updateMarkers(dt) {
  if (!W.markers.length) return;
  for (const m of W.markers) { m.t -= dt; if (m.t <= 0) { spawnEnemy(m.type, m.x, m.y); m.done = true; } }
  W.markers = W.markers.filter(m => !m.done);
}

function spawnEnemy(type, x, y, opt = {}) {
  const d = ENEMIES[type], w = run.wave;
  // Boss 在无尽模式里生命成长放缓（按第 20 波计算，每多 10 波 +30%），避免打不死卡住
  const hpMul = d.boss ? enemyHpMul(Math.min(w, MAX_WAVE)) * (1 + 0.3 * Math.max(0, w - MAX_WAVE) / 10) : enemyHpMul(w);
  const hp = Math.max(1, Math.round((d.hp + d.hpPer * (w - 1)) * hpMul * run.diff.hp * (opt.hpMul || 1)));
  const e = {
    type, d, x, y, r: d.r, hp, maxHp: hp,
    dmg: Math.max(1, Math.round((d.dmg + d.dmgPer * (w - 1)) * enemyDmgMul(w) * run.diff.dmg)),
    spd: d.spd * enemySpdMul(w) * rand(0.9, 1.1), vx: 0, vy: 0, kx: 0, ky: 0, flash: 0, slow: 0, slowAmt: 0,
    t: rand(0, 10), seed: rand(0, TAU), cd: rand(1, 2.5), cd2: 4, cd3: 3, cd4: 1.5,
    state: 'move', st: 0, cx: 1, cy: 0, dirSign: Math.random() < 0.5 ? -1 : 1, wa: rand(0, TAU),
    face: 0, spawnT: 0.25, phase: 1, spa: 0, spiralT: 0, spiralAcc: 0,
    dropChance: opt.dropChance != null ? opt.dropChance : d.dropChance,
  };
  e.face = Math.atan2(W.player.y - y, W.player.x - x);
  W.newEnemies.push(e);
  return e;
}

/* ---------------- 敌人 ---------------- */
function fireEnemyBullet(x, y, ang, spd, dmg, r = 7, color = '#ff4fa3') {
  if (W.ebullets.length > 500) return;
  const b = { x, y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, dmg, r, life: 7, color };
  W.ebullets.push(b);
  return b;
}
function radial(e, n, spd, dmg, off = 0, color) {
  for (let i = 0; i < n; i++) fireEnemyBullet(e.x, e.y, off + i * TAU / n, spd, dmg, 8, color);
  Sfx.play('eshoot');
}

function updateEnemies(dt) {
  const p = W.player;
  for (const e of W.enemies) {
    if (e.dead) continue;
    e.t += dt;
    if (e.flash > 0) e.flash -= dt;
    if (e.hitT > 0) e.hitT -= dt;
    if (e.spawnT > 0) e.spawnT -= dt;
    let slowF = 1;
    if (e.slow > 0) { e.slow -= dt; slowF = 1 - e.slowAmt; } else e.slowAmt = 0;
    if (e.burn > 0) {             // 灼烧：每 0.5 秒结算一次
      e.burn -= dt; e.burnAcc = (e.burnAcc || 0) + dt;
      if (e.burnAcc >= 0.5) {
        e.burnAcc -= 0.5;
        damageEnemy(e, Math.max(1, Math.round(e.burnDmg * 0.5)), { burn: true });
        if (e.dead) continue;
      }
    }
    const dx = p.x - e.x, dy = p.y - e.y, d = Math.hypot(dx, dy) || 1;
    const ux = dx / d, uy = dy / d;
    const spd = e.spd * slowF;
    e.face = Math.atan2(uy, ux);
    let vx = 0, vy = 0;
    switch (e.d.ai) {
      case 'warden': {   // 熔岩巨甲：缓慢逼近，在玩家脚下砸地（红圈预警），并放环形弹幕
        const ph = e.hp / e.maxHp > 0.5 ? 1 : 2;
        if (ph > e.phase) { e.phase = ph; W.banner = { text: '熔岩巨甲进入暴怒！', sub: '', t: 1.8 }; W.shake = 10; Sfx.play('boss', 0); }
        const sp = spd * (ph === 2 ? 1.3 : 1);
        vx = ux * sp; vy = uy * sp;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = ph === 2 ? 2.3 : 3.3;
          const n = ph === 2 ? 3 : 1;
          for (let k = 0; k < n; k++) {
            const ox = k ? rand(-150, 150) : 0, oy = k ? rand(-150, 150) : 0;
            W.hazards.push({ x: clamp(p.x + ox, 30, ARENA.w - 30), y: clamp(p.y + oy, 30, ARENA.h - 30), r: 105, t: 1.1, max: 1.1, dmg: e.dmg });
          }
          Sfx.play('eshoot', 0);
        }
        e.cd2 -= dt;
        if (e.cd2 <= 0) { e.cd2 = ph === 2 ? 2.2 : 3.0; radial(e, ph === 2 ? 16 : 12, 170, Math.max(1, Math.ceil(e.dmg * 0.6)), rand(0, TAU), '#ff8a3d'); }
        break;
      }
      case 'carrier': {  // 虫群母舰：保持距离，发射追踪孢子，并不断召唤小虫
        const ph = e.hp / e.maxHp > 0.5 ? 1 : 2;
        if (ph > e.phase) { e.phase = ph; W.banner = { text: '虫群母舰释放全部孢子！', sub: '', t: 1.8 }; W.shake = 10; Sfx.play('boss', 0); }
        if (d > 380) { vx = ux * spd; vy = uy * spd; }
        else if (d < 260) { vx = -ux * spd; vy = -uy * spd; }
        else { vx = -uy * spd * 0.7 * e.dirSign; vy = ux * spd * 0.7 * e.dirSign; }
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = ph === 2 ? 1.2 : 1.8;
          const a = Math.atan2(uy, ux), bdmg = Math.max(1, Math.ceil(e.dmg * 0.6));
          for (let k = -1; k <= 1; k++) {
            const b = fireEnemyBullet(e.x, e.y, a + k * 0.4, 150, bdmg, 9, '#9be37f');
            if (b) { b.homing = 1.5; b.life = 5; }
          }
          Sfx.play('eshoot');
        }
        e.cd2 -= dt;
        if (e.cd2 <= 0) {
          e.cd2 = ph === 2 ? 4 : 5.5;
          for (let k = 0; k < 2 + ph * 2; k++) spawnEnemy(Math.random() < 0.5 ? 'darter' : 'mini', e.x + rand(-70, 70), e.y + rand(-70, 70), { dropChance: 0.4 });
        }
        break;
      }
      case 'bomber': {   // 自爆虫：靠近后停下引信闪烁，然后范围爆炸
        if (e.state === 'move') {
          vx = ux * spd; vy = uy * spd;
          if (d < 85) { e.state = 'fuse'; e.st = 0.7; }
        } else {
          e.st -= dt;
          if (e.st <= 0) {
            e.dead = true;
            const R = 95;
            if (!p.dead && d < R + p.r) hurtPlayer(e.dmg, null);
            W.rings.push({ x: e.x, y: e.y, r: 15, maxR: R, life: 0.35, max: 0.35, color: '#ff7a3d', width: 7 });
            burst(e.x, e.y, '#ff9a3d', 22, 300); burst(e.x, e.y, '#fff1d6', 8, 160);
            W.shake = Math.max(W.shake, 6);
            Sfx.play('explode');
          }
        }
        break;
      }
      case 'sniper': {   // 狙击虫：远远保持距离，激光瞄准 1 秒后打出高速子弹
        if (e.state === 'aim') {
          e.st -= dt;
          if (e.st > 0.5) { e.cx = ux; e.cy = uy; }           // 最后 0.5 秒锁定方向，给玩家躲的机会
          if (e.st <= 0) {
            e.state = 'move'; e.cd = rand(3.6, 4.8);
            fireEnemyBullet(e.x + e.cx * e.r, e.y + e.cy * e.r, Math.atan2(e.cy, e.cx), 440, e.dmg, 6, '#ff3d3d');
            Sfx.play('rail', 0.1);
          }
        } else {
          if (d > 480) { vx = ux * spd; vy = uy * spd; }
          else if (d < 360) { vx = -ux * spd; vy = -uy * spd; }
          else { vx = -uy * spd * 0.5 * e.dirSign; vy = ux * spd * 0.5 * e.dirSign; }
          e.cd -= dt;
          if (e.cd <= 0 && d < 620 && !p.dead) { e.state = 'aim'; e.st = 1.0; e.cx = ux; e.cy = uy; }
        }
        break;
      }
      case 'burrow': {   // 钻地虫：地下（无法被攻击）快速逼近，在脚边钻出，过一会再钻回去
        if (e.state === 'move') e.state = 'under';
        if (e.state === 'under') {
          e.hidden = true;
          vx = ux * spd * 1.35; vy = uy * spd * 1.35;
          if (d < 55) { e.state = 'emerge'; e.st = 0.55; }
        } else if (e.state === 'emerge') {
          e.st -= dt;
          if (e.st <= 0) { e.state = 'up'; e.st = 3.5; e.hidden = false; burst(e.x, e.y, '#8a6a4a', 12, 160); }
        } else {
          vx = ux * spd * 0.6; vy = uy * spd * 0.6;
          e.st -= dt;
          if (e.st <= 0) { e.state = 'under'; burst(e.x, e.y, '#8a6a4a', 10, 120); }
        }
        break;
      }
      case 'ranged': {
        if (d > 330) { vx = ux * spd; vy = uy * spd; }
        else if (d < 220) { vx = -ux * spd; vy = -uy * spd; }
        else { vx = -uy * spd * 0.6 * e.dirSign; vy = ux * spd * 0.6 * e.dirSign; }
        e.cd -= dt;
        if (e.cd <= 0 && d < 520 && !p.dead) {
          e.cd = rand(2.0, 2.8);
          fireEnemyBullet(e.x + ux * e.r, e.y + uy * e.r, e.face, 230, Math.max(1, Math.ceil(e.dmg * 0.8)), 7, '#e57cff');
          Sfx.play('eshoot');
        }
        break;
      }
      case 'charger': {
        if (e.state === 'move') {
          vx = ux * spd; vy = uy * spd;
          e.cd -= dt;
          if (e.cd <= 0 && d < 380) { e.state = 'aim'; e.st = 0.65; e.cx = ux; e.cy = uy; }
        } else if (e.state === 'aim') {
          e.st -= dt;
          if (e.st <= 0) { e.state = 'dash'; e.st = 0.45; }
        } else {
          vx = e.cx * 620 * slowF; vy = e.cy * 620 * slowF;
          e.st -= dt;
          if (e.st <= 0) { e.state = 'move'; e.cd = rand(2.5, 3.5); }
        }
        break;
      }
      case 'hive': {
        e.wa += rand(-1.5, 1.5) * dt;
        vx = Math.cos(e.wa) * spd; vy = Math.sin(e.wa) * spd;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = 4.5;
          if (W.enemies.length + W.newEnemies.length < MAX_ENEMIES) {
            for (let k = 0; k < 2; k++) spawnEnemy('crawler', e.x + rand(-30, 30), e.y + rand(-30, 30), { dropChance: 0.35 });
            W.rings.push({ x: e.x, y: e.y, r: e.r, maxR: e.r + 30, life: 0.3, max: 0.3, color: e.d.color, width: 3 });
          }
        }
        break;
      }
      case 'elite': {
        vx = ux * spd; vy = uy * spd;
        e.cd -= dt;
        if (e.cd <= 0) { e.cd = 3.2; radial(e, 12, 190, Math.max(1, Math.ceil(e.dmg * 0.7)), rand(0, TAU), '#ffd740'); }
        break;
      }
      case 'mantis': {   // 暗影螳螂：红线预警后连续冲锋 2 次
        if (e.state === 'move') {
          vx = ux * spd; vy = uy * spd;
          e.cd -= dt;
          if (e.cd <= 0 && d < 420) { e.state = 'aim'; e.st = 0.6; e.cx = ux; e.cy = uy; e.dashN = 2; }
        } else if (e.state === 'aim') {
          e.st -= dt;
          if (e.st > 0.25) { e.cx = ux; e.cy = uy; }               // 最后 0.25 秒锁定方向
          if (e.st <= 0) { e.state = 'dash'; e.st = 0.28; Sfx.play('melee', 0.05); }
        } else {
          vx = e.cx * 640 * slowF; vy = e.cy * 640 * slowF;
          e.st -= dt;
          if (e.st <= 0) {
            if (--e.dashN > 0) { e.state = 'aim'; e.st = 0.55; e.cx = ux; e.cy = uy; }
            else { e.state = 'move'; e.cd = rand(3.5, 4.5); }
          }
        }
        break;
      }
      case 'mortar': {   // 炮击甲虫：保持距离，向玩家周围砸下 2 发炮弹（红圈预警）
        if (d > 430) { vx = ux * spd; vy = uy * spd; }
        else if (d < 300) { vx = -ux * spd; vy = -uy * spd; }
        else { vx = -uy * spd * 0.6 * e.dirSign; vy = ux * spd * 0.6 * e.dirSign; }
        e.cd -= dt;
        if (e.cd <= 0 && !p.dead) {
          e.cd = rand(3.3, 3.9);
          for (let k = 0; k < 2; k++) {
            const ox = k ? rand(-130, 130) : 0, oy = k ? rand(-130, 130) : 0;
            W.hazards.push({ x: clamp(p.x + ox, 30, ARENA.w - 30), y: clamp(p.y + oy, 30, ARENA.h - 30), r: 72, t: 1.2 + k * 0.15, max: 1.2 + k * 0.15, dmg: Math.max(1, Math.ceil(e.dmg * 0.8)) });
          }
          W.rings.push({ x: e.x, y: e.y, r: e.r * 0.5, maxR: e.r + 22, life: 0.25, max: 0.25, color: '#ffb74d', width: 4 });
          Sfx.play('rocket', 0.05);
        }
        break;
      }
      case 'brood': {    // 育母虫：慢慢逼近，定期产下小虫，并朝玩家喷出扇形酸液
        vx = ux * spd; vy = uy * spd;
        e.cd -= dt;
        if (e.cd <= 0) {
          e.cd = 4;
          if (W.enemies.length + W.newEnemies.length < MAX_ENEMIES) {
            for (let k = 0; k < 3; k++) spawnEnemy(k ? 'mini' : 'crawler', e.x + rand(-40, 40), e.y + rand(-40, 40), { dropChance: 0.3 });
            W.rings.push({ x: e.x, y: e.y, r: e.r, maxR: e.r + 34, life: 0.3, max: 0.3, color: e.d.color, width: 3 });
          }
        }
        e.cd2 -= dt;
        if (e.cd2 <= 0 && d < 520 && !p.dead) {
          e.cd2 = 2.8;
          const a = Math.atan2(uy, ux), bd = Math.max(1, Math.ceil(e.dmg * 0.7));
          for (let k = -2; k <= 2; k++) fireEnemyBullet(e.x + ux * e.r, e.y + uy * e.r, a + k * 0.22, 200, bd, 8, '#b6ff5c');
          Sfx.play('eshoot');
        }
        break;
      }
      case 'jelly': {    // 星核水母：绕着玩家漂浮，持续放出三臂螺旋弹幕，每 5 秒停一下换方向
        if (d > 330) { vx = ux * spd; vy = uy * spd; }
        else if (d < 220) { vx = -ux * spd; vy = -uy * spd; }
        else { vx = -uy * spd * 0.7 * e.dirSign; vy = ux * spd * 0.7 * e.dirSign; }
        e.cd -= dt;
        if (e.cd <= -1.2) { e.cd = 3.8; e.dirSign = -e.dirSign; }   // 发射 3.8 秒，停 1.2 秒
        if (e.cd > 0) {
          e.spiralT -= dt;
          if (e.spiralT <= 0) {
            e.spiralT = 0.2; e.spa += 0.36 * e.dirSign;
            const bd = Math.max(1, Math.ceil(e.dmg * 0.6));
            for (let k = 0; k < 3; k++) { const b = fireEnemyBullet(e.x, e.y, e.spa + k * TAU / 3, 150, bd, 7, '#7fe9ff'); if (b) b.life = 4.5; }
          }
        }
        break;
      }
      case 'boss': {
        const v = bossAI(e, dt, ux, uy, slowF);
        vx = v[0]; vy = v[1];
        break;
      }
      default: {
        const wob = Math.sin(e.t * 3 + e.seed) * 0.3;
        vx = (ux - uy * wob) * spd; vy = (uy + ux * wob) * spd;
      }
    }
    e.vx = vx; e.vy = vy;
    e.x += (vx + e.kx) * dt; e.y += (vy + e.ky) * dt;
    const kd = Math.exp(-10 * dt); e.kx *= kd; e.ky *= kd;
    e.x = clamp(e.x, e.r * 0.5, ARENA.w - e.r * 0.5);
    e.y = clamp(e.y, e.r * 0.5, ARENA.h - e.r * 0.5);
    if (!p.dead && e.spawnT <= 0 && !e.hidden) {
      const lim = e.r + p.r - 4;
      if (d2(e.x, e.y, p.x, p.y) < lim * lim) hurtPlayer(e.dmg, e);
    }
  }
  separate();
}

function bossAI(e, dt, ux, uy, slowF) {
  const f = e.hp / e.maxHp;
  const ph = f > 0.66 ? 1 : f > 0.33 ? 2 : 3;
  if (ph > e.phase) {
    e.phase = ph;
    W.banner = { text: ph === 2 ? '虫后被激怒了！' : '虫后陷入狂暴！', sub: '', t: 1.8 };
    W.rings.push({ x: e.x, y: e.y, r: e.r, maxR: 260, life: 0.6, max: 0.6, color: '#e040fb', width: 8 });
    W.shake = 10;
    Sfx.play('boss', 0);
  }
  const bdmg = Math.max(1, Math.ceil(e.dmg * 0.6));
  let vx = 0, vy = 0;
  if (e.state === 'aim') {
    e.st -= dt;
    if (e.st <= 0) { e.state = 'dash'; e.st = 0.6; }
  } else if (e.state === 'dash') {
    vx = e.cx * 560; vy = e.cy * 560;
    e.st -= dt;
    if (e.st <= 0) e.state = 'move';
  } else {
    const sp = e.spd * (ph === 3 ? 1.4 : 1) * slowF;
    vx = ux * sp; vy = uy * sp;
  }
  e.cd -= dt;
  if (e.cd <= 0) { e.cd = [0, 2.8, 2.3, 1.9][ph]; radial(e, [0, 14, 18, 22][ph], 185 + ph * 15, bdmg, rand(0, TAU), '#ff6bd6'); }
  e.cd2 -= dt;
  if (e.cd2 <= 0) {
    e.cd2 = 6.5;
    for (let k = 0; k < 2 + ph; k++) {
      spawnEnemy(ph >= 2 && Math.random() < 0.4 ? 'darter' : 'crawler', e.x + rand(-90, 90), e.y + rand(-90, 90), { dropChance: 0.5 });
    }
  }
  if (ph >= 2) {
    if (e.spiralT > 0) {
      e.spiralT -= dt; e.spiralAcc += dt;
      while (e.spiralAcc > 0.11) {
        e.spiralAcc -= 0.11; e.spa += 0.42;
        fireEnemyBullet(e.x, e.y, e.spa, 210, bdmg, 7, '#ff80ff');
        fireEnemyBullet(e.x, e.y, e.spa + Math.PI, 210, bdmg, 7, '#ff80ff');
      }
    } else if (e.state === 'move') {
      e.cd3 -= dt;
      if (e.cd3 <= 0) {
        e.cd3 = ph === 3 ? 4.5 : 6;
        if (Math.random() < 0.5) e.spiralT = 2.4;
        else { e.state = 'aim'; e.st = 0.8; e.cx = ux; e.cy = uy; }
      }
    }
  }
  if (ph === 3) {
    e.cd4 -= dt;
    if (e.cd4 <= 0) {
      e.cd4 = 1.5;
      const a = Math.atan2(uy, ux);
      for (let k = -1; k <= 1; k++) fireEnemyBullet(e.x, e.y, a + k * 0.18, 300, bdmg, 7, '#ff5252');
    }
  }
  return [vx, vy];
}

export function separate() {
  const es = W.enemies, n = es.length;
  for (let i = 0; i < n; i++) {
    const a = es[i];
    if (a.dead) continue;
    for (let j = i + 1; j < n; j++) {
      const b = es[j];
      if (b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y, lim = a.r + b.r;
      const dd = dx * dx + dy * dy;
      if (dd >= lim * lim || dd < 0.0001) continue;
      const dist = Math.sqrt(dd), o = (lim - dist) * 0.5, nx = dx / dist, ny = dy / dist;
      const ma = a.r * a.r, mb = b.r * b.r, fa = mb / (ma + mb), fb = ma / (ma + mb);
      a.x -= nx * o * fa; a.y -= ny * o * fa;
      b.x += nx * o * fb; b.y += ny * o * fb;
    }
  }
}

/* 地面砸击：预警结束时玩家还在圈里就受伤 */
function updateHazards(dt) {
  if (!W.hazards.length) return;
  const p = W.player;
  for (const h of W.hazards) {
    h.t -= dt;
    if (h.t > 0) continue;
    h.done = true;
    const lim = h.r + p.r * 0.5;
    if (!p.dead && d2(h.x, h.y, p.x, p.y) < lim * lim) hurtPlayer(h.dmg, null);
    W.rings.push({ x: h.x, y: h.y, r: 20, maxR: h.r, life: 0.35, max: 0.35, color: '#ff7a3d', width: 8 });
    burst(h.x, h.y, '#ff8a3d', 18, 260);
    W.shake = Math.max(W.shake, 6);
    Sfx.play('slam', 0.05);
  }
  W.hazards = W.hazards.filter(h => !h.done);
}

function updateEBullets(dt) {
  const p = W.player;
  for (const b of W.ebullets) {
    if (b.homing && !p.dead) {   // 追踪孢子：每秒最多转 homing 弧度
      const a = Math.atan2(b.vy, b.vx), sp = Math.hypot(b.vx, b.vy);
      const na = a + clamp(angDiff(a, Math.atan2(p.y - b.y, p.x - b.x)), -b.homing * dt, b.homing * dt);
      b.vx = Math.cos(na) * sp; b.vy = Math.sin(na) * sp;
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
    if (b.life <= 0 || b.x < -40 || b.y < -40 || b.x > ARENA.w + 40 || b.y > ARENA.h + 40) { b.dead = true; continue; }
    if (!p.dead) {
      const lim = b.r + p.r - 5;
      if (d2(b.x, b.y, p.x, p.y) < lim * lim) { hurtPlayer(b.dmg, null); b.dead = true; }
    }
  }
  W.ebullets = W.ebullets.filter(b => !b.dead);
}

/* ---------------- 伤害与击杀 ---------------- */
function damageEnemy(e, dmg, o = {}) {
  if (e.dead) return;
  e.hp -= dmg; e.flash = 0.1;
  const ha = (o.kx || o.ky) ? Math.atan2(o.ky, o.kx) : rand(0, TAU);
  if (o.kx || o.ky) {
    const kr = 1 - (e.d.knockRes || 0);
    e.kx += o.kx * 25 * kr; e.ky += o.ky * 25 * kr;
  }
  if (!o.burn) {
    e.hitT = 0.14; e.hitA = ha;                                   // 受击：挤压 + 后仰（render 里用）
    const hits = W.hits || (W.hits = []);
    if (hits.length < (G.fxLevel ? 12 : 40)) {                    // 命中火花：落在敌人朝向子弹的一侧
      const l = o.crit ? 0.18 : 0.13;
      hits.push({ x: e.x - Math.cos(ha) * e.r * 0.55, y: e.y - Math.sin(ha) * e.r * 0.55, a: ha, life: l, max: l, s: o.crit ? 1.7 : 1, c: o.crit ? '#ffd54f' : '#ffffff' });
    }
  }
  if (G.settings.dmgNums) dmgText(e, dmg, o.crit ? 'crit' : o.burn ? 'burn' : 'dmg');
  if (o.lifesteal) tryLifesteal();
  if (!o.burn) Sfx.play('hit');
  if (e.hp <= 0) killEnemy(e);
}

function tryLifesteal() {
  const ls = run.stats.lifesteal, p = W.player;
  if (ls <= 0 || p.dead || p.hp >= run.stats.maxHp || W.time - p.lastSteal < 0.1) return;
  if (Math.random() * 100 < ls) { p.lastSteal = W.time; heal(1); }
}

function killEnemy(e) {
  e.dead = true;
  run.kills++; W.waveKills++;
  burst(e.x, e.y, e.d.color, (8 + e.r / 3) | 0, 200);
  if (W.rings.length < 30) W.rings.push({ x: e.x, y: e.y, r: e.r * 0.5, maxR: e.r * 1.7 + 8, life: 0.22, max: 0.22, color: '#ffffff', width: 3 });
  if (!G.fxLevel) puff(e.x, e.y, e.d.dark, e.r, e.r > 30 ? 5 : 2);
  if (W.rings.length < 80) W.rings.push({ x: e.x, y: e.y, r: e.r * 0.4, maxR: e.r * 1.7, life: 0.18, max: 0.18, color: '#fff1d6', width: 3 });
  Sfx.play('kill');
  let v = 0;
  if (e.d.noDropScale) v = e.d.drop;
  else { const pr = dropRate(run.wave); for (let k = 0; k < e.d.drop; k++) if (Math.random() < pr) v++; }
  if (e.dropChance != null && Math.random() > e.dropChance) v = 0;
  if (v > 0) {
    if (Math.random() < (run.special.doubleDrop || 0) * 0.1) v *= 2;
    spawnDust(e.x, e.y, v);
  }
  const lf = Math.max(0, 1 + run.stats.luck / 100);
  if (Math.random() < 0.012 * lf) spawnPickup(e.x, e.y, 'battery');
  if ((e.d.bar && !e.d.boss) || Math.random() < 0.005 * lf * (run.char.crateMul || 1)) spawnPickup(e.x, e.y, 'crate');
  if (e.d.split) for (let k = 0; k < e.d.split; k++) spawnEnemy('mini', e.x + rand(-14, 14), e.y + rand(-14, 14));
  if (run.special.boom && Math.random() < 0.15 * run.special.boom) W.boomQ.push({ x: e.x, y: e.y });
  if (e.d.bar && !e.d.boss) { W.shake = 10; burst(e.x, e.y, '#fff3c4', 30, 320); }
  if (e.d.boss) {
    W.bossDead = true; W.winT = 3.2; W.shake = 18;
    for (const o of W.enemies) if (!o.dead) { o.dead = true; burst(o.x, o.y, o.d.color, 6, 150); }
    W.newEnemies.length = 0; W.markers.length = 0; W.ebullets.length = 0; W.hazards.length = 0;
    for (let i = 0; i < 5; i++) burst(e.x + rand(-40, 40), e.y + rand(-40, 40), pick(['#e040fb', '#ffd740', '#ffffff', '#56f0d2']), 30, 420);
    W.rings.push({ x: e.x, y: e.y, r: 20, maxR: 420, life: 1.0, max: 1.0, color: '#e040fb', width: 10 });
    W.banner = { text: `${e.d.name} 已被击败！`, sub: run.endless ? '无尽之路还在继续……' : '', t: 3 };
    if (run.endless) W.winT = 2.2;
    Sfx.play('waveEnd', 0);
  }
}

function hitWithWeapon(e, def, tier, dx, dy, mul) {
  const crit = Math.random() * 100 < critChance(def);
  if (def.bigBonus && e.d.bar) mul *= 1 + def.bigBonus;
  if (def.leech && Math.random() * 100 < def.leech) { const p = W.player; if (!p.dead && p.hp < run.stats.maxHp) heal(1); }
  let dmg = weaponDamage(def, tier) * mul;
  if (crit) dmg *= critMult(def);
  damageEnemy(e, Math.max(1, Math.round(dmg)), { crit, kx: dx * def.knock, ky: dy * def.knock, lifesteal: true });
}

function explode(x, y, R, dmg, o = {}) {
  for (const e of W.enemies) {
    if (e.dead || e.hidden) continue;
    const lim = R + e.r, dd = d2(x, y, e.x, e.y);
    if (dd > lim * lim) continue;
    const dl = Math.sqrt(dd) || 1;
    damageEnemy(e, dmg, { crit: o.crit, kx: (e.x - x) / dl * 8, ky: (e.y - y) / dl * 8, lifesteal: o.lifesteal });
  }
  const col = o.color || '#ffab40';
  W.rings.push({ x, y, r: R * 0.2, maxR: R, life: 0.32, max: 0.32, color: col, width: 5 });
  burst(x, y, col, 16, 260); burst(x, y, '#fff3c4', 6, 140);
  W.shake = Math.max(W.shake, 4);
  Sfx.play('explode');
}

function processBooms() {
  let n = 0;
  while (W.boomQ.length && n++ < 12) {
    const b = W.boomQ.shift();
    explode(b.x, b.y, 75, Math.max(1, Math.round((5 + run.wave * 1.2) * dmgMultiplier())), { color: '#ff7043' });
  }
}

/* ---------------- 武器 ---------------- */
function nearestEnemy(x, y, range) {
  let best = null, bd = Infinity;
  for (const e of W.enemies) {
    if (e.dead || e.hidden || e.spawnT > 0.15) continue;
    const dd = d2(x, y, e.x, e.y), lim = range + e.r;
    if (dd < lim * lim && dd < bd) { bd = dd; best = e; }
  }
  return best;
}

/* 武器挂点（角度，0 = 右，90 = 下）：分布在身体两侧和斜下方，不压在头顶和正前方 */
const WEAPON_SLOTS = {
  1: [0], 2: [-10, 190], 3: [-20, 200, 90], 4: [-35, 215, 35, 145],
  5: [-45, 225, 20, 160, 90], 6: [-50, 230, 10, 170, 62, 118],
};
function weaponPositions() {
  const n = run.weapons.length, p = W.player;
  const slots = WEAPON_SLOTS[n] || null;
  const cy = p.y - 3, rx = n > 4 ? 36 : 33, ry = n > 4 ? 27 : 24;   // 以身体中心为圆心的椭圆
  run.weapons.forEach((w, i) => {
    const a = slots ? slots[i] * Math.PI / 180 : -Math.PI / 2 + (i + 0.5) * TAU / n;
    w.bx = p.x + Math.cos(a) * rx;
    w.by = cy + Math.sin(a) * ry;
    w.behind = Math.sin(a) < -0.2;                          // 在身后上方：画在角色下面
    const c = Math.cos(a), side = c > 0.15 ? 1 : c < -0.15 ? -1 : (p.face || 1);   // 正下方的挂点跟随角色朝向
    w.slotA = Math.atan2(Math.sin(a) * 0.35, side * Math.max(Math.abs(c), 0.8));   // 空闲时朝左右水平伸出，略带斜度
  });
}

function idleWeapons(dt) {
  updateDrones(dt, false);
  weaponPositions();
  for (const w of run.weapons) {
    w.atk = null; w.ext = 0; w.recoil = Math.max(0, w.recoil - dt * 6);
    w.aim = lerpAngle(w.aim, w.slotA, Math.min(1, dt * 5));
  }
}

function updateWeapons(dt) {
  weaponPositions();
  for (const w of run.weapons) {
    const def = WEAPONS[w.id];
    if (w.recoil > 0) w.recoil = Math.max(0, w.recoil - dt * 6);
    if (w.atk) { updateMelee(w, def, dt); continue; }
    w.ext = 0;
    w.cd -= dt;
    const range = weaponRange(def);
    const target = nearestEnemy(w.bx, w.by, range);
    if (target) w.aim = lerpAngle(w.aim, Math.atan2(target.y - w.by, target.x - w.bx), Math.min(1, dt * 18));
    else w.aim = lerpAngle(w.aim, w.slotA, Math.min(1, dt * 5));
    if (w.cd <= 0 && target) {
      w.cd = weaponCooldown(def, w.tier);
      if (def.type === 'melee') startMelee(w, def, target, range);
      else fireRanged(w, def, target, range);
    }
  }
}

function startMelee(w, def, target, range) {
  const ang = Math.atan2(target.y - w.by, target.x - w.bx);
  const dist = Math.hypot(target.x - w.bx, target.y - w.by);
  w.aim = ang;
  w.atk = { t: 0, dur: def.thrust, ang, reach: clamp(dist + target.r * 0.3, 30, range), hit: new Set(), peaked: false, px: w.bx, py: w.by };
  if (def.sweep) { w.atk.reach = range; w.atk.sweep = def.sweep; w.atk.dir = Math.random() < 0.5 ? 1 : -1; w.atk.cur = ang - def.sweep / 2 * w.atk.dir; }
  Sfx.play('melee');
}

function updateMelee(w, def, dt) {
  const a = w.atk;
  a.t += dt;
  const f = Math.min(1, a.t / a.dur);
  if (a.sweep) {                                                  // 横扫：武器伸到最长，从一侧扫到另一侧
    const k = f * f * (3 - 2 * f);
    a.cur = a.ang + (k - 0.5) * a.sweep * a.dir;
    w.ext = Math.min(1, Math.sin(f * Math.PI) * 2.2);
    const cx = Math.cos(a.cur), cy = Math.sin(a.cur), reach = a.reach * w.ext;
    const tx = w.bx + cx * reach, ty = w.by + cy * reach;
    for (const e of W.enemies) {
      if (e.dead || e.hidden || a.hit.has(e)) continue;
      const lim = def.hitR + e.r;
      if (segDist2(e.x, e.y, w.bx, w.by, tx, ty) < lim * lim) {
        a.hit.add(e);
        const dl = Math.hypot(e.x - w.bx, e.y - w.by) || 1;
        meleeHit(e, def, w.tier, (e.x - w.bx) / dl, (e.y - w.by) / dl);
      }
    }
    if (f >= 1) { w.atk = null; w.ext = 0; }
    return;
  }
  const ext = f < 0.45 ? 1 - Math.pow(1 - f / 0.45, 2) : 1 - Math.pow((f - 0.45) / 0.55, 2);
  w.ext = ext;
  const cx = Math.cos(a.ang), cy = Math.sin(a.ang);
  const reach = a.reach * ext;
  const tx = w.bx + cx * reach, ty = w.by + cy * reach;
  if (def.aoe) {
    if (!a.peaked && f >= 0.45) {
      a.peaked = true;
      const R = def.aoe[w.tier] * (run.char.explodeMul || 1);
      for (const e of W.enemies) {
        if (e.dead || e.hidden) continue;
        const lim = R + e.r, dd = d2(tx, ty, e.x, e.y);
        if (dd > lim * lim) continue;
        const dl = Math.sqrt(dd) || 1;
        hitWithWeapon(e, def, w.tier, (e.x - tx) / dl, (e.y - ty) / dl, 1);
      }
      W.rings.push({ x: tx, y: ty, r: 10, maxR: R, life: 0.3, max: 0.3, color: def.color, width: 6 });
      burst(tx, ty, '#d7c4a8', 10, 180);
      W.shake = Math.max(W.shake, 3);
      Sfx.play('slam', 0.08);
    }
  } else if (f <= 0.8) {
    for (const e of W.enemies) {
      if (e.dead || e.hidden || a.hit.has(e)) continue;
      const lim = def.hitR + e.r;
      if (segDist2(e.x, e.y, a.px, a.py, tx, ty) < lim * lim) {
        a.hit.add(e);
        meleeHit(e, def, w.tier, cx, cy);
      }
    }
  }
  a.px = tx; a.py = ty;
  if (f >= 1) { w.atk = null; w.ext = 0; }
}

/* 近战命中：伤害 + 各武器特效（击晕 / 灼烧） */
function meleeHit(e, def, tier, cx, cy) {
  hitWithWeapon(e, def, tier, cx, cy, 1);
  sparks(e.x - cx * e.r * 0.6, e.y - cy * e.r * 0.6, def.color, 4);
  if (e.dead) return;
  if (def.stun) { e.slow = Math.max(e.slow, def.stun); e.slowAmt = e.d.bar ? Math.max(e.slowAmt, 0.5) : 1; }
  if (def.burn) { e.burnDmg = Math.max(e.burn > 0 ? e.burnDmg : 0, weaponDamage(def, tier) * def.burn); e.burn = 2; }
}

function fireRanged(w, def, target, range) {
  const P = def.proj;
  const ang = Math.atan2(target.y - w.by, target.x - w.bx);
  const multi = run.special.multishot || 0;
  w.aim = ang; w.recoil = 1;
  if (P.hitscan) { fireRail(w, def, ang, range, multi); return; }
  if (P.tesla) { fireTesla(w, def, range, tierVal(P.tesla, w.tier) + multi); return; }
  const count = (tierVal(P.count, w.tier) || 1) + multi;
  const spread = P.spread != null ? P.spread : 0.12 * (count - 1);
  for (let i = 0; i < count; i++) {
    let a = ang;
    if (count > 1) a = ang - spread / 2 + spread * i / (count - 1) + (P.spread ? rand(-0.05, 0.05) : 0);
    if (P.jitter) a += rand(-P.jitter, P.jitter);
    W.bullets.push({
      x: w.bx + Math.cos(a) * 12, y: w.by + Math.sin(a) * 12,
      vx: Math.cos(a) * P.speed, vy: Math.sin(a) * P.speed, spd: P.speed,
      def, tier: w.tier, pierce: P.pierce || 0, maxDist: range * (P.spread ? 1.0 : 1.12) + 10, dist: 0,
      r: P.size || 4, hit: new Set(), color: def.color,
      kind: P.boomerang ? 'disc' : P.homing ? 'missile' : P.explode ? 'rocket' : P.flame ? 'flame' : P.singularity ? 'sing' : 'bullet',
      homing: P.homing || 0, bounce: tierVal(P.bounce, w.tier) || 0,
      burn: P.burn || 0, sing: tierVal(P.singularity, w.tier) || 0,
      explode: (tierVal(P.explode, w.tier) || 0) * (run.char.explodeMul || 1), chain: tierVal(P.chain, w.tier) || 0, slow: tierVal(P.slow, w.tier) || 0,
      rot: 0, back: false, trailT: 0,
    });
  }
  sparks(w.bx + Math.cos(ang) * 16, w.by + Math.sin(ang) * 16, def.color, 2);
  Sfx.play(P.explode || P.singularity ? 'rocket' : 'shoot');
}

/* 特斯拉线圈：同时电击射程内最近的 n 个敌人 */
function fireTesla(w, def, range, n) {
  const list = [];
  for (const e of W.enemies) {
    if (e.dead || e.hidden || e.spawnT > 0.15) continue;
    const dd = d2(w.bx, w.by, e.x, e.y), lim = range + e.r;
    if (dd < lim * lim) list.push([dd, e]);
  }
  list.sort((a, b) => a[0] - b[0]);
  for (const [, e] of list.slice(0, n)) {
    W.beams.push({ x1: w.bx, y1: w.by, x2: e.x, y2: e.y, life: 0.18, max: 0.18, color: '#b3bcff', width: 2.6, zig: true });
    const dl = Math.sqrt(d2(w.bx, w.by, e.x, e.y)) || 1;
    hitWithWeapon(e, def, w.tier, (e.x - w.bx) / dl, (e.y - w.by) / dl, 1);
  }
  sparks(w.bx, w.by, def.color, 4);
  Sfx.play('zap', 0.05);
}

function fireRail(w, def, ang, range, multi) {
  const n = 1 + multi;
  for (let i = 0; i < n; i++) {
    const a = ang + (i - (n - 1) / 2) * 0.08;
    const cx = Math.cos(a), cy = Math.sin(a);
    const x1 = w.bx, y1 = w.by, x2 = x1 + cx * range, y2 = y1 + cy * range;
    for (const e of W.enemies) {
      if (e.dead || e.hidden) continue;
      const lim = e.r + 7;
      if (segDist2(e.x, e.y, x1, y1, x2, y2) < lim * lim) hitWithWeapon(e, def, w.tier, cx, cy, 1);
    }
    const bl = def.proj.beam ? 0.12 : 0.28;
    W.beams.push({ x1, y1, x2, y2, life: bl, max: bl, color: def.color, width: def.proj.beam || 7 });
  }
  if (def.proj.beam) { Sfx.play('zap', 0.06); return; }   // 光束炮：射速高，不震屏
  W.shake = Math.max(W.shake, 3);
  Sfx.play('rail', 0.05);
}

function chainFrom(first, b) {
  const visited = new Set([first]);
  let cur = first;
  for (let i = 0; i < b.chain; i++) {
    let best = null, bd = 210 * 210;
    for (const e of W.enemies) {
      if (e.dead || e.hidden || visited.has(e)) continue;
      const dd = d2(cur.x, cur.y, e.x, e.y);
      if (dd < bd) { bd = dd; best = e; }
    }
    if (!best) break;
    visited.add(best);
    W.beams.push({ x1: cur.x, y1: cur.y, x2: best.x, y2: best.y, life: 0.16, max: 0.16, color: '#9ecbff', width: 2.5, zig: true });
    hitWithWeapon(best, b.def, b.tier, 0, 0, 0.8);
    cur = best;
  }
  Sfx.play('zap');
}

function explodeBullet(b) {
  const crit = Math.random() * 100 < critChance(b.def);
  let dmg = weaponDamage(b.def, b.tier);
  if (crit) dmg *= critMult(b.def);
  explode(b.x, b.y, b.explode, Math.max(1, Math.round(dmg)), { crit, lifesteal: true });
}

/* 奇点：黑洞持续 2 秒，把附近的敌人吸向中心，每 0.33 秒造成一次伤害 */
function spawnVortex(b) {
  W.vortices.push({ x: b.x, y: b.y, R: b.sing, t: 2, max: 2, tick: 0, def: b.def, tier: b.tier });
  W.rings.push({ x: b.x, y: b.y, r: b.sing, maxR: 12, life: 0.4, max: 0.4, color: '#b388ff', width: 4 });
  Sfx.play('zap', 0);
}
function updateVortices(dt) {
  if (!W.vortices.length) return;
  for (const v of W.vortices) {
    v.t -= dt; v.tick -= dt;
    const hit = v.tick <= 0;
    if (hit) v.tick = 0.33;
    for (const e of W.enemies) {
      if (e.dead || e.hidden) continue;
      const dx = v.x - e.x, dy = v.y - e.y, dd = Math.hypot(dx, dy) || 1;
      if (dd > v.R + e.r) continue;
      if (!e.d.boss) {
        const pull = 260 * (1 - (e.d.knockRes || 0) * 0.8) * Math.min(1, dd / 30);
        e.x += dx / dd * pull * dt; e.y += dy / dd * pull * dt;
      }
      if (hit) hitWithWeapon(e, v.def, v.tier, 0, 0, 1);
    }
    if (v.t <= 0) { v.dead = true; burst(v.x, v.y, '#b388ff', 14, 200); }
  }
  W.vortices = W.vortices.filter(v => !v.dead);
}

function updateBullets(dt) {
  const p = W.player;
  for (const b of W.bullets) {
    if (b.dead) continue;
    if (b.kind === 'disc') {
      b.rot += dt * 18;
      if (!b.back && b.dist >= b.maxDist) { b.back = true; b.hit.clear(); }
      if (b.back) {
        const dx = p.x - b.x, dy = p.y - b.y, dd = Math.hypot(dx, dy) || 1;
        b.vx = dx / dd * b.spd * 1.15; b.vy = dy / dd * b.spd * 1.15;
        if (dd < p.r + 10 || b.dist > b.maxDist * 4) { b.dead = true; continue; }
      }
    } else if (b.kind === 'rocket' || b.kind === 'missile') {
      if (b.homing) {                                             // 追踪：转向最近的敌人
        const t = nearestEnemy(b.x, b.y, 320);
        if (t) {
          const cur = Math.atan2(b.vy, b.vx), want = Math.atan2(t.y - b.y, t.x - b.x);
          const na = cur + clamp(angDiff(cur, want), -b.homing * dt, b.homing * dt);
          b.vx = Math.cos(na) * b.spd; b.vy = Math.sin(na) * b.spd;
        }
      }
      b.trailT -= dt;
      if (b.trailT <= 0 && W.particles.length < (G.fxLevel ? 220 : 600)) {
        b.trailT = b.kind === 'missile' ? 0.04 : 0.025;
        const sz = b.kind === 'missile' ? rand(2.5, 4) : rand(4, 6), lf = b.kind === 'missile' ? 0.35 : 0.5;
        W.particles.push({ x: b.x - b.vx * 0.02, y: b.y - b.vy * 0.02, vx: rand(-20, 20), vy: rand(-20, 20), life: lf, max: lf, size: sz, color: '#c9bfd6', drag: 2, kind: 'smoke' });
      }
    }
    b.x += b.vx * dt; b.y += b.vy * dt; b.dist += b.spd * dt;
    if (b.kind === 'sing') {      // 奇点弹不直接伤害，飞到 60% 射程或撞上敌人就展开黑洞
      let open = b.dist > b.maxDist * 0.6;
      if (!open) for (const e of W.enemies) {
        if (e.dead || e.hidden || e.spawnT > 0.15) continue;
        const lim = e.r + b.r;
        if (d2(b.x, b.y, e.x, e.y) < lim * lim) { open = true; break; }
      }
      if (open) { spawnVortex(b); b.dead = true; }
      continue;
    }
    if (b.kind !== 'disc' && b.dist > b.maxDist) { if (b.explode) explodeBullet(b); b.dead = true; continue; }
    if (b.x < -60 || b.y < -60 || b.x > ARENA.w + 60 || b.y > ARENA.h + 60) { b.dead = true; continue; }
    for (const e of W.enemies) {
      if (e.dead || e.hidden || b.hit.has(e) || e.spawnT > 0.15) continue;
      const lim = e.r + b.r;
      if (d2(b.x, b.y, e.x, e.y) > lim * lim) continue;
      b.hit.add(e);
      if (b.explode) { explodeBullet(b); b.dead = true; break; }
      const dl = b.spd || 1;
      if (b.fixed) damageEnemy(e, b.fixed, { kx: b.vx / dl * 3, ky: b.vy / dl * 3 });
      else hitWithWeapon(e, b.def, b.tier, b.vx / dl, b.vy / dl, 1);
      if (b.slow) { e.slow = 1.6; e.slowAmt = Math.max(e.slowAmt, b.slow); }
      if (b.burn && !e.dead) { e.burnDmg = Math.max(e.burn > 0 ? e.burnDmg : 0, weaponDamage(b.def, b.tier) * b.burn); e.burn = 2; }
      if (b.chain) chainFrom(e, b);
      sparks(b.x, b.y, b.color, 3);
      if (b.bounce > 0) {                                         // 弹射：转向附近另一个没打过的敌人
        let nb = null, bd = 260 * 260;
        for (const o of W.enemies) {
          if (o.dead || o.hidden || b.hit.has(o)) continue;
          const dd = d2(b.x, b.y, o.x, o.y);
          if (dd < bd) { bd = dd; nb = o; }
        }
        if (nb) {
          b.bounce--;
          const dl = Math.sqrt(bd) || 1;
          b.vx = (nb.x - b.x) / dl * b.spd; b.vy = (nb.y - b.y) / dl * b.spd;
          b.dist = 0; b.maxDist = 300;
          break;
        }
      }
      if (b.pierce-- <= 0) { b.dead = true; break; }
    }
  }
  W.bullets = W.bullets.filter(b => !b.dead);
}

/* ---------------- 炮塔 / 地雷 / 无人机 ---------------- */
const TURRET_RANGE = 420;
function placeTurret() {
  const p = W.player, a = rand(0, TAU), dd = rand(80, 160);
  W.turrets.push({
    x: clamp(p.x + Math.cos(a) * dd, 40, ARENA.w - 40), y: clamp(p.y + Math.sin(a) * dd, 40, ARENA.h - 40),
    cd: rand(0.3, 1), aim: rand(0, TAU), recoil: 0, t: 0,
  });
}

/* 回复塔：玩家在射程内时，每 2.4 秒向玩家发射一颗追踪治疗弹，命中回血（回复量随工程学提升） */
export const HEAL_R = 340;
const HEAL_CD = 2.4;
function placeHealer() {
  const p = W.player, a = rand(0, TAU), dd = rand(60, 120);
  W.healers.push({ x: clamp(p.x + Math.cos(a) * dd, 50, ARENA.w - 50), y: clamp(p.y + Math.sin(a) * dd, 50, ARENA.h - 50), cd: 1, t: 0, pulse: 0, active: false, aim: -Math.PI / 2 });
}
export function healerAmount() { return 2 + Math.floor(Math.max(0, run.stats.engineering) * 0.3); }

function updateStructures(dt) {
  const p = W.player, sp = run.special;
  updateVortices(dt);
  for (const h of W.healers) {
    h.t += dt; h.pulse = Math.max(0, h.pulse - dt);
    h.active = !p.dead && d2(h.x, h.y, p.x, p.y) < HEAL_R * HEAL_R;
    if (h.active) h.aim = Math.atan2(p.y - (h.y - 26), p.x - h.x);
    h.cd -= dt;
    if (h.cd <= 0 && h.active && p.hp < run.stats.maxHp) {     // 满血时不浪费
      h.cd = HEAL_CD; h.pulse = 0.35;
      const sx = h.x + Math.cos(h.aim) * 10, sy = h.y - 26 + Math.sin(h.aim) * 10;
      W.healOrbs.push({ x: sx, y: sy, vx: Math.cos(h.aim) * 160, vy: Math.sin(h.aim) * 160 - 120, amt: healerAmount(), t: 0 });
    } else if (h.cd < 0) h.cd = 0;
  }
  // 治疗弹：先向上抛出，再加速追向玩家，碰到就回血
  for (const o of W.healOrbs) {
    o.t += dt;
    const dx = p.x - o.x, dy = p.y - 8 - o.y, l = Math.hypot(dx, dy) || 1;
    const sp2 = 160 + o.t * 900, k = Math.min(1, dt * (3 + o.t * 10));
    o.vx += (dx / l * sp2 - o.vx) * k; o.vy += (dy / l * sp2 - o.vy) * k;
    o.x += o.vx * dt; o.y += o.vy * dt;
    if (l < p.r + 8 || o.t > 4) {
      o.done = true;
      if (!p.dead && l < p.r + 30) {
        heal(o.amt); Sfx.play('heal', 0.1);
        W.rings.push({ x: p.x, y: p.y - 6, r: 10, maxR: 34, life: 0.3, max: 0.3, color: '#7CFFB2', width: 3 });
      }
    }
  }
  if (W.healOrbs.length) W.healOrbs = W.healOrbs.filter(o => !o.done);
  if (sp.freeze) {                // 时停怀表
    W.freezeT -= dt;
    if (W.freezeT <= 0) {
      W.freezeT = 12;
      for (const e of W.enemies) {
        if (e.dead) continue;
        e.slow = 1.5; e.slowAmt = e.d.boss ? Math.max(e.slowAmt, 0.5) : 1;
      }
      W.rings.push({ x: p.x, y: p.y, r: 20, maxR: 520, life: 0.6, max: 0.6, color: '#9be7ff', width: 6 });
      Sfx.play('shield', 0);
    }
  }
  for (const t of W.turrets) {
    t.cd -= dt; t.t += dt;
    t.recoil = Math.max(0, t.recoil - dt * 6);
    const tg = nearestEnemy(t.x, t.y, TURRET_RANGE);
    if (!tg) continue;
    const a = Math.atan2(tg.y - t.y, tg.x - t.x);
    t.aim = lerpAngle(t.aim, a, Math.min(1, dt * 12));
    if (t.cd <= 0) {
      t.cd = 1.0; t.recoil = 1;
      const spd = 680;
      W.bullets.push({
        x: t.x + Math.cos(a) * 16, y: t.y + Math.sin(a) * 16, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, spd,
        fixed: structDamage(4, 1.2), pierce: 0, maxDist: TURRET_RANGE * 1.1, dist: 0, r: 4, hit: new Set(),
        color: '#80deea', kind: 'bullet', explode: 0, chain: 0, slow: 0,
      });
      Sfx.play('shoot');
    }
  }
  if (sp.mine) {
    W.mineT -= dt;
    if (W.mineT <= 0) {
      W.mineT = 4.5 / sp.mine;
      if (W.mines.length < 24) {
        const a = rand(0, TAU), dd = rand(30, 140);
        W.mines.push({ x: clamp(p.x + Math.cos(a) * dd, 20, ARENA.w - 20), y: clamp(p.y + Math.sin(a) * dd, 20, ARENA.h - 20), arm: 0.7, t: 0 });
      }
    }
  }
  for (const m of W.mines) {
    m.t += dt;
    if (m.arm > 0) { m.arm -= dt; continue; }
    for (const e of W.enemies) {
      if (e.dead || e.hidden) continue;
      const lim = e.r + 14;
      if (d2(m.x, m.y, e.x, e.y) < lim * lim) { m.dead = true; explode(m.x, m.y, 85, structDamage(10, 1.5), { color: '#ffd54f' }); break; }
    }
  }
  W.mines = W.mines.filter(m => !m.dead);
  updateDrones(dt, true);
}

/* 环绕无人机：围着角色转；attack = false 时（波次收尾）只跟着角色转，不造成伤害 */
function updateDrones(dt, attack) {
  const p = W.player, n = run.special.drone || 0;
  W.dronePos.length = 0;
  if (n) {
    W.droneAng += dt * 2.6;
    const dmg = structDamage(3, 0.8);
    for (let i = 0; i < n; i++) {
      const a = W.droneAng + i * TAU / n;
      const x = p.x + Math.cos(a) * 80, y = p.y + Math.sin(a) * 80;
      W.dronePos.push({ x, y, a });
      if (attack) for (const e of W.enemies) {
        if (e.dead || e.hidden) continue;
        const lim = e.r + 11;
        if (d2(x, y, e.x, e.y) < lim * lim && W.time - (e.droneT || -9) > 0.4) {
          e.droneT = W.time;
          damageEnemy(e, dmg, { kx: -Math.sin(a) * 4, ky: Math.cos(a) * 4 });
          sparks(x, y, '#80deea', 3);
        }
      }
    }
  }
}

/* ---------------- 掉落物 ---------------- */
function spawnDust(x, y, v) {
  const pieces = Math.min(v, 4);
  let remain = v;
  for (let i = 0; i < pieces; i++) {
    const val = i === pieces - 1 ? remain : Math.floor(v / pieces);
    remain -= val;
    if (W.pickups.length > 320) {
      const t = pick(W.pickups);
      if (t.kind === 'dust') { t.v += val; continue; }
    }
    const a = rand(0, TAU), s = rand(40, 140);
    W.pickups.push({ kind: 'dust', x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, v: val, t: 0, mag: false, sp: 0, bob: rand(0, TAU) });
  }
}
function spawnPickup(x, y, kind) {
  const a = rand(0, TAU), s = rand(30, 90);
  W.pickups.push({ kind, x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, v: 1, t: 0, mag: false, sp: 0, bob: rand(0, TAU) });
}

function updatePickups(dt) {
  const p = W.player, R = pickupRadius(), R2 = R * R, full = p.hp >= run.stats.maxHp;
  for (const k of W.pickups) {
    k.t += dt;
    if (!k.mag) {
      k.x += k.vx * dt; k.y += k.vy * dt;
      const f = Math.exp(-6 * dt); k.vx *= f; k.vy *= f;
      k.x = clamp(k.x, 8, ARENA.w - 8); k.y = clamp(k.y, 8, ARENA.h - 8);
      if (p.dead) continue;
      const near = k.t > 0.3 && d2(k.x, k.y, p.x, p.y) < R2;
      if (k.kind === 'battery') { if (near && !full) k.mag = true; }
      else if (W.ending || W.bossDead || near) k.mag = true;
    } else if (!p.dead) {
      const dx = p.x - k.x, dy = p.y - k.y, dd = Math.hypot(dx, dy) || 1;
      k.sp += (W.ending || W.bossDead ? 2600 : 1600) * dt;
      const mv = Math.min(dd, (k.sp + 150) * dt);
      k.x += dx / dd * mv; k.y += dy / dd * mv;
      if (dd < p.r + 6) { collect(k, false); k.dead = true; }
    }
  }
  W.pickups = W.pickups.filter(k => !k.dead);
}

function collect(k, silent) {
  if (k.kind === 'dust') {
    run.stardust += k.v; run.totalDust += k.v;
    gainXP(k.v);
    if (!silent) {
      Sfx.play('pickup');
      if (!G.fxLevel && W.particles.length < 500) sparks(W.player.x + rand(-6, 6), W.player.y - 4, Math.random() < 0.5 ? '#56f0d2' : '#d9fff7', 1);
      if (run.special.pickupHeal && Math.random() < 0.08 * run.special.pickupHeal) heal(1);
    }
  } else if (k.kind === 'battery') {
    if (!silent) { heal(Math.round((3 + Math.floor(run.stats.maxHp * 0.1)) * (run.char.healMul || 1))); Sfx.play('heal'); }
  } else if (k.kind === 'crate') {
    const id = randomItemId(rollRarity());
    addItem(id);
    run.crateLog.push(id);
    if (!silent) {
      const it = ITEMS[id];
      addText(W.player.x, W.player.y - 48, `获得「${it.name}」`, TIER_COLORS[it.rarity - 1], 17, 1.6);
      Sfx.play('crate', 0);
    }
  }
}

function gainXP(v) {
  run.xp += v;
  while (run.xp >= xpForLevel(run.level)) {
    run.xp -= xpForLevel(run.level);
    run.level++; run.pendingLevels++;
    run.bonus.maxHp = (run.bonus.maxHp || 0) + 1;
    recomputeStats();
    if (W && !W.demo && W.player && !W.player.dead && G.state === 'playing') {
      const p = W.player;
      p.hp = Math.min(run.stats.maxHp, p.hp + 1);
      addText(p.x, p.y - 44, '升级！', '#7CFFB2', 20);
      W.rings.push({ x: p.x, y: p.y, r: 18, maxR: 70, life: 0.5, max: 0.5, color: '#7CFFB2', width: 4 });
      Sfx.play('levelup', 0.1);
    }
  }
}

/* ---------------- 特效 ---------------- */
/* 粒子 kind：默认 = 碎屑圆点；spark = 沿速度方向的发光火花；smoke = 变大变淡的烟；puff = 死亡时的一团尘雾 */
function burst(x, y, color, n, sp = 180, kind) {
  for (let i = 0; i < n && W.particles.length < (G.fxLevel ? 220 : 600); i++) {
    const a = rand(0, TAU), s = rand(sp * 0.3, sp), l = kind === 'spark' ? rand(0.15, 0.32) : rand(0.25, 0.6);
    W.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: l, max: l, size: rand(2, 4.5), color, drag: 4, kind });
  }
}
function sparks(x, y, color, n) { burst(x, y, color, n, 220, 'spark'); }
function puff(x, y, color, r, n = 3) {
  for (let i = 0; i < n && W.particles.length < (G.fxLevel ? 220 : 600); i++) {
    const a = rand(0, TAU), s = rand(10, 40), l = rand(0.35, 0.55);
    W.particles.push({ x: x + Math.cos(a) * r * 0.3, y: y + Math.sin(a) * r * 0.3, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 15, life: l, max: l, size: r * rand(0.5, 0.8), color, drag: 3, kind: 'puff' });
  }
}
/* 伤害数字：同一敌人 0.3 秒内连续的普通 / 灼烧伤害合并成一个数字（重新弹一下），暴击单独显示；字号随伤害变大 */
function dmgSize(kind, v) {
  const b = Math.log2(Math.max(1, v));
  return kind === 'crit' ? Math.min(32, 19 + b * 1.4) : kind === 'burn' ? Math.min(16, 11 + b * 0.6) : Math.min(24, 12.5 + b * 1.2);
}
function dmgText(e, dmg, kind) {
  const t = e.dtx;
  if (kind !== 'crit' && t && t.kind === kind && t.life > 0 && W.time - e.dtxT < 0.3) {
    t.val += dmg; t.s = String(t.val); t.size = dmgSize(kind, t.val);
    t.life = t.max; t.vy = Math.min(t.vy, -70); e.dtxT = W.time;
    return;
  }
  const col = kind === 'crit' ? '#ffd54f' : kind === 'burn' ? '#ffab66' : '#ffffff';
  addText(e.x + rand(-8, 8), e.y - e.r - 4, String(dmg), col, dmgSize(kind, dmg), kind === 'crit' ? 0.9 : 0.7, kind);
  const nt = W.texts[W.texts.length - 1];
  nt.val = dmg; if (kind === 'crit') nt.rot = rand(-0.18, 0.18);
  if (kind !== 'crit') { e.dtx = nt; e.dtxT = W.time; }
}
/* 飘字 kind：dmg 普通伤害 / crit 暴击 / burn 灼烧 / hurt 玩家受伤 / heal 回血 / 其余为提示文字 */
function addText(x, y, s, color, size, life = 0.75, kind = 'msg') {
  if (W.texts.length > (G.fxLevel ? 50 : 120)) W.texts.shift().life = 0;   // 置零，避免还被合并伤害引用
  const up = kind === 'crit' ? 150 : kind === 'burn' ? 50 : kind === 'msg' ? 60 : 110;
  W.texts.push({ x, y, s, color, size, life, max: life, kind, vx: kind === 'msg' ? 0 : rand(-30, 30), vy: -up });
}
function updateEffects(dt) {
  for (const q of W.particles) {
    q.life -= dt;
    const f = Math.exp(-q.drag * dt);
    q.vx *= f; q.vy *= f; q.x += q.vx * dt; q.y += q.vy * dt;
  }
  W.particles = W.particles.filter(q => q.life > 0);
  for (const t of W.texts) {
    t.life -= dt; t.x += t.vx * dt; t.y += t.vy * dt;
    if (t.kind === 'dmg' || t.kind === 'crit' || t.kind === 'burn') { t.vx *= Math.exp(-3 * dt); t.vy = t.vy * Math.exp(-2.5 * dt) + 260 * dt; }   // 抛物线
    else { const f = Math.exp(-5 * dt); t.vx *= f; t.vy = t.vy * f - 6 * dt; }
  }
  if (W.hits) { for (const h of W.hits) h.life -= dt; W.hits = W.hits.filter(h => h.life > 0); }
  if (W.hurtFlash > 0) W.hurtFlash -= dt;
  W.texts = W.texts.filter(t => t.life > 0);
  for (const r of W.rings) r.life -= dt;
  W.rings = W.rings.filter(r => r.life > 0);
  for (const b of W.beams) b.life -= dt;
  W.beams = W.beams.filter(b => b.life > 0);
}

/* ---------------- 标题界面背景（演示用虫群） ---------------- */
export function makeDemoWorld() {
  setArenaForScreen(G.VW, G.VH);
  setW({
    demo: true, time: 0, enemies: [], newEnemies: [], bullets: [], ebullets: [], pickups: [], markers: [], hazards: [],
    particles: [], texts: [], rings: [], beams: [], turrets: [], mines: [], dronePos: [], shake: 0,
    player: { x: ARENA.w / 2, y: ARENA.h / 2, r: 17, dead: true }, tx: ARENA.w / 2, ty: ARENA.h / 2,
  });
  const types = ['crawler', 'crawler', 'crawler', 'darter', 'darter', 'spitter', 'brute', 'charger', 'splitter', 'mini'];
  for (let i = 0; i < 30; i++) {
    const type = pick(types), d = ENEMIES[type];
    W.enemies.push({
      type, d, x: rand(60, ARENA.w - 60), y: rand(60, ARENA.h - 60), r: d.r, hp: 1, maxHp: 1,
      spd: d.spd * rand(0.4, 0.7), vx: 0, vy: 0, kx: 0, ky: 0, flash: 0, slow: 0, slowAmt: 0,
      t: rand(0, 10), seed: rand(0, TAU), cd: 5, state: 'move', cx: 1, cy: 0, face: 0, spawnT: 0, phase: 1,
      ox: rand(-200, 200), oy: rand(-200, 200),
    });
  }
  updateCamera(0, W.tx, W.ty, true);
}
export function updateDemo(dt) {
  W.time += dt;
  const t = W.time * 0.25;
  const portrait = ARENA.h > ARENA.w;
  W.tx = ARENA.w / 2 + Math.sin(t) * (portrait ? 330 : 550);
  W.ty = ARENA.h / 2 + Math.sin(t * 1.7) * (portrait ? 550 : 340);
  for (const e of W.enemies) {
    e.t += dt;
    const gx = W.tx + e.ox, gy = W.ty + e.oy;
    const dx = gx - e.x, dy = gy - e.y, d = Math.hypot(dx, dy) || 1;
    const sp = d > 30 ? e.spd : 0;
    e.vx = dx / d * sp; e.vy = dy / d * sp;
    e.x += e.vx * dt; e.y += e.vy * dt;
    if (sp > 0) e.face = Math.atan2(dy, dx);
  }
  separate();
  updateCamera(dt, W.tx, W.ty);
}
