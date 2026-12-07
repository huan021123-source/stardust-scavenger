/* =========================================================
 *  星屑拾荒者 · 数据表
 *  角色 / 武器 / 道具 / 敌人 / 波次参数都在这里。
 *  想调数值平衡，基本只需要改这个文件。
 * ========================================================= */

/* 战场尺寸：竖屏用竖长战场，横屏（电脑网页）用横向战场 */
export const ARENA = { w: 1300, h: 1950 };
export function setArenaForScreen(vw, vh) {
  if (vh >= vw) { ARENA.w = 1300; ARENA.h = 1950; }
  else { ARENA.w = 2100; ARENA.h = 1380; }
}

export const MAX_WAVE = 20;
export const MAX_ENEMIES = 220;

export const TIER_COLORS = ['#d7dde3', '#4fc3f7', '#b57bff', '#ff9b3d'];
export const TIER_NAMES = ['普通', '稀有', '史诗', '传说'];
export const TIER_ROMAN = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ'];

export const DIFFICULTIES = {
  easy:   { name: '轻松', hp: 0.6,  dmg: 0.5, rate: 0.75, desc: '敌人更脆弱，适合熟悉玩法' },
  normal: { name: '标准', hp: 0.88, dmg: 0.8, rate: 0.9,  desc: '推荐的平衡体验' },
  hard:   { name: '噩梦', hp: 1.12, dmg: 1.1, rate: 1.0, desc: '敌人更多更强，考验构筑' },
};

/* ---------------- 属性 ---------------- */
export const BASE_STATS = { maxHp: 10 };

export const STAT_DEFS = [
  { key: 'maxHp',       label: '最大生命' },
  { key: 'regen',       label: '生命再生' },
  { key: 'lifesteal',   label: '生命窃取', pct: true },
  { key: 'dmgPct',      label: '伤害',     pct: true },
  { key: 'melee',       label: '近战伤害' },
  { key: 'ranged',      label: '远程伤害' },
  { key: 'engineering', label: '工程学' },
  { key: 'atkSpd',      label: '攻击速度', pct: true },
  { key: 'crit',        label: '暴击率',   pct: true },
  { key: 'range',       label: '射程' },
  { key: 'armor',       label: '护甲' },
  { key: 'dodge',       label: '闪避',     pct: true },
  { key: 'speed',       label: '移动速度', pct: true },
  { key: 'luck',        label: '幸运' },
  { key: 'harvest',     label: '收获' },
  { key: 'pickup',      label: '拾取范围', pct: true },
];
export const STAT_BY_KEY = {};
STAT_DEFS.forEach(d => { STAT_BY_KEY[d.key] = d; });

export function statTip(key, v) {
  switch (key) {
    case 'maxHp': return '生命值上限，每波开始时生命回满';
    case 'regen': return v > 0 ? `每秒回复 ${(v * 0.1).toFixed(1)} 点生命` : '不会自动回复生命';
    case 'lifesteal': return `每次命中有 ${Math.max(0, v)}% 几率回复 1 点生命（每秒最多 10 次）`;
    case 'dmgPct': return `所有武器伤害 ${v >= 0 ? '+' : ''}${v}%`;
    case 'melee': return '按武器系数为近战武器增加伤害';
    case 'ranged': return '按武器系数为远程武器增加伤害';
    case 'engineering': return '提升炮塔、地雷、无人机的伤害';
    case 'atkSpd': return `攻击频率 ×${Math.max(0.25, 1 + v / 100).toFixed(2)}`;
    case 'crit': return `暴击率 ${v}%（暴击默认造成 2 倍伤害）`;
    case 'range': return '增加远程武器射程，近战武器获得一半';
    case 'armor': {
      const m = v >= 0 ? 1 / (1 + v / 15) : 1 - v / 15;
      if (v === 0) return '护甲为 0，不减免伤害';
      return v > 0 ? `受到的伤害 -${Math.round((1 - m) * 100)}%` : `受到的伤害 +${Math.round((m - 1) * 100)}%`;
    }
    case 'dodge': return `${Math.min(60, Math.max(0, v))}% 几率闪避伤害（上限 60%）`;
    case 'speed': return `移动速度 ×${Math.max(0.35, 1 + v / 100).toFixed(2)}`;
    case 'luck': return '提高商店高品质商品、补给箱和电池的出现率';
    case 'harvest': return v >= 0 ? `每波结束时获得 ${Math.round(v)} 星屑和经验` : `每波结束时失去 ${Math.round(-v)} 星屑`;
    case 'pickup': return '吸取星屑的范围';
  }
  return '';
}

/* 升级时可选的属性强化：[普通, 稀有, 史诗, 传说] */
export const LEVELUP_POOL = {
  maxHp:       [3, 6, 9, 12],
  regen:       [2, 3, 4, 5],
  lifesteal:   [1, 2, 3, 4],
  dmgPct:      [5, 8, 12, 16],
  melee:       [1, 2, 3, 4],
  ranged:      [1, 2, 3, 4],
  engineering: [1, 2, 3, 4],
  atkSpd:      [5, 10, 15, 20],
  crit:        [3, 5, 7, 9],
  range:       [15, 30, 45, 60],
  armor:       [1, 2, 3, 4],
  dodge:       [3, 6, 9, 12],
  speed:       [3, 6, 9, 12],
  luck:        [5, 10, 15, 20],
  harvest:     [5, 8, 10, 12],
};

