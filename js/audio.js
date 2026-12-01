/* =========================================================
 *  星屑拾荒者 · 合成音效（WebAudio，无需任何音频文件）
 *  平台不支持 WebAudio 时自动静音运行。
 * ========================================================= */
import { createAudioContext, storage } from './platform.js';

export const Sfx = (() => {
  let ac = null, master = null, noiseBuf = null, failed = false;
  let muted = storage.get('ss-muted') === '1';
  const last = Object.create(null);

  function init() {
    if (ac || failed) return;
    ac = createAudioContext();
    if (!ac) { failed = true; return; }
    try {
      master = ac.createGain();
      master.gain.value = 0.5;
      master.connect(ac.destination);
      const sr = ac.sampleRate || 44100;
      noiseBuf = ac.createBuffer(1, Math.floor(sr * 0.6), sr);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { failed = true; ac = null; master = null; }
  }
  function resume() {
    init();
    try { if (ac && ac.state === 'suspended' && ac.resume) ac.resume(); } catch (e) { /* ignore */ }
  }

  function tone(f1, f2, dur, type, vol, delay = 0) {
    const t = ac.currentTime + delay;
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f1, t);
    if (f2 && f2 !== f1) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.03);
  }
  function noise(dur, vol, freq, delay = 0, type = 'lowpass') {
    if (!noiseBuf) return;
    const t = ac.currentTime + delay;
    const s = ac.createBufferSource(); s.buffer = noiseBuf;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    let f = null;
    try { f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; } catch (e) { f = null; }
    if (f) { s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(master);
    s.start(t); s.stop(t + dur + 0.03);
  }

  const defs = {
    shoot:   () => tone(760, 380, 0.06, 'square', 0.03),
    rocket:  () => { noise(0.25, 0.07, 900); tone(200, 90, 0.2, 'sawtooth', 0.035); },
    melee:   () => noise(0.07, 0.06, 3200, 0, 'bandpass'),
    slam:    () => { noise(0.3, 0.16, 500); tone(120, 50, 0.25, 'sine', 0.18); },
    hit:     () => tone(300, 140, 0.05, 'triangle', 0.045),
    kill:    () => { noise(0.09, 0.06, 2200, 0, 'bandpass'); tone(520, 160, 0.08, 'square', 0.02); },
    pickup:  () => tone(1100 + Math.random() * 300, 1800, 0.05, 'sine', 0.045),
    heal:    () => { tone(600, 900, 0.12, 'sine', 0.09); tone(900, 1300, 0.12, 'sine', 0.07, 0.08); },
    hurt:    () => { tone(240, 70, 0.22, 'sawtooth', 0.13); noise(0.12, 0.08, 800); },
    death:   () => { tone(300, 40, 0.9, 'sawtooth', 0.16); noise(0.8, 0.18, 600); },
    explode: () => { noise(0.35, 0.14, 700); tone(110, 40, 0.3, 'sine', 0.11); },
    zap:     () => tone(1400, 300, 0.09, 'sawtooth', 0.035),
    rail:    () => { tone(2000, 200, 0.25, 'sawtooth', 0.05); noise(0.2, 0.05, 4000, 0, 'highpass'); },
    levelup: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.14, 'triangle', 0.09, i * 0.07)),
    buy:     () => { tone(1200, 1600, 0.07, 'sine', 0.09); tone(1600, 2200, 0.1, 'sine', 0.07, 0.06); },
    sell:    () => tone(900, 600, 0.1, 'sine', 0.09),
    error:   () => tone(160, 120, 0.15, 'square', 0.05),
    click:   () => tone(700, 900, 0.04, 'sine', 0.045),
    waveStart: () => [392, 523, 659].forEach((f, i) => tone(f, f, 0.16, 'square', 0.045, i * 0.09)),
    waveEnd: () => [659, 784, 988, 1319].forEach((f, i) => tone(f, f, 0.15, 'triangle', 0.08, i * 0.08)),
    boss:    () => { tone(90, 60, 1.0, 'sawtooth', 0.12); tone(135, 90, 1.0, 'sawtooth', 0.07); },
    eshoot:  () => tone(420, 260, 0.08, 'triangle', 0.028),
    dodge:   () => tone(900, 1400, 0.06, 'sine', 0.045),
    shield:  () => tone(500, 1200, 0.15, 'triangle', 0.08),
    crate:   () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, f, 0.1, 'sine', 0.08, i * 0.05)),
  };
  const gaps = { shoot: 0.05, hit: 0.035, pickup: 0.035, kill: 0.04, melee: 0.05, explode: 0.07, zap: 0.06, eshoot: 0.08, hurt: 0.05 };

  function play(name, gap) {
    if (muted || !ac || !master || !defs[name]) return;
    if (ac.state && ac.state !== 'running') return;
    const g = gap != null ? gap : (gaps[name] || 0.03);
    const t = ac.currentTime;
    if (last[name] != null && t - last[name] < g) return;
    last[name] = t;
    try { defs[name](); } catch (e) { /* 忽略音频异常 */ }
  }

  return {
    init, resume, play,
    isMuted: () => muted,
    setMuted(m) { muted = m; storage.set('ss-muted', m ? '1' : '0'); },
    toggle() { this.setMuted(!muted); return muted; },
  };
})();
