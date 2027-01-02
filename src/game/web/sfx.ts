// ---------------- 효과음: 파일 없이 WebAudio로 직접 만든 소리 (저작권 걱정 없음) ----------------
export type Sfx = 'hit' | 'crit' | 'skill' | 'hurt' | 'kill' | 'boss' | 'heal' | 'warn' | 'win' | 'lose' | 'shot' | 'reload' | 'block';
let audio: AudioContext | null = null;
const lastPlay: Partial<Record<Sfx, number>> = {};
export function sfx(kind: Sfx) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio = audio ?? new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const a = audio;
    const now = a.currentTime;
    // 같은 소리가 한꺼번에 겹치지 않게
    if ((lastPlay[kind] ?? -1) > now - (kind === 'hit' || kind === 'shot' ? 0.06 : 0.1)) return;
    lastPlay[kind] = now;
    const master = a.createGain();
    master.gain.value = 0.18;
    master.connect(a.destination);
    const tone = (type: OscillatorType, f0: number, f1: number, dur: number, at = 0, vol = 1) => {
      const o = a.createOscillator();
      const g = a.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, now + at);
      o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), now + at + dur);
      g.gain.setValueAtTime(0.0001, now + at);
      g.gain.exponentialRampToValueAtTime(vol, now + at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + at + dur);
      o.connect(g).connect(master);
      o.start(now + at);
      o.stop(now + at + dur + 0.02);
    };
    const noise = (dur: number, freq: number, at = 0, vol = 1) => {
      const len = Math.floor(a.sampleRate * dur);
      const buf = a.createBuffer(1, len, a.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = a.createBufferSource();
      src.buffer = buf;
      const f = a.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = freq;
      const g = a.createGain();
      g.gain.value = vol;
      src.connect(f).connect(g).connect(master);
      src.start(now + at);
    };
    switch (kind) {
      case 'hit': noise(0.07, 1800, 0, 0.7); tone('square', 320, 140, 0.06, 0, 0.25); break;
      case 'shot': noise(0.05, 2400, 0, 0.5); tone('triangle', 900, 260, 0.07, 0, 0.22); break;
      case 'reload': tone('square', 180, 240, 0.05, 0, 0.25); noise(0.05, 1500, 0.5, 0.5); tone('triangle', 700, 1100, 0.12, 1.05, 0.3); break;
      case 'block': noise(0.12, 420, 0, 0.9); tone('square', 120, 70, 0.1, 0, 0.3); break;
      case 'crit': noise(0.12, 2600, 0, 0.9); tone('square', 880, 220, 0.12, 0, 0.35); tone('triangle', 1320, 660, 0.1, 0.02, 0.3); break;
      case 'skill': tone('sawtooth', 220, 880, 0.18, 0, 0.3); tone('triangle', 660, 1320, 0.22, 0.05, 0.3); noise(0.2, 1200, 0.02, 0.4); break;
      case 'hurt': tone('square', 200, 80, 0.14, 0, 0.45); noise(0.08, 600, 0, 0.5); break;
      case 'kill': tone('triangle', 520, 1040, 0.08, 0, 0.35); tone('triangle', 780, 1560, 0.1, 0.05, 0.3); break;
      case 'boss': noise(0.5, 300, 0, 1); tone('sawtooth', 120, 40, 0.5, 0, 0.5); break;
      case 'heal': tone('sine', 660, 990, 0.2, 0, 0.35); tone('sine', 990, 1320, 0.25, 0.08, 0.3); break;
      case 'warn': tone('square', 440, 440, 0.07, 0, 0.2); tone('square', 440, 440, 0.07, 0.12, 0.2); break;
      case 'win': [523, 659, 784, 1047].forEach((f, i) => tone('triangle', f, f, 0.18, i * 0.11, 0.35)); break;
      case 'lose': [392, 330, 262].forEach((f, i) => tone('triangle', f, f * 0.97, 0.26, i * 0.18, 0.3)); break;
    }
  } catch {}
}