/* ---------------- 角色 ---------------- */
export const CHARACTERS = [
  { id: 'rivet', name: '铆钉', title: '均衡型', color: '#4dd0e1', accent: '#ffe066',
    stats: {}, weapon: 'nailgun', notes: ['没有短板，也没有特长', '推荐第一次游玩'] },
  { id: 'canister', name: '铁罐', title: '重装型', color: '#9fb3bf', accent: '#ff7043',
    stats: { maxHp: 8, armor: 3, melee: 3, speed: -10, dodge: -5 }, weapon: 'hammer', notes: ['皮糙肉厚，适合近战硬拼'] },
  { id: 'cyclops', name: '独眼', title: '狙击型', color: '#8e6cd8', accent: '#ff4d6d', eye: 'one',
    stats: { range: 80, crit: 10, dmgPct: 30, maxHp: 3, armor: 1 }, weapon: 'railgun', maxWeapons: 4, notes: ['只能装备 4 把武器'] },
  { id: 'spark', name: '火花', title: '疾风型', color: '#ffca28', accent: '#29b6f6',
    stats: { speed: 20, dodge: 10, atkSpd: 10, maxHp: -3 }, weapon: 'arc', notes: ['跑得快，打得快，但很脆'] },
  { id: 'magnet', name: '磁石', title: '拾荒型', color: '#66bb6a', accent: '#ff5252',
    stats: { harvest: 10, pickup: 100, luck: 20, dmgPct: -15 }, weapon: 'wrench', discount: 0.1, notes: ['商店价格 -10%', '前期弱，后期富'] },
  { id: 'cog', name: '齿轮', title: '工程型', color: '#ff8a65', accent: '#80deea',
    stats: { engineering: 5, dmgPct: -10 }, weapon: 'wrench', items: ['turret'], notes: ['开局自带一座哨戒炮塔'] },
  { id: 'furnace', name: '熔炉', title: '狂战型', color: '#e53950', accent: '#ffab40',
    stats: { lifesteal: 10, atkSpd: 15, melee: 3, maxHp: 4, armor: -1 }, weapon: 'chainsaw', notes: ['靠吸血在虫群里续命'] },
  { id: 'medic', name: '药剂', title: '医疗型', color: '#f4f1ff', accent: '#ff5c7a',
    stats: { regen: 5, maxHp: 5, dmgPct: -10 }, weapon: 'frost', healMul: 2, notes: ['电池回血量翻倍'] },
  { id: 'dice', name: '骰子', title: '赌徒型', color: '#26a69a', accent: '#ffd54f',
    stats: { luck: 40, crit: 8, maxHp: -2 }, weapon: 'shotgun', freeReroll: 1, notes: ['每个商店第一次刷新免费', '更容易刷到高品质'] },
  { id: 'twin', name: '双子', title: '双持型', color: '#5c6bc0', accent: '#b2ff59',
    stats: { atkSpd: 10, melee: 2, range: -30 }, weapons: ['blade', 'blade'], notes: ['开局两把等离子刃，可直接合成'] },
  { id: 'bastion', name: '堡垒', title: '固守型', color: '#8d6e63', accent: '#4fc3f7',
    stats: { armor: 8, maxHp: 15, speed: -25, atkSpd: -10 }, weapon: 'rocket', stillBonus: 25, notes: ['站着不动时伤害 +25%'] },
  { id: 'shade', name: '幽影', title: '刺客型', color: '#37334f', accent: '#e040fb',
    stats: { dodge: 25, crit: 15, maxHp: -1, melee: 1 }, weapon: 'blade', critMultBonus: 0.5, notes: ['暴击伤害额外 +50%'] },

  /* ---- 第二批角色（大多需要解锁，条件见 ui.js 的 UNLOCKS） ---- */
  { id: 'miner', name: '矿镐', title: '采掘型', color: '#c49a5a', accent: '#ffe082',
    stats: { harvest: 8, pickup: 50, armor: 1, atkSpd: -10 }, weapon: 'harpoon', crateMul: 2.2, notes: ['补给箱出现几率 ×2.2'] },
  { id: 'hawk', name: '鹰眼', title: '远射型', color: '#4a6fa5', accent: '#ffd54f', eye: 'one',
    stats: { ranged: 1, range: 60, speed: -10, maxHp: -4, dmgPct: -5 }, weapon: 'nailgun', onlyType: 'ranged', notes: ['商店只出现远程武器'] },
  { id: 'brawler', name: '拳王', title: '格斗型', color: '#c0504d', accent: '#ffcc80',
    stats: { melee: 8, maxHp: 15, armor: 3, atkSpd: 15, lifesteal: 5, range: -10 }, weapon: 'wrench', onlyType: 'melee', blockMul: 0.6, meleePerWave: 1, notes: ['商店只出现近战武器', '格挡：被撞击伤害 -40%', '每过一波近战伤害 +1'] },
  { id: 'mechanic', name: '机修', title: '建造型', color: '#d18b47', accent: '#80deea',
    stats: { engineering: 10, dmgPct: -8, maxHp: 3 }, weapon: 'wrench', items: ['mine', 'healtower'], notes: ['开局自带地雷投放器和回复塔'] },
  { id: 'batwing', name: '血蝠', title: '吸血型', color: '#5b2a3c', accent: '#ff4d6d',
    stats: { lifesteal: 15, atkSpd: 15, maxHp: 2, regen: -3 }, weapon: 'blade', notes: ['生命再生大幅降低，主要靠吸血回血'] },
  { id: 'gunner', name: '炮手', title: '火力型', color: '#6b7a3a', accent: '#ff7043',
    stats: { dmgPct: 15, atkSpd: -5, maxHp: 4 }, weapon: 'rocket', explodeMul: 1.35, notes: ['爆炸范围 +35%'] },
  { id: 'quantum', name: '量子', title: '相位型', color: '#7fd8e8', accent: '#b388ff',
    stats: { dodge: 35, speed: 10, maxHp: -5, armor: -2 }, weapon: 'arc', notes: ['极高闪避，但几乎不能挨打'] },
  { id: 'thorn', name: '荆棘', title: '反伤型', color: '#4f7a4a', accent: '#c6ff4a',
    stats: { armor: 5, maxHp: 4, dmgPct: -5 }, weapon: 'hammer', items: ['spikes', 'spikes'], notes: ['开局自带两层尖刺外壳'] },
  { id: 'broker', name: '掮客', title: '商人型', color: '#8a7a5a', accent: '#ffd166',
    stats: { dmgPct: -15, luck: 10 }, weapon: 'nailgun', discount: 0.15, items: ['piggy'], notes: ['商店价格 -15%', '开局自带储蓄芯片'] },
  { id: 'desperado', name: '背水', title: '绝境型', color: '#8e2f2f', accent: '#ffab40',
    stats: { maxHp: 10, atkSpd: 12, armor: 3, lifesteal: 5, melee: 3 }, weapon: 'chainsaw', items: ['rage'], notes: ['开局自带绝境协议：生命低于一半时伤害 +30%'] },
  { id: 'hivebot', name: '蜂巢', title: '僚机型', color: '#d4a017', accent: '#5c4a12',
    stats: { engineering: 10, dmgPct: -10, speed: 5 }, weapon: 'wrench', items: ['drone', 'drone'], notes: ['开局自带两架环绕无人机'] },
  { id: 'glass', name: '琉璃', title: '玻璃炮', color: '#9fe6ff', accent: '#ff79b8',
    stats: { dmgPct: 60, crit: 10, maxHp: -6, armor: -5 }, weapon: 'railgun', notes: ['伤害极高，一碰就碎'] },
];

/* ---------------- 武器 ----------------
 * dmg / cd 为 [Ⅰ, Ⅱ, Ⅲ, Ⅳ] 四个品质的数值
 * scale：属性加成系数（近战伤害 / 远程伤害 / 工程学）
 */
export const WEAPONS = {
  wrench:   { name: '扳手', type: 'melee', color: '#cfd8dc',
              dmg: [10, 16, 25, 40], cd: [0.95, 0.88, 0.8, 0.7], range: 95, hitR: 20, thrust: 0.24,
              scale: { melee: 1.0 }, knock: 10, price: 14, desc: '结实耐用的近战工具' },
  chainsaw: { name: '链锯', type: 'melee', color: '#ffcc80',
              dmg: [3, 5, 8, 12], cd: [0.24, 0.22, 0.2, 0.17], range: 72, hitR: 18, thrust: 0.14,
              scale: { melee: 0.4 }, knock: 2, price: 16, desc: '高速连续切割' },
  hammer:   { name: '液压锤', type: 'melee', color: '#ff8a65',
              dmg: [20, 34, 54, 85], cd: [1.7, 1.6, 1.48, 1.35], range: 100, hitR: 22, thrust: 0.34, aoe: [60, 66, 72, 80],
              scale: { melee: 1.5 }, knock: 30, price: 20, desc: '落点产生冲击波，造成范围伤害' },
  blade:    { name: '等离子刃', type: 'melee', color: '#80d8ff',
              dmg: [7, 11, 17, 27], cd: [0.66, 0.6, 0.55, 0.48], range: 92, hitR: 18, thrust: 0.2,
              scale: { melee: 0.8 }, critBonus: 15, critMult: 2.5, knock: 4, price: 18, desc: '锋利，容易打出高额暴击' },
  harpoon:  { name: '鱼叉', type: 'melee', color: '#a5d6a7',
              dmg: [11, 18, 28, 44], cd: [1.15, 1.08, 1.0, 0.9], range: 165, hitR: 16, thrust: 0.3,
              scale: { melee: 1.0 }, knock: 14, price: 18, desc: '超长距离突刺，贯穿路径上的敌人' },
  nailgun:  { name: '钉枪', type: 'ranged', color: '#ffe082',
              dmg: [5, 8, 12, 18], cd: [0.55, 0.5, 0.45, 0.38], range: 380,
              scale: { ranged: 1.0 }, knock: 3, price: 14, proj: { speed: 720, pierce: 0, size: 4 }, desc: '射速稳定的基础射击武器' },
  arc:      { name: '电弧手枪', type: 'ranged', color: '#82b1ff',
              dmg: [6, 9, 13, 20], cd: [0.8, 0.75, 0.7, 0.62], range: 340,
              scale: { ranged: 0.8 }, knock: 2, price: 18, proj: { speed: 820, pierce: 0, size: 4, chain: [1, 2, 3, 4] }, desc: '命中后电流在敌人之间跳跃' },
  shotgun:  { name: '霰弹枪', type: 'ranged', color: '#ffab91',
              dmg: [4, 6, 9, 13], cd: [1.2, 1.12, 1.04, 0.95], range: 250,
              scale: { ranged: 0.6 }, knock: 9, price: 20, proj: { speed: 640, pierce: 1, size: 3.5, count: [4, 5, 6, 7], spread: 0.55 }, desc: '近距离扇形散射' },
  railgun:  { name: '磁轨炮', type: 'ranged', color: '#ea80fc',
              dmg: [25, 42, 66, 105], cd: [2.1, 2.0, 1.85, 1.7], range: 620,
              scale: { ranged: 1.8 }, knock: 16, price: 26, proj: { hitscan: true }, desc: '瞬间贯穿直线上的所有敌人' },
  rocket:   { name: '火箭筒', type: 'ranged', color: '#ff7043',
              dmg: [14, 24, 38, 58], cd: [1.8, 1.7, 1.6, 1.45], range: 420,
              scale: { ranged: 1.0 }, knock: 12, price: 24, proj: { speed: 430, pierce: 0, size: 6, explode: [70, 75, 82, 90] }, desc: '命中后爆炸，造成范围伤害' },
  disc:     { name: '回旋飞盘', type: 'ranged', color: '#b2ff59',
              dmg: [8, 13, 20, 31], cd: [1.3, 1.2, 1.1, 1.0], range: 300,
              scale: { ranged: 0.7, melee: 0.4 }, knock: 6, price: 20, proj: { speed: 540, pierce: 999, size: 9, boomerang: true }, desc: '飞出后折返，往返都能造成伤害' },
  frost:    { name: '冷凝枪', type: 'ranged', color: '#84ffff',
              dmg: [4, 6, 9, 14], cd: [0.42, 0.4, 0.37, 0.33], range: 300,
              scale: { ranged: 0.5 }, knock: 1, price: 18, proj: { speed: 600, pierce: 0, size: 4, slow: [0.3, 0.35, 0.4, 0.5] }, desc: '命中使敌人减速' },

  /* ---- 第二批武器 ---- */
  drill:    { name: '动力钻', type: 'melee', color: '#ffd54f',
              dmg: [4, 6, 10, 15], cd: [0.3, 0.28, 0.25, 0.22], range: 70, hitR: 16, thrust: 0.16,
              scale: { melee: 0.5 }, knock: 1, bigBonus: 0.6, price: 18, desc: '高速钻击，对精英和首领伤害 +60%' },
  whip:     { name: '能量鞭', type: 'melee', color: '#4dd0e1',
              dmg: [6, 10, 15, 23], cd: [0.9, 0.84, 0.78, 0.7], range: 150, hitR: 12, thrust: 0.3, sweep: 1.8,
              scale: { melee: 0.7 }, knock: 6, price: 20, desc: '大范围横扫，打中扫过路径上的所有敌人' },
  scythe:   { name: '收割镰', type: 'melee', color: '#c792ea',
              dmg: [12, 20, 31, 48], cd: [1.3, 1.22, 1.12, 1.0], range: 105, hitR: 18, thrust: 0.34, sweep: 2.4,
              scale: { melee: 1.1 }, knock: 8, leech: 12, price: 24, desc: '大角度横扫，每次命中有 12% 几率回复 1 点生命' },
  fist:     { name: '动力铁拳', type: 'melee', color: '#ff7a59',
              dmg: [14, 23, 36, 56], cd: [0.85, 0.8, 0.74, 0.66], range: 70, hitR: 24, thrust: 0.18,
              scale: { melee: 1.3 }, knock: 45, stun: 0.5, price: 20, desc: '近距离重拳，大幅击退并短暂击晕' },
  lance:    { name: '熔火长枪', type: 'melee', color: '#ff9e40',
              dmg: [9, 15, 23, 36], cd: [1.0, 0.94, 0.87, 0.78], range: 150, hitR: 15, thrust: 0.26, burn: 0.5,
              scale: { melee: 0.9 }, knock: 8, price: 22, desc: '长距离突刺，贯穿并点燃敌人' },
  minigun:  { name: '加特林', type: 'ranged', color: '#ffe57f',
              dmg: [2, 3, 5, 7], cd: [0.13, 0.12, 0.11, 0.1], range: 320,
              scale: { ranged: 0.35 }, knock: 1, price: 22, proj: { speed: 800, pierce: 0, size: 3, jitter: 0.14 }, desc: '射速极高，弹道略散' },
  sniper:   { name: '狙击步枪', type: 'ranged', color: '#80cbc4',
              dmg: [30, 50, 80, 125], cd: [2.4, 2.25, 2.1, 1.9], range: 720,
              scale: { ranged: 2.0 }, critBonus: 20, knock: 14, price: 26, proj: { speed: 1400, pierce: 2, size: 3.5, tracer: true }, desc: '超远射程、高暴击，子弹可贯穿 2 个敌人' },
  ricochet: { name: '弹射枪', type: 'ranged', color: '#aed581',
              dmg: [6, 9, 14, 21], cd: [0.9, 0.85, 0.78, 0.7], range: 360,
              scale: { ranged: 0.8 }, knock: 3, price: 20, proj: { speed: 760, pierce: 0, size: 4, bounce: [1, 2, 2, 3] }, desc: '子弹命中后弹向附近的另一个敌人' },

  /* ---- 需要解锁的强力武器：输出高，但价格贵、各有短板 ---- */
  swarm:    { name: '蜂群导弹', type: 'ranged', color: '#ff8a80',
              dmg: [6, 10, 15, 23], cd: [1.6, 1.5, 1.4, 1.25], range: 430,
              scale: { ranged: 0.6 }, knock: 5, price: 40, proj: { speed: 380, pierce: 0, size: 4.5, count: [3, 3, 4, 5], spread: 1.4, homing: 5, explode: [40, 44, 48, 54] }, desc: '一次发射多枚追踪导弹，命中后小范围爆炸' },
  tesla:    { name: '特斯拉线圈', type: 'ranged', color: '#8c9eff',
              dmg: [5, 8, 12, 18], cd: [1.0, 0.94, 0.88, 0.8], range: 260,
              scale: { ranged: 0.5 }, knock: 2, price: 42, proj: { tesla: [3, 4, 5, 6] }, desc: '同时电击射程内最近的多个敌人；射程较短' },

  laser:    { name: '光束炮', type: 'ranged', color: '#ff5fd2',
              dmg: [4, 6, 10, 15], cd: [0.42, 0.39, 0.36, 0.32], range: 240,
              scale: { ranged: 0.5 }, knock: 1, price: 40, proj: { hitscan: true, beam: 3 }, desc: '高频贯穿光束，射程较短' },
  flamer:   { name: '火焰喷射器', type: 'ranged', color: '#ff8a3d',
              dmg: [2, 3, 5, 8], cd: [0.36, 0.34, 0.31, 0.28], range: 155,
              scale: { ranged: 0.3, melee: 0.25 }, knock: 0, price: 36, proj: { speed: 420, pierce: 1, size: 7, count: [3, 3, 4, 4], spread: 0.5, burn: 0.4, flame: true }, desc: '近距离喷火并点燃敌人（每秒额外受伤）' },
  singularity: { name: '奇点发射器', type: 'ranged', color: '#b388ff',
              dmg: [3, 5, 8, 12], cd: [3.6, 3.4, 3.1, 2.8], range: 380,
              scale: { ranged: 0.4 }, knock: 0, price: 48, proj: { speed: 200, pierce: 999, size: 10, singularity: [110, 120, 130, 145] }, desc: '发射黑洞，把周围敌人吸到一起并持续伤害；冷却很长' },
};
export const WEAPON_PRICE_MUL = [1, 1.9, 3.4, 6];

/* ---------------- 武器套装 ----------------
 * 每把武器带 1~2 个标签；同标签的武器（同名重复也算）达到数量就获得加成，数值取已达到的最高一档。
 */
export const WEAPON_SETS = {
  tool:    { name: '工具', color: '#ffb74d', tiers: [[2, { engineering: 2, harvest: 5 }], [4, { engineering: 5, harvest: 12, atkSpd: 5 }]] },
  energy:  { name: '能量', color: '#82b1ff', tiers: [[2, { crit: 5 }], [3, { crit: 8, dmgPct: 8 }], [5, { crit: 12, dmgPct: 15 }]] },
  heavy:   { name: '重击', color: '#ff8a65', tiers: [[2, { dmgPct: 6 }], [4, { dmgPct: 12, armor: 3 }]] },
  precise: { name: '精准', color: '#a5d6a7', tiers: [[2, { range: 25 }], [3, { range: 45, crit: 5 }], [5, { range: 70, crit: 8, ranged: 3 }]] },
};
const WEAPON_TAGS = {
  wrench: ['tool'], chainsaw: ['tool'], hammer: ['tool', 'heavy'], blade: ['energy'], harpoon: ['precise'],
  nailgun: ['tool', 'precise'], arc: ['energy'], shotgun: ['heavy'], railgun: ['energy', 'precise'],
  rocket: ['heavy'], disc: ['precise'], frost: ['energy'],
  laser: ['energy', 'precise'], flamer: ['heavy', 'tool'], singularity: ['energy'],
  drill: ['tool', 'heavy'], whip: ['energy', 'precise'], scythe: ['heavy'], fist: ['heavy', 'tool'], lance: ['heavy', 'precise'],
  minigun: ['heavy', 'tool'], sniper: ['precise'], ricochet: ['precise', 'tool'], swarm: ['heavy', 'energy'], tesla: ['energy'],
};
for (const id in WEAPON_TAGS) WEAPONS[id].tags = WEAPON_TAGS[id];

/* 统计一组武器的套装情况：[{ key, count, level(0=未激活), mods, next }] */
export function setStatus(weaponIds) {
  const cnt = {};
  for (const id of weaponIds) for (const t of WEAPONS[id].tags || []) cnt[t] = (cnt[t] || 0) + 1;
  return Object.keys(WEAPON_SETS).map(key => {
    const s = WEAPON_SETS[key], c = cnt[key] || 0;
    let level = 0;
    s.tiers.forEach(([need], i) => { if (c >= need) level = i + 1; });
    const next = s.tiers[level] ? s.tiers[level][0] : null;
    return { key, count: c, level, mods: level ? s.tiers[level - 1][1] : null, next };
  });
}

/* ---------------- 道具 ----------------
 * rarity：1 普通 / 2 稀有 / 3 史诗 / 4 传说
 * mods：属性改动；special：特殊效果（在 core.js 里实现）
 */
export const ITEMS = {
  battery:   { name: '备用电池', rarity: 1, price: 12, mods: { maxHp: 3 } },
  grease:    { name: '润滑油', rarity: 1, price: 14, mods: { atkSpd: 6 } },
  scope:     { name: '瞄准镜', rarity: 1, price: 12, mods: { range: 25 } },
  plate:     { name: '铁皮护板', rarity: 1, price: 15, mods: { armor: 2, speed: -2 } },
  spring:    { name: '弹簧鞋', rarity: 1, price: 13, mods: { speed: 5 } },
  clover:    { name: '四叶草', rarity: 1, price: 14, mods: { luck: 10 } },
  gloves:    { name: '战术手套', rarity: 1, price: 14, mods: { melee: 2 } },
  ammo:      { name: '穿甲弹', rarity: 1, price: 14, mods: { ranged: 2 } },
  toolbox:   { name: '工具箱', rarity: 1, price: 14, mods: { engineering: 2 } },
  magnet:    { name: '小磁铁', rarity: 1, price: 10, mods: { pickup: 30 } },
  bandage:   { name: '纳米绷带', rarity: 1, price: 13, mods: { regen: 2 } },
  fang:      { name: '吸血獠牙', rarity: 1, price: 15, mods: { lifesteal: 2 } },
  seed:      { name: '星屑种子', rarity: 1, price: 15, mods: { harvest: 5 } },
  coffee:    { name: '浓缩咖啡', rarity: 1, price: 12, mods: { atkSpd: 10, regen: -1 } },
  lens:      { name: '碎裂透镜', rarity: 1, price: 14, mods: { crit: 3 } },
  feather:   { name: '轻羽', rarity: 1, price: 13, mods: { dodge: 3 } },
  whetstone: { name: '磨刀石', rarity: 1, price: 15, mods: { dmgPct: 4, speed: -1 } },

  turret:    { name: '哨戒炮塔', rarity: 2, price: 30, mods: { engineering: 1 }, special: { turret: 1 }, desc: '每波开始时在附近部署一座自动炮塔（伤害随工程学提升）' },
  mine:      { name: '地雷投放器', rarity: 2, price: 28, mods: {}, special: { mine: 1 }, desc: '定期在身边布雷，敌人踩中即爆炸（伤害随工程学提升）' },
  drone:     { name: '环绕无人机', rarity: 2, price: 32, mods: {}, special: { drone: 1 }, desc: '一架无人机环绕你飞行，撞击敌人（伤害随工程学提升）' },
  adrenaline:{ name: '肾上腺素', rarity: 2, price: 26, mods: { dmgPct: 5, speed: 5, atkSpd: 5 } },
  piggy:     { name: '储蓄芯片', rarity: 2, price: 25, mods: {}, special: { interest: 1 }, max: 2, desc: '每波结束获得当前星屑 10% 的利息（最多 20）' },
  helmet:    { name: '钛合金头盔', rarity: 2, price: 28, mods: { armor: 3, maxHp: 3, speed: -3 } },
  regenCore: { name: '再生核心', rarity: 2, price: 28, mods: { regen: 4, maxHp: 2 } },
  spikes:    { name: '尖刺外壳', rarity: 2, price: 26, mods: { armor: 1 }, special: { thorns: 1 }, desc: '被敌人撞到时，对其反弹伤害' },
  bloodbag:  { name: '血包', rarity: 2, price: 27, mods: { lifesteal: 2 }, special: { pickupHeal: 1 }, desc: '拾取星屑时有 8% 几率回复 1 点生命' },
  goggles:   { name: '夜视仪', rarity: 2, price: 28, mods: { crit: 5, range: 20 } },
  powder:    { name: '火药桶', rarity: 2, price: 30, mods: { dmgPct: 3 }, special: { boom: 1 }, desc: '敌人死亡时有 15% 几率爆炸，伤及周围敌人' },
  jetpack:   { name: '推进背包', rarity: 2, price: 27, mods: { speed: 8, dodge: 3 } },
  scrapbag:  { name: '拾荒袋', rarity: 2, price: 24, mods: { pickup: 20 }, special: { doubleDrop: 1 }, max: 3, desc: '敌人有 10% 几率掉落双倍星屑' },
  berserk:   { name: '狂暴芯片', rarity: 2, price: 27, mods: { dmgPct: 12, armor: -2 } },

  reactor:   { name: '微型反应堆', rarity: 3, price: 55, mods: { dmgPct: 12, atkSpd: 8, maxHp: -3 } },
  exo:       { name: '外骨骼', rarity: 3, price: 52, mods: { melee: 5, armor: 2, speed: 3 } },
  barrel:    { name: '精密枪管', rarity: 3, price: 52, mods: { ranged: 5, range: 40 } },
  phoenix:   { name: '凤凰羽', rarity: 3, price: 60, mods: {}, special: { revive: 1 }, max: 2, desc: '死亡时消耗此道具，满血复活并震退周围敌人' },
  medbay:    { name: '急救舱', rarity: 3, price: 50, mods: { maxHp: 8, regen: 3 } },
  luckycat:  { name: '招财猫', rarity: 3, price: 50, mods: { luck: 25, harvest: 8 }, max: 2 },
  overclock: { name: '超频模块', rarity: 3, price: 48, mods: { atkSpd: 18, regen: -2 } },
  rage:      { name: '绝境协议', rarity: 3, price: 45, mods: { maxHp: 3 }, special: { rage: 1 }, desc: '生命低于 50% 时，伤害 +30%' },
  shieldgen: { name: '护盾发生器', rarity: 3, price: 55, mods: { armor: 2 }, special: { shield: 1 }, desc: '每 8 秒充能一层护盾，抵挡一次伤害' },
  medal:     { name: '战意徽章', rarity: 3, price: 50, mods: {}, special: { killStack: 1 }, desc: '本波每击杀一个敌人，伤害 +0.3%（最多 +35%）' },

  starcore:  { name: '星核碎片', rarity: 4, price: 95, mods: { dmgPct: 15, maxHp: 10, speed: 5, luck: 15 } },
  twinEngine:{ name: '双生引擎', rarity: 4, price: 100, mods: { atkSpd: 30, speed: 10, armor: -3 } },
  hydra:     { name: '九头蛇弹匣', rarity: 4, price: 110, mods: { ranged: 3 }, special: { multishot: 1 }, desc: '远程武器每次多发射 1 枚弹丸' },
  titan:     { name: '泰坦装甲', rarity: 4, price: 100, mods: { armor: 8, maxHp: 15, speed: -8 } },
  crown:     { name: '血族王冠', rarity: 4, price: 105, mods: { lifesteal: 10, dmgPct: 10, regen: -3 } },
  midas:     { name: '点金手', rarity: 4, price: 90, mods: { harvest: 25 }, special: { doubleDrop: 2 }, max: 1, desc: '敌人有 20% 几率掉落双倍星屑' },

  /* ---- 回复塔：普通商店道具 ---- */
  healtower: { name: '回复塔', rarity: 2, price: 32, mods: { engineering: 1 }, special: { healTower: 1 }, max: 3, desc: '每波开始时在附近部署一座回复塔：你在射程内时，每 2.4 秒向你发射一颗治疗弹（回复量随工程学提升）' },

  /* ---- 需要解锁的强力道具：收益大，代价也大 ---- */
  overdrive: { name: '超载核心', rarity: 4, price: 120, mods: { atkSpd: 40, dmgPct: 20 }, special: { hpDrain: 1 }, max: 1, desc: '每 3 秒流失 1 点生命（不会因此死亡）' },
  aegis:     { name: '神盾阵列', rarity: 4, price: 115, mods: { armor: 10, maxHp: 10, speed: -15, atkSpd: -10 }, special: { shield: 1 }, max: 1, desc: '额外一层护盾，但非常笨重' },
  chrono:    { name: '时停怀表', rarity: 3, price: 75, mods: { dmgPct: -8 }, special: { freeze: 1 }, max: 1, desc: '每 12 秒冻结全场敌人 1.5 秒（首领只减速）' },
  goldheart: { name: '黄金心脏', rarity: 4, price: 100, mods: { maxHp: 25, regen: 6, harvest: -10, dmgPct: -5 }, max: 1, desc: '大幅提升生存，但收获减少' },
};

/* ---------------- 敌人 ----------------
 * 生命 = (hp + hpPer × (波次-1)) × enemyHpMul(波次)；伤害同理
 */
export const ENEMIES = {
  crawler:  { name: '爬行虫',   hp: 4,    hpPer: 1.8, dmg: 1, dmgPer: 0.4,  spd: 95,  r: 14, drop: 1,  color: '#a8673f', dark: '#3a1d12' },
  mini:     { name: '幼虫',     hp: 2,    hpPer: 0.8, dmg: 1, dmgPer: 0.3,  spd: 125, r: 9,  drop: 1,  color: '#c98a68', dark: '#4d2618', dropChance: 0.5 },
  darter:   { name: '疾行虫',   hp: 3,    hpPer: 1.3, dmg: 1, dmgPer: 0.35, spd: 170, r: 11, drop: 1,  color: '#c99a55', dark: '#4a2e12' },
  spitter:  { name: '吐酸虫',   hp: 8,    hpPer: 2.5, dmg: 1, dmgPer: 0.4,  spd: 80,  r: 15, drop: 1,  color: '#9c4a42', dark: '#381410', ai: 'ranged' },
  brute:    { name: '甲壳兽',   hp: 24,   hpPer: 7.5, dmg: 2, dmgPer: 0.55, spd: 60,  r: 24, drop: 3,  color: '#7a5040', dark: '#2a170f', knockRes: 0.6 },
  charger:  { name: '冲锋犀',   hp: 14,   hpPer: 4.2, dmg: 2, dmgPer: 0.5,  spd: 72,  r: 17, drop: 2,  color: '#b64a45', dark: '#4a1513', ai: 'charger', knockRes: 0.3 },
  splitter: { name: '分裂囊',   hp: 12,   hpPer: 3.2, dmg: 1, dmgPer: 0.4,  spd: 78,  r: 18, drop: 2,  color: '#c07060', dark: '#4a1e18', split: 3 },
  hive:     { name: '孵化巢',   hp: 55,   hpPer: 13,  dmg: 1, dmgPer: 0.35, spd: 28,  r: 26, drop: 5,  color: '#7d6250', dark: '#2c1d14', ai: 'hive', knockRes: 1 },
  bomber:   { name: '自爆虫',   hp: 6,    hpPer: 2.2, dmg: 4, dmgPer: 0.9,  spd: 118, r: 13, drop: 1,  color: '#c9663a', dark: '#4a1d0c', ai: 'bomber' },
  sniper:   { name: '狙击虫',   hp: 10,   hpPer: 2.8, dmg: 2, dmgPer: 0.55,  spd: 70,  r: 15, drop: 2,  color: '#8c6a55', dark: '#2c1d15', ai: 'sniper' },
  burrower: { name: '钻地虫',   hp: 14,   hpPer: 3.6, dmg: 3, dmgPer: 0.7,  spd: 150, r: 16, drop: 2,  color: '#8a6a4a', dark: '#33220f', ai: 'burrow', knockRes: 0.5 },
  elite:    { name: '重甲虫卫', hp: 260,  hpPer: 70,  dmg: 3, dmgPer: 0.7,  spd: 70,  r: 40, drop: 25, color: '#d4a640', dark: '#3a2608', ai: 'elite', knockRes: 1, bar: true, noDropScale: true },
  mantis:   { name: '暗影螳螂', hp: 200,  hpPer: 55,  dmg: 3, dmgPer: 0.7,  spd: 75,  r: 34, drop: 25, color: '#d4a640', dark: '#3a2608', ai: 'mantis', knockRes: 1, bar: true, noDropScale: true },
  mortar:   { name: '炮击甲虫', hp: 220,  hpPer: 60,  dmg: 3, dmgPer: 0.7,  spd: 60,  r: 36, drop: 25, color: '#c8983c', dark: '#3a2608', ai: 'mortar', knockRes: 1, bar: true, noDropScale: true },
  brood:    { name: '育母虫',   hp: 300,  hpPer: 80,  dmg: 3, dmgPer: 0.7,  spd: 45,  r: 42, drop: 25, color: '#d4a640', dark: '#3a2608', ai: 'brood', knockRes: 1, bar: true, noDropScale: true },
  jelly:    { name: '星核水母', hp: 230,  hpPer: 62,  dmg: 3, dmgPer: 0.7,  spd: 70,  r: 36, drop: 25, color: '#f0c050', dark: '#3a2608', ai: 'jelly', knockRes: 1, bar: true, noDropScale: true },
  queen:    { name: '星屑虫后', hp: 6500, hpPer: 0,   dmg: 5, dmgPer: 0,    spd: 65,  r: 62, drop: 0,  color: '#c02848', dark: '#1e0a10', ai: 'boss', knockRes: 1, bar: true, boss: true },
  warden:   { name: '熔岩巨甲', hp: 7000, hpPer: 0,   dmg: 6, dmgPer: 0,    spd: 52,  r: 64, drop: 0,  color: '#d8402a', dark: '#140808', ai: 'warden', knockRes: 1, bar: true, boss: true },
  carrier:  { name: '虫群母舰', hp: 5500, hpPer: 0,   dmg: 5, dmgPer: 0,    spd: 80,  r: 58, drop: 0,  color: '#c02848', dark: '#160a0e', ai: 'carrier', knockRes: 1, bar: true, boss: true },
};

/* 刷怪表：[类型, 权重, 从第几波开始出现] */
export const SPAWN_TABLE = [
  ['crawler', 10, 1],
  ['darter', 5, 2],
  ['spitter', 3.5, 4],
  ['brute', 2.5, 5],
  ['bomber', 2.5, 6],
  ['charger', 2.5, 7],
  ['sniper', 1.1, 8],
  ['splitter', 2, 9],
  ['hive', 0.5, 11],
  ['burrower', 1.6, 12],
];
/* 精英波：波次 → 精英数量 */
export const ELITE_WAVES = { 5: 1, 10: 2, 15: 2, 18: 3 };
/* 精英种类：每个精英位从中随机挑选（同一波尽量不重复） */
export const ELITE_TYPES = ['elite', 'mantis', 'mortar', 'brood', 'jelly'];

/* ---------------- 模式 ----------------
 * 正常模式：第 1~20 波，第 20 波击败星屑虫后即通关。
 * 无尽模式：通关后选择继续，从第 21 波起无限进行；
 *           每 10 波（30、40……）虫后再次登场，其余每 5 波出精英，精英数量逐渐增加。
 */
export function isBossWave(w) { return w === MAX_WAVE || (w > MAX_WAVE && w % 10 === 0); }
/* 第 20 波固定是星屑虫后；无尽模式里三个 Boss 每 10 波轮换 */
const BOSS_ROTATION = ['queen', 'warden', 'carrier'];
export function bossFor(w) { return w <= MAX_WAVE ? 'queen' : BOSS_ROTATION[Math.floor(w / 10 - 2) % 3]; }
export function eliteCount(w) {
  if (ELITE_WAVES[w]) return ELITE_WAVES[w];
  if (w > MAX_WAVE && w % 5 === 0 && !isBossWave(w)) return 2 + Math.floor((w - MAX_WAVE) / 10);
  return 0;
}

/* ---------------- 成长曲线 ---------------- */
export function waveDuration(w) { return Math.min(60, 15 + w * 5); }                 // Boss 波没有倒计时（见 isBossWave）
export function spawnRate(w) { return 1.3 + w * 0.3 + 0.006 * w * w; }                             // 每秒刷怪数
export function enemyHpMul(w) { const x = w - 1; return 1 + 0.02 * x + 0.01 * x * x + 0.0005 * x * x * x; } // 敌人生命随波次加速成长
export function enemyDmgMul(w) { return 1 + 0.02 * (w - 1) + 0.004 * (w - 1) * (w - 1); } // 敌人伤害随波次加速成长
export function enemySpdMul(w) { return 1 + 0.012 * (w - 1); }                       // 敌人每波略微变快
export function priceMul(w) { return 1 + 0.15 * (w - 1) + 0.006 * (w - 1) * (w - 1); } // 商店价格随波次上涨
export function dropRate(w) { return Math.max(0.5, Math.min(1, 1.1 - 0.03 * w)); }      // 普通敌人掉星屑的几率（后期最低 50%）
export function xpForLevel(lv) { return (lv + 3) * (lv + 3); }                      // 升到下一级所需经验
