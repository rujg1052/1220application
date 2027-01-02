'use dom';

// Phaser로 그리는 전투 화면. 앱 안의 웹뷰(Expo DOM 컴포넌트)에서 돌아갑니다.
// 전투 규칙은 ../engine.ts, 자동 조작은 ../auto.ts를 그대로 쓰고, 여기서는 그림·애니메이션·효과·조작만 담당합니다.
// 파티: 리더 1명은 조이스틱(또는 AUTO), 동료 2명은 자동. 동료 스킬은 오른쪽 아래 작은 얼굴 버튼으로.
import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CHARACTER_BY_ID, CharacterDef } from '../characters';
import { STAGES, StageDef } from '../stages';
import { BattleState, createBattle, HIT_STAR_LIMIT, Hero, Input, Monster, MONSTER_STATS, step } from '../engine';
import { autoInput } from '../auto';
import { towerStage } from '../tower';
import { ART } from './artData';
import { HARD_MUL, hardParSeconds, parSeconds } from '../economy';

const T = 32; // 타일 크기(게임 안 단위). 캐릭터 그림 한 칸은 몇 px이든 이 크기에 맞춰 줄여 그림
// 휴대폰 화면의 실제 픽셀 밀도로 그려야 고해상도 캐릭터 그림이 뭉개지지 않음 (최대 3배)
const DPR = Math.min(3, Math.max(1, Math.round((typeof window !== 'undefined' && window.devicePixelRatio) || 1)));
const HERO_SIZE = 46; // 예전 걷기 그림(가로 4칸)의 크기
const HERO_SIZE_SD = 74; // SD 그림(가로 18칸): 칸 96 안에 키 약 78px(4등신)으로 그려져 있어 조금 크게
// SD 그림 칸 배치 (art/heroes/<id>.png 가로 18칸): 걷기·대기·공격·스킬·맞음
const SD_ANIMS = [
  { key: 'walk', start: 0, n: 4, rate: 9, loop: true },
  { key: 'idle', start: 4, n: 4, rate: 3, loop: true },
  { key: 'attack', start: 8, n: 4, rate: 18, loop: false },
  { key: 'skill', start: 12, n: 4, rate: 9, loop: false },
  { key: 'hit', start: 16, n: 2, rate: 8, loop: false },
] as const;
const SD_COLS = 18;
// 줄 순서: 8줄(정면·반측면·측면·반측면 뒤·뒤 …) / 4줄(옛 배치: 아래·왼쪽·오른쪽·위)
const DIRS8 = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right'];
const DIRS4 = ['down', 'left', 'right', 'up'];
const BY_ANGLE = ['right', 'down_right', 'down', 'down_left', 'left', 'up_left', 'up', 'up_right'];

/** 자동전투·배속·소리 설정 (다음 전투에도 유지) */
const PREF_KEY = 'battle:prefs:v1';
type Prefs = { auto: boolean; speed: 1 | 2; sound: boolean };
function loadPrefs(): Prefs {
  try {
    const v = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}');
    return { auto: v.auto !== false, speed: v.speed === 2 ? 2 : 1, sound: v.sound !== false };
  } catch {
    return { auto: true, speed: 1, sound: true };
  }
}
function savePrefs(p: Prefs) {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {}
}

// ---------------- 효과음: 파일 없이 WebAudio로 직접 만든 소리 (저작권 걱정 없음) ----------------
type Sfx = 'hit' | 'crit' | 'skill' | 'hurt' | 'kill' | 'boss' | 'heal' | 'warn' | 'win' | 'lose';
let audio: AudioContext | null = null;
const lastPlay: Partial<Record<Sfx, number>> = {};
function sfx(kind: Sfx) {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    audio = audio ?? new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
    const a = audio;
    const now = a.currentTime;
    // 같은 소리가 한꺼번에 겹치지 않게
    if ((lastPlay[kind] ?? -1) > now - (kind === 'hit' ? 0.06 : 0.1)) return;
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

/** 바라보는 방향(faceX, faceY) → 줄 이름 */
function faceDir(fx: number, fy: number, eight: boolean): string {
  if (eight) return BY_ANGLE[(Math.round(Math.atan2(fy, fx) / (Math.PI / 4)) + 8) % 8];
  return Math.abs(fx) > Math.abs(fy) ? (fx < 0 ? 'left' : 'right') : fy < 0 ? 'up' : 'down';
}
const hexColor = (c: string) => Phaser.Display.Color.HexStringToColor(c.slice(0, 7)).color;

type Props = {
  /** 파티 (리더가 맨 앞, 1~3명) */
  heroIds: string[];
  stageId: number;
  /** 별등의 탑 층 (있으면 stageId 대신) */
  floor?: number;
  attempt: number;
  /** 성장(레벨·돌파·무기·피로) 반영 배율, heroIds와 같은 순서 */
  muls: { hp: number; atk: number; cd: number }[];
  /** 하드 스테이지 */
  hard?: boolean;
  /** 별 ② 조건: 'hits' 리더 피격 5회 이하 (서버 v6), 'hp' 체력 50% 이상 */
  starRule?: 'hits' | 'hp';
  onFinish: (result: { won: boolean; ms: number; hpPct: number; hits: number }) => Promise<void>;
  /** 앱 쪽 초상·컷인용 알림 (맞음·회복·스킬·끝). hp는 0~1 */
  onEvent?: (e: BattleEvent) => Promise<void>;
  dom?: import('expo/dom').DOMProps;
};

export type BattleEvent = { kind: 'hit' | 'heal' | 'skill' | 'won' | 'lost'; hp: number; hero?: string };

type Shared = {
  heroes: CharacterDef[];
  stage: StageDef & { mul?: number; towerFloor?: number };
  input: Input;
  /** 동료 스킬 버튼을 누름 (party 번호) */
  allySkill: boolean[];
  state: BattleState | null;
  auto: boolean;
  speed: 1 | 2;
  sound: boolean;
  /** 실제로 흐른 시간(ms). 2배속이어도 서버에는 이 시간을 보냄 (서버의 너무 빠른 클리어 검사와 맞춤) */
  realMs: number;
  starRule: 'hits' | 'hp';
  finish: (won: boolean, ms: number, hpPct: number, hits: number) => void;
  event: (e: BattleEvent) => void;
};

type HeroView = {
  sprite: Phaser.GameObjects.Sprite;
  shadow: Phaser.GameObjects.Ellipse;
  sd: boolean;
  frame: number;
  cols: number;
  dirs: string[];
  action: { until: number; prio: number } | null;
  lastAttackAt: number;
  lastSkillAt: number;
  lastHitUntil: number;
  lastHp: number;
  bx: number;
  by: number;
  down: boolean;
  /** 타격감: 맞은 순간·내민 순간(ms), 마지막으로 움직인 때, 기본 크기 */
  hitAt: number;
  lungeAt: number;
  lastMoveAt: number;
  scale: number;
};

type Theme = 'forest' | 'autumn' | 'ruin' | 'sky';

type MonsterView = { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse; bar: Phaser.GameObjects.Graphics; dead: boolean; lastHit?: number; punchAt?: number };

// 동작 칸별 머무는 시간(ms): 공격은 예비동작을 길게·휘두름은 짧게·타격에서 멈칫·회복
const SD_TIMING: Record<string, number[]> = { attack: [70, 35, 85, 60], skill: [120, 110, 150, 90], hit: [110, 140] };

// ---------------- 전투 장면 ----------------
class BattleScene extends Phaser.Scene {
  private shared!: Shared;
  private s!: BattleState;
  private heroes: HeroView[] = [];
  private leaderRing!: Phaser.GameObjects.Ellipse;
  private monsterViews = new Map<number, MonsterView>();
  private shotViews = new Map<number, Phaser.GameObjects.Arc>();
  private seenEffects = new Set<number>();
  private seenPops = new Set<number>();
  private lastHitEvent = 0;
  private freezeMs = 0;
  private ended = false;

  constructor() {
    super('battle');
  }

  init(data: { shared: Shared }) {
    this.shared = data.shared;
    this.heroes = [];
    this.monsterViews.clear();
    this.shotViews.clear();
    this.seenEffects.clear();
    this.seenPops.clear();
    this.ended = false;
  }

  preload() {
    this.load.spritesheet('tiles', ART.tiles, { frameWidth: T, frameHeight: T });
    this.load.spritesheet('deco64', ART.deco64, { frameWidth: 64, frameHeight: 64 });
    this.load.spritesheet('deco128', ART.deco128, { frameWidth: 128, frameHeight: 160 });
    for (const h of this.shared.heroes) this.load.image(`src-${h.id}`, (ART.heroes as Record<string, string>)[h.id]);
    for (const k of ['s', 'b', 'k'] as const) {
      this.load.spritesheet(`mon-${k}`, (ART.monsters as Record<string, string>)[k], { frameWidth: T, frameHeight: T });
    }
    // 작은 흰 점(파티클용)
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff, 1).fillCircle(4, 4, 4);
    g.generateTexture('dot', 8, 8);
    g.destroy();
  }

  create() {
    const { heroes, stage } = this.shared;
    this.s = createBattle(heroes, stage);
    this.shared.state = this.s;
    this.drawMap(stage);

    // 주인공들: SD(가로 18칸 × 8줄, 동작별) 또는 예전 걷기 그림(가로 4칸). 칸은 정사각형
    this.leaderRing = this.add.ellipse(0, 0, 26, 10).setStrokeStyle(2, 0xffd34d, 0.9).setDepth(-1);
    this.s.party.forEach((h) => {
      const id = h.def.id;
      const src = this.textures.get(`src-${id}`).getSourceImage() as HTMLImageElement;
      const sd = src.width / src.height > 2;
      const frame = sd ? Math.floor(src.height / 8) : Math.floor(src.width / 4);
      const key = `hero-${id}`;
      if (this.textures.exists(key)) this.textures.remove(key);
      this.textures.addSpriteSheet(key, src, { frameWidth: frame, frameHeight: frame });
      const cols = sd ? SD_COLS : 4;
      const rows = Math.floor(this.textures.get(key).frameTotal / cols);
      const dirs = rows >= 8 ? DIRS8 : DIRS4;
      dirs.forEach((d, row) => {
        for (const a of sd ? SD_ANIMS : [SD_ANIMS[0]]) {
          const ak = `${a.key}-${id}-${d}`;
          this.anims.remove(ak);
          const base = row * cols + a.start;
          if (sd && a.key === 'idle') {
            // 숨쉬기: 0 내쉼 · 1 들이쉬는 중 · 2 가득 · 3 내쉬며 깜빡. 세 번 숨 쉬는 동안 한 번만 깜빡이고
            // 칸마다 머무는 시간을 조금씩 달리해 기계적으로 반복되는 느낌을 줄임 (한 바퀴 약 6.6초)
            const seq: [number, number][] = [
              [0, 520], [1, 300], [2, 460], [1, 280], [0, 640],
              [1, 320], [2, 540], [1, 300], [0, 480],
              [1, 280], [2, 420], [3, 150], [1, 260], [0, 700],
            ];
            this.anims.create({ key: ak, frames: seq.map(([f, duration]) => ({ key, frame: base + f, duration })), frameRate: 10, repeat: -1 });
          } else if (sd && SD_TIMING[a.key]) {
            this.anims.create({ key: ak, frames: SD_TIMING[a.key].map((duration, f) => ({ key, frame: base + f, duration })), frameRate: 10, repeat: 0 });
          } else {
            this.anims.create({
              key: ak,
              frames: this.anims.generateFrameNumbers(key, { start: base, end: base + a.n - 1 }),
              frameRate: a.rate,
              repeat: a.loop ? -1 : 0,
            });
          }
        }
      });
      const shadow = this.add.ellipse(h.x * T, h.y * T + 12, 20, 7, 0x000000, 0.3);
      const sprite = this.add
        .sprite(h.x * T, h.y * T, key, dirs.indexOf('up') * cols)
        .setOrigin(0.5, sd ? 0.76 : 0.6)
        .setScale((frame === T ? T : sd ? HERO_SIZE_SD : HERO_SIZE) / frame);
      this.heroes.push({ sprite, shadow, sd, frame, cols, dirs, action: null, lastAttackAt: -1, lastSkillAt: -1, lastHitUntil: 0, lastHp: h.hp, bx: h.x, by: h.y, down: false,
        hitAt: -1e9, lungeAt: -1e9, lastMoveAt: -1e9, scale: sprite.scaleX });
    });
    for (const k of ['s', 'b', 'k']) {
      if (!this.anims.exists(`mon-${k}`)) {
        this.anims.create({ key: `mon-${k}`, frames: this.anims.generateFrameNumbers(`mon-${k}`, { start: 0, end: 3 }), frameRate: k === 'b' ? 10 : 6, repeat: -1 });
      }
    }
    for (const m of this.s.monsters) this.addMonster(m);

    // 카메라: 리더를 따라감, 화면 가로에 9칸 정도가 보이게
    const cam = this.cameras.main;
    cam.setBackgroundColor('#1d1a26');
    cam.setRoundPixels(true);
    const fit = () =>
      cam.setZoom(DPR * Math.max(1, Math.min(this.scale.width / DPR / (9.5 * T), this.scale.height / DPR / (11 * T))));
    fit();
    this.scale.on('resize', fit);
    cam.startFollow(this.heroes[0].sprite, true, 1, 1);
    cam.fadeIn(350, 0, 0, 0);

    this.scene.launch('ui', { shared: this.shared });
    this.scene.bringToTop('ui');
    const label = stage.towerFloor ? stage.name : `${stage.hardMul ? '하드 ' : ''}${stage.chapter}-${((stage.id - 1) % 5) + 1}  ${stage.name}`;
    this.showBanner(label, stage.hardMul ? '#ff9a7a' : stage.towerFloor ? '#ffe27a' : '#ffffff');
  }

  private addMonster(m: Monster) {
    const st = MONSTER_STATS[m.kind];
    const size = m.size;
    const shadow = this.add.ellipse(m.x * T, m.y * T + 10 * size, 20 * size, 7 * size, 0x000000, 0.3);
    const sprite = this.add.sprite(m.x * T, m.y * T, `mon-${st.sprite}`).setOrigin(0.5, 0.6).setScale(size);
    sprite.play({ key: `mon-${st.sprite}`, startFrame: m.id % 4 });
    if (st.tint) sprite.setTint(st.tint);
    if (m.minion) sprite.setAlpha(0).setScale(size * 0.3);
    if (m.minion) this.tweens.add({ targets: sprite, alpha: 1, scale: size, duration: 300 });
    const bar = this.add.graphics();
    this.monsterViews.set(m.id, { sprite, shadow, bar, dead: false });
  }

  private drawMap(stage: StageDef) {
    const rows = stage.map.length;
    const cols = stage.map[0].length;
    const at = (x: number, y: number) => (y < 0 || y >= rows || x < 0 || x >= cols ? '#' : stage.map[y][x]);
    const M = 8; // 지도 밖 여백(벽)
    // 테마: 1장 봄 숲 · 2장 가을 숲 · 3장 물에 잠긴 폐허(횃불) · 4장 하늘
    this.makeSoftTextures();
    const theme: Theme = stage.floor === 'cloud' ? 'sky' : stage.floor === 'stone' ? 'ruin' : stage.chapter === 2 ? 'autumn' : 'forest';
    this.theme = theme;
    const woods = theme === 'forest' || theme === 'autumn';
    const au = theme === 'autumn';
    const hash = (x: number, y: number, k = 0) => Math.abs(Math.sin(x * 12.9898 + y * 78.233 + k * 37.719) * 43758.5453) % 1;
    const deco = (f: number, x: number, y: number, depth: number, ox = 0.5, oy = 0.5) =>
      this.add.image(x, y, 'deco64', f).setScale(0.5).setOrigin(ox, oy).setDepth(depth);
    const shadow = (x: number, y: number, w: number, h: number, depth: number) => this.add.ellipse(x, y, w, h, 0x000000, 0.22).setDepth(depth);
    // 부드러운 큰 얼룩 노이즈 (칸 4개 단위): 풀 색 얼룩·키 큰 풀숲 자리
    const smooth = (x: number, y: number, k: number, s = 4) => {
      const gx = Math.floor(x / s), gy = Math.floor(y / s);
      const fx = x / s - gx, fy = y / s - gy;
      const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
      const a = hash(gx, gy, k) * (1 - u) + hash(gx + 1, gy, k) * u;
      const b = hash(gx, gy + 1, k) * (1 - u) + hash(gx + 1, gy + 1, k) * u;
      return a * (1 - v) + b * v;
    };
    const ground = (x: number, y: number, px: number, py: number) => {
      const g = deco((au ? 4 : 0) + Math.floor(hash(x, y, 1) * 4), px, py, -20);
      g.setFlipX(hash(x, y, 2) < 0.5).setFlipY(hash(x, y, 3) < 0.5);
      // 풀 색 얼룩: 3칸마다 흐린 동그라미(가장자리가 부드러운)를 진하게·밝게 깔아 평평한 느낌을 없앰
      if (x % 3 === 0 && y % 3 === 0) {
        const p = hash(x, y, 21);
        if (p < 0.55) {
          this.add.image(px + (hash(x, y, 22) - 0.5) * T * 2, py + (hash(x, y, 23) - 0.5) * T * 2, 'softdot')
            .setDisplaySize(T * (3 + p * 6), T * (2 + p * 4)).setDepth(-19)
            .setTint(p < 0.33 ? (au ? 0x3a2a10 : 0x143a18) : 0xfff2b0).setAlpha(p < 0.33 ? 0.28 : 0.16);
        }
      }
    };
    const floorCh = (c: string) => c !== '#' && c !== 'T' && c !== 'R' && c !== '~' && c !== '^';
    for (let y = -M; y < rows + M; y++) {
      for (let x = -M; x < cols + M; x++) {
        const ch = at(x, y);
        const px = x * T + T / 2;
        const py = y * T + T / 2;
        const n = hash(x, y);
        const edge = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].some(floorCh);
        if (ch === '#') {
          if (woods) {
            // 숲: 벽 자리는 풀밭 위에 나무가 빽빽하게, 길 쪽 가장자리는 덤불 울타리
            ground(x, y, px, py);
            const near2 = [[-2, 0], [2, 0], [0, -2], [0, 2], [-1, -1], [1, 1], [-1, 1], [1, -1]].some(([dx, dy]) => floorCh(at(x + dx, y + dy)));
            if (edge) {
              if (at(x, y + 1) !== '#' || n < 0.75) deco(au ? 17 : 16, px + (n - 0.5) * 6, py + T * 0.45, py + T * 0.45, 0.5, 0.85).setScale(0.62);
            } else if ((x + y * 3) % 2 === 0 && n < (near2 ? 0.75 : 0.9)) {
              const pineT = !au && hash(x, y, 5) < 0.28;
              const tx = px + (hash(x, y, 6) - 0.5) * 14;
              const ty = py + T * 0.5 + (hash(x, y, 7) - 0.5) * 8;
              shadow(tx, ty - 2, 44, 14, -15);
              this.add.image(tx, ty, 'deco128', pineT ? 2 : au ? 1 : 0).setOrigin(0.5, 0.94).setScale(0.5 + hash(x, y, 8) * 0.18).setDepth(ty);
            } else if (n < 0.25) deco([10, 32, 19, 20][Math.floor(hash(x, y, 9) * 4)] + (au && hash(x, y, 9) < 0.25 ? 1 : 0), px, py + T * 0.4, py + T * 0.4, 0.5, 0.85);
            continue;
          }
          this.add.image(px, py, 'tiles', at(x, y + 1) === '#' ? 4 : 5).setDepth(-10);
          if (theme === 'ruin') {
            // 폐허: 벽 앞면에 횃불·이끼, 안쪽에 부서진 기둥
            if ((at(x, y + 1) !== '#' || at(x, y - 1) !== '#') && (x + 100) % 4 === 0 && n < 0.7) this.addTorch(px, py + (at(x, y + 1) !== '#' ? 2 : -T * 0.2));
            else if (at(x, y + 1) !== '#' && n < 0.35) deco(27, px, py, -9).setAlpha(0.85);
            else if (!edge && n < 0.06) this.add.image(px, py + T, 'deco128', 3).setOrigin(0.5, 0.95).setScale(0.45).setDepth(py + T);
          } else if (theme === 'sky' && edge && n < 0.14) deco(31, px, py + T * 0.4, py + T * 0.4, 0.5, 0.85);
          continue;
        }
        if (ch === '~') {
          // 물: 위가 물이 아니면 물가(물결 줄)
          this.add.image(px, py, 'tiles', at(x, y - 1) === '~' ? 9 : 10).setDepth(-20);
          continue;
        }
        if (ch === '^') {
          // 하늘 낭떠러지: 위가 섬이면 섬 가장자리
          this.add.image(px, py, 'tiles', at(x, y - 1) === '^' ? 15 : 16).setDepth(-20);
          continue;
        }
        if (stage.floor === 'cloud') {
          // 4장: 구름 바닥, 길(=)은 금빛 별길
          this.add.image(px, py, 'tiles', ch === '=' ? 17 : ch === 'R' ? 13 : 14).setDepth(-20);
          if (ch === 'R' && at(x - 1, y) !== 'R' && at(x, y - 1) !== 'R') deco(31, px + T / 2, py + T * 1.4, py + T * 1.4, 0.5, 1).setScale(0.9);
          continue;
        }
        if (stage.floor === 'stone') {
          // 3장: 젖은 돌바닥 (가끔 이끼 낀 돌), 길(=)은 붉은 융단, 물웅덩이·금
          this.add.image(px, py, 'tiles', ch === '=' ? 11 : ch === 'R' ? 13 : n < 0.2 ? 12 : 8).setDepth(-20);
          if (ch !== '=' && ch !== 'R') {
            if (n > 0.94) deco(28, px, py, -19);
            else if (n > 0.88) deco(29, px, py, -19).setFlipX(n > 0.91);
            else if (n > 0.82) deco(27, px, py, -19).setAlpha(0.8);
            else if (n > 0.79) deco(14, px, py, -18);
          }
          if (ch === 'R' && at(x - 1, y) !== 'R' && at(x, y - 1) !== 'R') deco(30, px + T / 2, py + T * 1.4, py + T * 1.4, 0.5, 1).setScale(0.9);
          continue;
        }
        // 숲 바닥: 흙길(=, 시작점 옆), 꽃(*), 나머지 풀 + 풀포기·꽃·자갈·낙엽
        const nearPath = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('=');
        if (ch === '=' || (ch === 'P' && nearPath)) {
          deco(8 + Math.floor(hash(x, y, 1) * 2), px, py, -20).setFlipX(n < 0.5);
          continue;
        }
        ground(x, y, px, py);
        if (ch === '*') deco(au ? 13 : 12 + Math.floor(hash(x, y, 4) * 2), px, py, -18);
        else if (ch === 'T') {
          // 나무(2×2칸): 왼쪽 위 칸에서 한 그루
          if (at(x - 1, y) !== 'T' && at(x, y - 1) !== 'T') {
            const tx = px + T / 2;
            const ty = py + T * 1.5;
            shadow(tx, ty - 2, 50, 16, -15);
            this.add.image(tx, ty, 'deco128', au ? 1 : hash(x, y, 5) < 0.3 ? 2 : 0).setOrigin(0.5, 0.94).setScale(0.6).setDepth(ty);
          }
        } else if (ch === 'R') {
          if (at(x - 1, y) !== 'R' && at(x, y - 1) !== 'R') {
            shadow(px + T / 2, py + T * 1.3, 48, 14, -15);
            deco(18, px + T / 2, py + T * 1.45, py + T * 1.45, 0.5, 0.85).setScale(1.05);
          }
        } else if (smooth(x, y, 23, 3) > 0.7 && ch !== 'P') {
          // 키 큰 풀숲 (밟고 지나갈 수 있는 장식)
          deco(32, px + (n - 0.5) * 8, py + T * 0.35, -17, 0.5, 0.9).setTint(au ? 0xe8d8a0 : 0xffffff);
        } else if (nearPath && n < 0.35) deco(au ? 11 : 10, px + (n - 0.5) * 10, py, -17, 0.5, 0.6);
        else if (n < 0.12) deco(au ? 11 : 10, px, py, -17, 0.5, 0.6);
        else if (n < 0.18) deco(au ? 13 : 12 + Math.floor(hash(x, y, 4) * 2), px, py, -18);
        else if (n < 0.2) deco(14, px, py, -18);
        else if (au && n < 0.3) deco(15, px, py, -18);
      }
    }
    // 지도 밖 가장자리(화면 끝)에 소품 몇 개: 숲이면 울타리·표지판·상자·통·등불
    if (woods) {
      const props = [21, 22, 23, 24, 33, 20];
      let k = 0;
      for (let y = 1; y < rows - 1; y += 3) {
        for (const x of [0, cols - 1]) {
          if (hash(x, y, 11) < 0.35 && at(x + (x === 0 ? 1 : -1), y) !== '#') {
            const f = props[k++ % props.length];
            deco(f, x * T + T / 2, y * T + T, y * T + T, 0.5, 0.85).setScale(0.55);
          }
        }
      }
    }
    this.addAmbient(theme, cols * T, rows * T);
  }

  private theme: Theme = 'forest';
  private ambient: { o: Phaser.GameObjects.Shape | Phaser.GameObjects.Image; vx: number; vy: number; ph: number; base: number }[] = [];
  private glows: { o: Phaser.GameObjects.Image; ph: number; a: number; r: number }[] = [];
  private torchImgs: Phaser.GameObjects.Image[] = [];

  /** 가장자리가 부드러운 흰 동그라미(얼룩·빛)와 비네트 그림을 한 번만 만듦 */
  private makeSoftTextures() {
    const radial = (key: string, inner: number, outer: number, invert: boolean) => {
      if (this.textures.exists(key)) return;
      const tex = this.textures.createCanvas(key, 128, 128);
      const ctx = tex?.getContext();
      if (!tex || !ctx) return;
      const gr = ctx.createRadialGradient(64, 64, inner, 64, 64, outer);
      gr.addColorStop(0, invert ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,1)');
      gr.addColorStop(1, invert ? 'rgba(0,0,0,1)' : 'rgba(255,255,255,0)');
      ctx.fillStyle = gr;
      ctx.fillRect(0, 0, 128, 128);
      tex.refresh();
    };
    radial('softdot', 0, 64, false);
    radial('vignette', 30, 91, true);
  }

  /** 횃불: 두 칸 그림을 번갈아 + 주변이 따뜻하게 일렁이는 빛 */
  private addTorch(x: number, y: number) {
    const img = this.add.image(x, y, 'deco64', 25).setScale(0.7).setOrigin(0.5, 0.8).setDepth(y + 1);
    this.torchImgs.push(img);
    const g = this.add.image(x, y - 10, 'softdot').setDisplaySize(120, 110).setTint(0xff9a3a).setAlpha(0.35).setDepth(9420).setBlendMode(Phaser.BlendModes.ADD);
    this.glows.push({ o: g, ph: Math.random() * 6, a: 0.35, r: 120 });
  }

  /** 환경 효과: 숲은 날리는 꽃잎·잎과 햇살, 가을은 낙엽·노을빛, 폐허는 어둡게+먼지, 하늘은 반짝이는 별 */
  private addAmbient(theme: Theme, w: number, h: number) {
    const cam = this.cameras.main;
    const vw = this.scale.width / cam.zoom;
    const vh = this.scale.height / cam.zoom;
    const overlay = (color: number, a: number, mode?: Phaser.BlendModes) => {
      const r = this.add.rectangle(0, 0, vw * 3, vh * 3, color, a).setOrigin(0.5).setScrollFactor(0).setDepth(9400);
      r.setPosition(vw / 2, vh / 2);
      if (mode !== undefined) r.setBlendMode(mode);
      return r;
    };
    const count = theme === 'ruin' ? 26 : theme === 'sky' ? 30 : 22;
    const colors =
      theme === 'forest' ? [0xffffff, 0xffd6e8, 0xc8f08a] : theme === 'autumn' ? [0xe8742a, 0xf0b040, 0xc43e1e] : theme === 'ruin' ? [0xcfc6b0] : [0xfff6c0, 0xffffff, 0xbfe4ff];
    for (let i = 0; i < count; i++) {
      const c = colors[i % colors.length];
      const o =
        theme === 'forest' || theme === 'autumn'
          ? this.add.rectangle(0, 0, theme === 'autumn' ? 3 : 2, 2, c, 0.9)
          : this.add.circle(0, 0, theme === 'sky' ? 1.2 : 0.8, c, theme === 'ruin' ? 0.5 : 0.9);
      o.setDepth(9300).setPosition(Math.random() * w, Math.random() * h);
      const fall = theme === 'forest' || theme === 'autumn';
      this.ambient.push({ o, vx: fall ? 10 + Math.random() * 14 : (Math.random() - 0.5) * 4, vy: fall ? 8 + Math.random() * 10 : -2 - Math.random() * 3, ph: Math.random() * 6, base: o.alpha });
    }
    if (theme === 'forest') {
      // 비스듬한 햇살 두 줄기
      for (const [x, wdt] of [[vw * 0.25, 46], [vw * 0.7, 30]]) {
        this.add.rectangle(x, vh * 0.4, wdt, vh * 1.8, 0xfff6c8, 0.07).setAngle(-24).setScrollFactor(0).setDepth(9350).setBlendMode(Phaser.BlendModes.ADD);
      }
    } else if (theme === 'autumn') overlay(0xff8a30, 0.05);
    else if (theme === 'ruin') overlay(0x0c1430, 0.3);
    if (theme === 'forest' || theme === 'autumn') {
      // 구름 그림자: 크고 흐린 그림자가 천천히 지나감
      for (let i = 0; i < 3; i++) {
        const c = this.add.ellipse(Math.random() * w, Math.random() * h, 260 + i * 60, 150 + i * 30, 0x0a1a10, 0.1).setDepth(-14);
        this.ambient.push({ o: c, vx: 6 + i * 2, vy: 2, ph: 0, base: 0.1 });
      }
    }
    // 가장자리 어둡게(비네트): 가운데 전투는 밝게, 화면 끝은 분위기 있게
    if (this.textures.exists('vignette')) {
      this.add.image(vw / 2, vh / 2, 'vignette').setDisplaySize(vw * 1.15, vh * 1.1).setScrollFactor(0).setDepth(9450)
        .setAlpha(theme === 'ruin' ? 0.75 : theme === 'sky' ? 0.25 : 0.45).setTint(theme === 'ruin' ? 0x050818 : theme === 'autumn' ? 0x2a1206 : 0x061408);
    }
    else if (theme === 'sky') overlay(0xfff0d0, 0.05);
  }

  private updateAmbient(now: number, dt: number) {
    if (!this.ambient.length && !this.glows.length) return;
    const cam = this.cameras.main;
    const v = cam.worldView;
    for (const a of this.ambient) {
      const o = a.o;
      o.x += (a.vx + Math.sin(now / 700 + a.ph) * 8) * dt;
      o.y += a.vy * dt;
      if (o instanceof Phaser.GameObjects.Ellipse) {
        // 구름 그림자: 지도 전체를 천천히 가로질러 감
        if (o.x > v.right + 200) o.x = v.left - 200;
        continue;
      }
      if (this.theme === 'forest' || this.theme === 'autumn') o.setAngle((now / 6 + a.ph * 60) % 360);
      else o.setAlpha(a.base * (0.5 + 0.5 * Math.sin(now / 500 + a.ph)));
      // 화면 밖으로 나가면 반대쪽에서 다시
      if (o.x > v.right + 10) o.x = v.left - 5;
      if (o.x < v.left - 10) o.x = v.right + 5;
      if (o.y > v.bottom + 10) o.y = v.top - 5;
      if (o.y < v.top - 10) o.y = v.bottom + 5;
    }
    for (const g of this.glows) {
      const k = 0.85 + 0.15 * Math.sin(now / 90 + g.ph) + 0.05 * Math.sin(now / 37 + g.ph * 2);
      g.o.setAlpha(g.a * k).setDisplaySize(g.r * (0.95 + 0.05 * k), g.r * 0.9 * (0.95 + 0.05 * k));
    }
    const f = Math.floor(now / 160) % 2;
    for (const t of this.torchImgs) t.setFrame(25 + ((f + Math.floor(t.x)) % 2));
  }

  /** 화면 가운데 큰 글씨: 조작 화면(UIScene)이 그림 (카메라 확대와 무관하게) */
  showBanner(text: string, color: string) {
    this.time.delayedCall(50, () => this.game.events.emit('banner', text, color));
  }

  private floatText(x: number, y: number, text: string, color: string, big = false) {
    const t = this.add
      .text(x, y, text, { fontFamily: 'sans-serif', resolution: DPR, fontSize: big ? '17px' : '12px', fontStyle: 'bold', color, stroke: '#000', strokeThickness: big ? 4 : 3 })
      .setOrigin(0.5)
      .setDepth(9000);
    if (big) {
      t.setScale(1.6);
      this.tweens.add({ targets: t, scale: 1, duration: 120, ease: 'Back.easeOut' });
    }
    this.tweens.add({ targets: t, y: y - (big ? 26 : 18), alpha: 0, delay: big ? 180 : 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
  }

  private play(kind: Sfx) {
    if (this.shared.sound) sfx(kind);
  }

  private burst(x: number, y: number, color: number, count = 8) {
    const em = this.add.particles(x, y, 'dot', {
      speed: { min: 40, max: 120 },
      lifespan: 400,
      scale: { start: 0.6, end: 0 },
      tint: color,
      emitting: false,
    });
    em.setDepth(8000);
    em.explode(count);
    this.time.delayedCall(600, () => em.destroy());
  }

  update(_time: number, deltaMs: number) {
    const s = this.s;
    if (!s) return;
    const sh = this.shared;
    const dt = Math.min(0.05, deltaMs / 1000);
    this.heroes.forEach((v, i) => {
      v.bx = s.party[i].x;
      v.by = s.party[i].y;
    });

    if (s.status === 'playing') {
      sh.realMs += Math.min(100, deltaMs);
      // 멈칫(히트스톱): 스킬·치명타가 맞으면 아주 잠깐 전투를 멈춤
      if (s.hitstop > 0) {
        this.freezeMs = s.hitstop * 1000;
        s.hitstop = 0;
      }
      if (this.freezeMs > 0) this.freezeMs -= deltaMs;
      else {
        for (let i = 0; i < sh.speed && s.status === 'playing'; i++) {
          const lead = s.leader;
          let input = sh.input;
          if (sh.auto) {
            // 자동: 조이스틱을 움직이면 그 순간은 직접 조작이 우선, 스킬 버튼도 그대로 됨
            const a = autoInput(s, lead);
            const manual = sh.input.dx !== 0 || sh.input.dy !== 0;
            input = { dx: manual ? sh.input.dx : a.dx, dy: manual ? sh.input.dy : a.dy, attack: false, skill: sh.input.skill || a.skill };
          }
          // 동료: 이동은 자동, 스킬은 얼굴 버튼(AUTO면 알아서도)
          const allies = s.party.map((h, k) => {
            if (k === lead || h.down) return undefined;
            const a = autoInput(s, k);
            const pressed = sh.allySkill[k] && s.t >= h.skillReadyAt;
            if (pressed) sh.allySkill[k] = false;
            return { ...a, skill: pressed || (sh.auto && a.skill) };
          });
          step(s, dt, input, allies);
          if (s.hitstop > 0) break;
        }
      }
    }

    // 주인공들
    const now = this.time.now;
    this.updateAmbient(now, dt);
    const animSpeed = sh.speed;
    s.party.forEach((h, i) => this.drawHero(h, this.heroes[i], now, animSpeed, i === s.leader));
    const lead = s.party[s.leader];
    this.leaderRing.setPosition(lead.x * T, lead.y * T + 12).setVisible(s.party.length > 1 && !lead.down);
    const cam = this.cameras.main;
    const leadView = this.heroes[s.leader];
    if ((cam as unknown as { _follow?: unknown })._follow !== leadView.sprite) cam.startFollow(leadView.sprite, true, 0.2, 0.2);

    // 숫자: 피해(치명타는 크고 노랗게), 맞음, 회복
    for (const p of s.pops) {
      if (this.seenPops.has(p.id)) continue;
      this.seenPops.add(p.id);
      if (p.kind === 'crit') {
        this.floatText(p.x * T, p.y * T - 18, `${p.amount}!`, '#ffd34d', true);
        this.play('crit');
      } else if (p.kind === 'dmg') {
        this.floatText(p.x * T, p.y * T - 16, `${p.amount}`, '#ffffff');
        this.play('hit');
      } else if (p.kind === 'hurt') {
        this.floatText(p.x * T, p.y * T - 18, `-${p.amount}`, '#ff6b6b');
        this.play('hurt');
      } else {
        this.floatText(p.x * T, p.y * T - 18, `+${p.amount}`, '#7dffa8');
        this.play('heal');
      }
    }

    // 몬스터 (싸우는 중에 생긴 졸개·나뉜 슬라임도)
    for (const m of s.monsters) {
      if (!this.monsterViews.has(m.id) && m.hp > 0) this.addMonster(m);
      const v = this.monsterViews.get(m.id);
      if (!v || v.dead) continue;
      const size = m.size;
      if (m.hp <= 0) {
        // 처치: 맞은 방향으로 튕겨 나가며 돌고 사라짐
        v.dead = true;
        v.bar.destroy();
        const st = MONSTER_STATS[m.kind];
        this.burst(m.x * T, m.y * T, st.tint ?? (st.sprite === 's' ? 0x56c271 : st.sprite === 'b' ? 0x8a6bc9 : 0xe8e4d8), st.boss ? 40 : 16);
        const kx = (m.killDx ?? 0) * T * (st.boss ? 0.4 : 1.6);
        const ky = (m.killDy ?? -1) * T * (st.boss ? 0.4 : 1.6);
        v.sprite.setTintFill(0xffffff);
        this.tweens.add({ targets: v.sprite, x: v.sprite.x + kx, y: v.sprite.y + ky - 10, angle: (kx >= 0 ? 1 : -1) * 240, alpha: 0, scale: size * 0.6, duration: 420, ease: 'Cubic.easeOut', onComplete: () => v.sprite.destroy() });
        this.tweens.add({ targets: v.shadow, alpha: 0, duration: 300, onComplete: () => v.shadow.destroy() });
        this.play(st.boss ? 'boss' : 'kill');
        if (st.boss) {
          this.cameras.main.shake(350, 0.015);
          this.cameras.main.flash(200, 255, 230, 200);
        }
        continue;
      }
      v.sprite.setPosition(m.x * T, m.y * T).setDepth(m.y * T);
      v.sprite.setFlipX(m.x > lead.x);
      v.shadow.setPosition(m.x * T, m.y * T + 10 * size).setDepth(m.y * T - 1);
      const st = MONSTER_STATS[m.kind];
      if (m.frozenUntil > s.t) {
        v.sprite.setTint(0x9fe3ff);
        v.sprite.anims.pause();
      } else {
        if (v.sprite.anims.isPaused) v.sprite.anims.resume();
        // 맞는 순간: 흰 번쩍 + 가로로 찌그러졌다 복원
        if (m.hitUntil > (v.lastHit ?? 0)) {
          v.lastHit = m.hitUntil;
          v.punchAt = now;
        }
        const tp = (now - (v.punchAt ?? -1e9)) / 150;
        if (tp >= 0 && tp < 1 && !m.minion) {
          const k = (1 - tp) * (1 - tp);
          v.sprite.setScale(size * (1 + 0.22 * k), size * (1 - 0.16 * k));
        } else if (tp >= 1 && tp < 1.5 && !m.minion) v.sprite.setScale(size);
        if (m.hitUntil > s.t) v.sprite.setTintFill(0xffffff);
        else if (m.mode === 'wind') v.sprite.setTint(Math.floor(now / 80) % 2 ? 0xff5030 : st.tint ?? 0xffffff);
        else if (m.enraged) v.sprite.setTint(Math.floor(now / 200) % 2 ? 0xff5a5a : st.tint ?? 0xffffff);
        else if (m.burnUntil > s.t) v.sprite.setTint(0xffa070);
        else if (st.tint) v.sprite.setTint(st.tint);
        else v.sprite.clearTint();
      }
      // 체력 막대 (표식이 있으면 초록 테두리)
      const w = 22 * size;
      v.bar.clear();
      v.bar.fillStyle(0x000000, 0.6).fillRect(m.x * T - w / 2, m.y * T - 20 * size, w, 4);
      v.bar.fillStyle(st.boss ? 0xff4d4d : 0xe5534b, 1).fillRect(m.x * T - w / 2, m.y * T - 20 * size, (w * m.hp) / m.maxHp, 4);
      if (m.markedUntil > s.t) v.bar.lineStyle(1, 0xc8f7a0, 1).strokeRect(m.x * T - w / 2 - 1, m.y * T - 20 * size - 1, w + 2, 6);
      v.bar.setDepth(9000);
    }

    // 투사체
    const liveShots = new Set<number>();
    for (const shot of s.shots) {
      liveShots.add(shot.id);
      let c = this.shotViews.get(shot.id);
      if (!c) {
        c = this.add.circle(shot.x * T, shot.y * T, shot.r * T, hexColor(shot.color)).setStrokeStyle(2, 0x000000, 0.5).setDepth(8500);
        this.shotViews.set(shot.id, c);
      }
      c.setPosition(shot.x * T, shot.y * T);
    }
    for (const [id, c] of this.shotViews) if (!liveShots.has(id)) {
      c.destroy();
      this.shotViews.delete(id);
    }

    // 엔진이 만든 효과를 화면 효과로
    for (const e of s.effects) {
      if (this.seenEffects.has(e.id)) continue;
      this.seenEffects.add(e.id);
      const color = hexColor(e.color);
      if (e.kind === 'ring') {
        const ring = this.add.circle(e.x * T, e.y * T, 4, color, 0.25).setStrokeStyle(3, color, 0.9).setDepth(7000);
        this.tweens.add({ targets: ring, radius: e.r * T, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        if (e.r >= 3) this.cameras.main.shake(200, 0.01);
        this.burst(e.x * T, e.y * T, color, 20);
      } else if (e.kind === 'line' && e.x2 !== undefined && e.y2 !== undefined) {
        const bolt = this.add.rectangle(e.x * T, e.y * T, 10, 3, color).setDepth(7000);
        bolt.setRotation(Math.atan2(e.y2 - e.y, e.x2 - e.x));
        this.tweens.add({ targets: bolt, x: e.x2 * T, y: e.y2 * T, duration: 110, onComplete: () => bolt.destroy() });
      } else if (e.kind === 'warn') {
        // 보스 공격 예고: 바닥에 붉은 원이 차오르고, 다 차면 터짐
        this.play('warn');
        const ms = Math.max(200, (e.until - s.t) * 1000);
        const edge = this.add.circle(e.x * T, e.y * T, e.r * T, 0xff3b30, 0.12).setStrokeStyle(2, 0xff3b30, 0.9).setDepth(-5);
        const fill = this.add.circle(e.x * T, e.y * T, e.r * T, 0xff3b30, 0.35).setScale(0.05).setDepth(-4);
        this.tweens.add({ targets: fill, scale: 1, duration: ms / sh.speed, ease: 'Linear', onComplete: () => { fill.destroy(); edge.destroy(); } });
      } else if (e.kind === 'cone' && e.angle !== undefined && e.spread !== undefined) {
        // 부채꼴: 예고(붉은 테두리가 차오름) 또는 불길(주황, 짧게)
        const warn = e.color === '#ff3b30';
        if (warn) this.play('warn');
        const ms = Math.max(150, (e.until - s.t) * 1000) / sh.speed;
        const g = this.add.graphics().setDepth(warn ? -4 : 7000);
        const a0 = e.angle - e.spread / 2;
        const a1 = e.angle + e.spread / 2;
        const draw = (k: number) => {
          g.clear();
          g.fillStyle(color, warn ? 0.12 : 0.45).slice(e.x * T, e.y * T, e.r * T, a0, a1, false).fillPath();
          g.lineStyle(2, color, 0.9).slice(e.x * T, e.y * T, e.r * T, a0, a1, false).strokePath();
          if (warn) g.fillStyle(color, 0.35).slice(e.x * T, e.y * T, e.r * T * k, a0, a1, false).fillPath();
        };
        const o = { k: 0.05 };
        draw(o.k);
        this.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: () => draw(o.k), onComplete: () => g.destroy() });
        if (!warn) this.cameras.main.shake(150, 0.008);
      } else if (e.kind === 'aim' && e.x2 !== undefined && e.y2 !== undefined) {
        // 돌진 예고선
        const len = Math.hypot(e.x2 - e.x, e.y2 - e.y) * T;
        const r = this.add.rectangle(e.x * T, e.y * T, len, e.r * T * 2, color, 0.25).setOrigin(0, 0.5).setStrokeStyle(1, color, 0.8).setDepth(-4);
        r.setRotation(Math.atan2(e.y2 - e.y, e.x2 - e.x));
        this.tweens.add({ targets: r, alpha: 0.6, yoyo: true, repeat: 2, duration: Math.max(80, ((e.until - s.t) * 1000) / sh.speed / 6), onComplete: () => r.destroy() });
      } else if (e.kind === 'hit') {
        const slash = this.add.arc(e.x * T, e.y * T, e.crit ? 14 : 10, 200, 340, false, 0xffffff, 0).setStrokeStyle(e.crit ? 3 : 2, color, 0.95).setDepth(7000);
        this.tweens.add({ targets: slash, scale: e.crit ? 2 : 1.6, alpha: 0, duration: e.crit ? 200 : 140, onComplete: () => slash.destroy() });
        if (e.crit) this.cameras.main.shake(70, 0.004);
      }
    }

    if (s.status !== 'playing' && !this.ended) {
      this.ended = true;
      const won = s.status === 'won';
      this.showBanner(won ? (sh.stage.towerFloor ? `${sh.stage.towerFloor}층 돌파!` : 'STAGE CLEAR!') : 'DEFEATED…', won ? '#ffd166' : '#ff6b6b');
      if (won) this.cameras.main.flash(250, 255, 240, 200);
      this.play(won ? 'win' : 'lose');
      // 서버에는 실제로 흐른 시간을 보냄 (2배속이면 게임 시간이 실제보다 빨라서 '너무 빠른 클리어'로 거부되므로)
      // 서버는 3초 미만을 거부: 2배속으로 3초 안에 끝나도 3초로
      const ms = Math.max(3000, Math.round(sh.realMs));
      const hpMax = s.party.reduce((a, h) => a + h.maxHp, 0);
      const hpPct = Math.max(0, (s.party.reduce((a, h) => a + h.hp, 0) / hpMax) * 100);
      sh.event({ kind: won ? 'won' : 'lost', hp: hpPct / 100 });
      setTimeout(() => sh.finish(won, ms, hpPct, s.player.hits), 1100);
    }
  }

  private drawHero(h: Hero, v: HeroView, now: number, animSpeed: number, isLeader: boolean) {
    const s = this.s;
    const id = h.def.id;
    if (h.down) {
      if (!v.down) {
        v.down = true;
        v.sprite.stop();
        this.tweens.add({ targets: v.sprite, angle: 90, alpha: 0.45, duration: 400 });
      }
      return;
    }
    // 멈췄다 움직였다 하는 사이(짧은 순간)에 걷기·대기가 번갈아 끊기지 않게 잠깐 걷기를 유지
    if (Math.hypot(h.x - v.bx, h.y - v.by) > 0.0005 && s.status === 'playing') v.lastMoveAt = now;
    const moving = now - v.lastMoveAt < 90;
    const dir = faceDir(h.faceX, h.faceY, v.dirs.length === 8);
    v.sprite.anims.timeScale = animSpeed;
    if (v.sd) {
      const start = (key: string, ms: number, prio: number) => {
        if (v.action && v.action.until > now && v.action.prio > prio) return;
        v.action = { until: now + ms / animSpeed, prio };
        v.sprite.play(`${key}-${id}-${dir}`, false);
      };
      if (h.lastSkillAt > v.lastSkillAt) start('skill', 470, 3);
      else if (h.hitUntil > v.lastHitUntil && h.hitUntil > s.t) start('hit', 250, 2);
      else if (h.lastAttackAt > v.lastAttackAt) {
        start('attack', 250, 1);
        v.lungeAt = now;
      }
      if (!v.action || v.action.until <= now) {
        v.action = null;
        const ak = `${moving ? 'walk' : 'idle'}-${id}-${dir}`;
        if (!moving && v.sprite.anims.currentAnim?.key !== ak) {
          // 동료끼리 숨이 맞지 않게 대기 시작 칸을 캐릭터마다 다르게
          const n = v.sprite.anims.animationManager.get(ak)?.frames.length ?? 1;
          v.sprite.play({ key: ak, startFrame: (id.charCodeAt(id.length - 1) * 5) % n }, true);
        } else v.sprite.play(ak, true);
      }
    } else if (moving) v.sprite.play(`walk-${id}-${dir}`, true);
    else {
      v.sprite.stop();
      v.sprite.setFrame(v.dirs.indexOf(dir) * v.cols);
    }
    const hpr = Math.max(0, h.hp / h.maxHp);
    if (h.lastSkillAt > v.lastSkillAt) {
      this.shared.event({ kind: 'skill', hp: hpr, hero: id });
      this.play('skill');
    }
    if (isLeader && h.hp !== v.lastHp && this.time.now - this.lastHitEvent > 450) {
      // 앱 쪽 알림은 너무 자주 보내지 않게
      this.lastHitEvent = this.time.now;
      this.shared.event({ kind: h.hp < v.lastHp ? 'hit' : 'heal', hp: hpr, hero: id });
    }
    if (h.hp < v.lastHp && isLeader) this.cameras.main.shake(120, 0.006);
    if (h.hp > v.lastHp + 5) this.burst(h.x * T, h.y * T, 0xfff07a, 10);
    v.lastHp = h.hp;
    v.lastSkillAt = h.lastSkillAt;
    v.lastAttackAt = h.lastAttackAt;
    if (h.hitUntil > v.lastHitUntil && h.hitUntil > s.t) {
      v.hitAt = now;
      this.burst(h.x * T, h.y * T - 14, 0xffffff, 6);
    }
    v.lastHitUntil = h.hitUntil;
    // 타격감: 맞으면 흰 번쩍(60ms) → 붉게, 바라보는 반대쪽으로 살짝 밀렸다 돌아옴, 납작해졌다 복원
    //         공격하면 바라보는 쪽으로 한 발 내밀었다 돌아옴
    const fl = Math.hypot(h.faceX, h.faceY) || 1;
    const fx = h.faceX / fl;
    const fy = h.faceY / fl;
    const th = (now - v.hitAt) / 180;
    const tl = (now - v.lungeAt) / 240;
    let ox = 0;
    let oy = 0;
    let sx = 1;
    let sy = 1;
    if (th >= 0 && th < 1) {
      const k = (1 - th) * (1 - th);
      ox -= fx * 5 * k;
      oy -= fy * 3 * k;
      sx = 1 + 0.1 * k;
      sy = 1 - 0.1 * k;
    }
    if (tl >= 0 && tl < 1) {
      // 예비동작(살짝 뒤로) → 내밀기 → 복귀
      const k = tl < 0.3 ? -0.4 * (tl / 0.3) : tl < 0.55 ? -0.4 + 1.4 * ((tl - 0.3) / 0.25) : 1 - (tl - 0.55) / 0.45;
      ox += fx * 3 * k;
      oy += fy * 2 * k;
    }
    v.sprite.setPosition(h.x * T + ox, h.y * T + oy).setDepth(h.y * T).setScale(v.scale * sx, v.scale * sy);
    v.shadow.setPosition(h.x * T + ox * 0.6, h.y * T + 12).setDepth(h.y * T - 1);
    if (h.shieldUntil > s.t) v.sprite.setTint(0xfff3a0);
    else if (th >= 0 && th < 0.33) v.sprite.setTintFill(0xffffff);
    else if (h.hitUntil > s.t) v.sprite.setTint(0xff8080);
    else v.sprite.clearTint();
  }
}

// ---------------- 조작 화면(위에 겹치는 장면) ----------------
type Pill = { bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; x: number; y: number; w: number; h: number };
type AllyBtn = { bg: Phaser.GameObjects.Arc; face: Phaser.GameObjects.Image; cd: Phaser.GameObjects.Graphics; hp: Phaser.GameObjects.Graphics; x: number; y: number; r: number; idx: number };

class UIScene extends Phaser.Scene {
  private shared!: Shared;
  private stick!: { base: Phaser.GameObjects.Arc; knob: Phaser.GameObjects.Arc; pointerId: number | null; cx: number; cy: number };
  private hpBar!: Phaser.GameObjects.Graphics;
  private hpText!: Phaser.GameObjects.Text;
  private enemyText!: Phaser.GameObjects.Text;
  private skillBtn!: Phaser.GameObjects.Arc;
  private skillCd!: Phaser.GameObjects.Graphics;
  private skillText!: Phaser.GameObjects.Text;
  private pointer!: Phaser.GameObjects.Graphics;
  private starHp!: Phaser.GameObjects.Text;
  private starTime!: Phaser.GameObjects.Text;
  private autoBtn!: Pill;
  private speedBtn!: Pill;
  private soundBtn!: Pill;
  private allyBtns: AllyBtn[] = [];

  constructor() {
    super('ui');
  }

  init(data: { shared: Shared }) {
    this.shared = data.shared;
    this.allyBtns = [];
  }

  create() {
    this.input.addPointer(3);
    // 화면 픽셀 밀도만큼 확대: 아래 좌표는 모두 CSS px 기준
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    const W = this.scale.width / DPR;
    const H = this.scale.height / DPR;
    const R = Math.min(W, H) * 0.13;

    // 상단: 리더 체력·남은 적
    this.hpBar = this.add.graphics();
    this.hpText = this.add.text(0, 0, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    this.pointer = this.add.graphics();
    const small = { fontFamily: 'sans-serif', resolution: DPR, fontSize: '11px', fontStyle: 'bold', color: '#ffd34d', stroke: '#000', strokeThickness: 3 };
    this.starHp = this.add.text(W - 12, 31, '', small).setOrigin(1, 0.5);
    this.starTime = this.add.text(W - 12, 46, '', small).setOrigin(1, 0.5);
    this.enemyText = this.add.text(W - 12, 14, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '13px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 3 }).setOrigin(1, 0.5);

    // 왼쪽 아래: 가상 조이스틱 (왼쪽 절반 어디서든 시작)
    const cx = R * 1.5;
    const cy = H - R * 1.6;
    this.stick = {
      base: this.add.circle(cx, cy, R, 0xffffff, 0.12).setStrokeStyle(2, 0xffffff, 0.35),
      knob: this.add.circle(cx, cy, R * 0.45, 0xffffff, 0.45),
      pointerId: null,
      cx,
      cy,
    };

    // 오른쪽 아래: 리더 스킬. 기본 공격은 사거리 안 적에게 자동으로 나감
    this.skillBtn = this.add.circle(W - R * 1.4, H - R * 1.4, R * 0.85, 0xb06ad9, 0.9).setStrokeStyle(3, 0x000000, 0.3);
    this.skillCd = this.add.graphics();
    this.skillText = this.add.text(this.skillBtn.x, this.skillBtn.y, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '13px', fontStyle: 'bold', color: '#fff', align: 'center' }).setOrigin(0.5);

    // 자동·배속 버튼 위: 동료 얼굴 버튼 세로로 (누르면 그 동료의 스킬). 가운데 아래는 앱 쪽 초상이 가림
    const s = this.shared.state!;
    const ar = Math.max(22, R * 0.5);
    const pwTop = this.skillBtn.y - this.skillBtn.radius - Math.max(26, R * 0.55) - 12;
    s.party.forEach((h, idx) => {
      if (idx === 0) return;
      const j = this.allyBtns.length;
      const x = W - ar - 14;
      const y = pwTop - 14 - ar - j * (ar * 2 + 16);
      const bg = this.add.circle(x, y, ar, hexColor(h.def.colors.outfit), 0.95).setStrokeStyle(3, 0x000000, 0.45);
      const key = `hero-${h.def.id}`;
      const src = this.textures.get(key);
      const frameW = src.getSourceImage().height / 8;
      const sd = src.getSourceImage().width / src.getSourceImage().height > 2;
      // 정면 대기 첫 칸의 윗부분(얼굴)이 보이게 크게
      const face = this.add.image(x, y, key, sd ? 4 : 0).setOrigin(0.5, sd ? 0.25 : 0.45).setScale((ar * (sd ? 4.2 : 2.6)) / frameW);
      // SD 그림은 머리 부분만 (칸 96 기준 x 26~70, y 6~42)
      if (sd) face.setCrop((26 / 96) * frameW, (6 / 96) * frameW, (44 / 96) * frameW, (36 / 96) * frameW);
      const cd = this.add.graphics();
      const hp = this.add.graphics();
      this.allyBtns.push({ bg, face, cd, hp, x, y, r: ar, idx });
    });

    // 스킬 버튼 위: 자동전투, 배속 (켜져 있으면 노란색)
    const pw = Math.max(50, R * 1.1);
    const ph = Math.max(26, R * 0.55);
    const pill = (x: number, y: number): Pill => ({
      bg: this.add.graphics(),
      label: this.add.text(x, y, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '13px', fontStyle: 'bold', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5),
      x, y, w: pw, h: ph,
    });
    const rowY = this.skillBtn.y - this.skillBtn.radius - ph / 2 - 12;
    this.speedBtn = pill(W - pw / 2 - 10, rowY);
    this.autoBtn = pill(this.speedBtn.x - pw - 8, rowY);
    this.soundBtn = { ...pill(W - 12 - ph / 2, 66), w: ph };
    this.drawToggles();
    const inPill = (pt: Phaser.Input.Pointer, b: { x: number; y: number; w: number; h: number }) =>
      Math.abs(pt.x / DPR - b.x) <= b.w / 2 + 4 && Math.abs(pt.y / DPR - b.y) <= b.h / 2 + 6;
    const inCircle = (pt: Phaser.Input.Pointer, c: { x: number; y: number; radius: number }) => Phaser.Math.Distance.Between(pt.x / DPR, pt.y / DPR, c.x, c.y) <= c.radius * 1.15;
    const held = new Map<number, 'skill'>();

    this.input.on('pointerdown', (pt: Phaser.Input.Pointer) => {
      const ally = this.allyBtns.find((b) => inCircle(pt, { x: b.x, y: b.y, radius: b.r }));
      if (ally) {
        this.shared.allySkill[ally.idx] = true;
        this.tweens.add({ targets: [ally.bg, ally.face], scale: '*=0.9', yoyo: true, duration: 80 });
      } else if (inPill(pt, this.autoBtn)) {
        this.shared.auto = !this.shared.auto;
        savePrefs({ auto: this.shared.auto, speed: this.shared.speed, sound: this.shared.sound });
        this.drawToggles();
      } else if (inPill(pt, this.speedBtn)) {
        this.shared.speed = this.shared.speed === 2 ? 1 : 2;
        savePrefs({ auto: this.shared.auto, speed: this.shared.speed, sound: this.shared.sound });
        this.drawToggles();
      } else if (inPill(pt, this.soundBtn)) {
        this.shared.sound = !this.shared.sound;
        savePrefs({ auto: this.shared.auto, speed: this.shared.speed, sound: this.shared.sound });
        this.drawToggles();
        if (this.shared.sound) sfx('kill');
      } else if (inCircle(pt, this.skillBtn)) {
        held.set(pt.id, 'skill');
        this.shared.input.skill = true;
        this.skillBtn.setScale(0.92);
      } else if (pt.x / DPR < (this.scale.width / DPR) * 0.5 && this.stick.pointerId === null) {
        this.stick.pointerId = pt.id;
        this.stick.cx = pt.x / DPR;
        this.stick.cy = pt.y / DPR;
        this.stick.base.setPosition(pt.x / DPR, pt.y / DPR);
        this.stick.knob.setPosition(pt.x / DPR, pt.y / DPR);
      }
    });
    this.input.on('pointermove', (pt: Phaser.Input.Pointer) => {
      if (pt.id !== this.stick.pointerId) return;
      const dx = pt.x / DPR - this.stick.cx;
      const dy = pt.y / DPR - this.stick.cy;
      const len = Math.hypot(dx, dy);
      const max = this.stick.base.radius;
      const k = len > max ? max / len : 1;
      this.stick.knob.setPosition(this.stick.cx + dx * k, this.stick.cy + dy * k);
      const dead = max * 0.18;
      this.shared.input.dx = len > dead ? dx / Math.max(len, 1) : 0;
      this.shared.input.dy = len > dead ? dy / Math.max(len, 1) : 0;
    });
    const release = (pt: Phaser.Input.Pointer) => {
      const h = held.get(pt.id);
      if (h === 'skill') {
        this.shared.input.skill = false;
        this.skillBtn.setScale(1);
      }
      held.delete(pt.id);
      if (pt.id === this.stick.pointerId) {
        this.stick.pointerId = null;
        this.shared.input.dx = 0;
        this.shared.input.dy = 0;
        this.stick.knob.setPosition(this.stick.base.x, this.stick.base.y);
      }
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);

    // 화면 가운데 큰 글씨 (스테이지 이름, 클리어 등)
    const onBanner = (text: string, color: string) => {
      const label = this.add
        .text(this.scale.width / DPR / 2, (this.scale.height / DPR) * 0.32, text, {
          fontFamily: 'sans-serif', resolution: DPR,
          fontSize: '26px',
          fontStyle: 'bold',
          color,
          stroke: '#000000',
          strokeThickness: 6,
        })
        .setOrigin(0.5)
        .setAlpha(0)
        .setScale(0.8);
      this.tweens.add({ targets: label, alpha: 1, scale: 1, duration: 260, ease: 'Back.easeOut', yoyo: true, hold: 1000, onComplete: () => label.destroy() });
    };
    this.game.events.on('banner', onBanner);
    this.events.once('shutdown', () => this.game.events.off('banner', onBanner));
  }

  private drawToggles() {
    const draw = (b: Pill, on: boolean, text: string) => {
      b.bg.clear();
      b.bg.fillStyle(on ? 0xffc93c : 0x000000, on ? 0.95 : 0.5).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
      b.bg.lineStyle(2, on ? 0x7a4a00 : 0xffffff, on ? 0.9 : 0.4).strokeRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
      b.label.setText(text).setColor(on ? '#3a2300' : '#ffffff').setStroke(on ? '#ffe9a8' : '#000000', on ? 0 : 3);
    };
    draw(this.autoBtn, this.shared.auto, 'AUTO');
    draw(this.speedBtn, this.shared.speed === 2, `×${this.shared.speed}`);
    draw(this.soundBtn, false, this.shared.sound ? '♪' : '–');
  }

  /** 지도가 화면보다 넓어서, 화면 밖의 가장 가까운 적 쪽 가장자리에 화살표를 그림 */
  private drawPointer(s: BattleState) {
    const g = this.pointer;
    g.clear();
    if (s.status !== 'playing') return;
    const cam = this.scene.get('battle').cameras.main;
    const view = cam.worldView;
    const p = s.player;
    let best: { x: number; y: number } | null = null;
    let bestD = Infinity;
    for (const m of s.monsters) {
      if (m.hp <= 0) continue;
      if (view.contains(m.x * T, m.y * T)) return; // 화면 안에 적이 있으면 안 그림
      const d = Math.hypot(m.x - p.x, m.y - p.y);
      if (d < bestD) {
        bestD = d;
        best = m;
      }
    }
    if (!best) return;
    const W = (this.scale.width / DPR);
    const H = (this.scale.height / DPR);
    // 주인공 화면 위치에서 적 쪽으로, 화면 가장자리(여백 28px)에 닿는 곳
    const hx = ((p.x * T - view.x) * cam.zoom) / DPR;
    const hy = ((p.y * T - view.y) * cam.zoom) / DPR;
    const a = Math.atan2(best.y - p.y, best.x - p.x);
    const cos = Math.cos(a);
    const sin = Math.sin(a);
    const m = 28;
    const tx = cos > 0 ? (W - m - hx) / cos : cos < 0 ? (m - hx) / cos : Infinity;
    const ty = sin > 0 ? (H - m - hy) / sin : sin < 0 ? (40 - hy) / sin : Infinity;
    const t = Math.max(0, Math.min(tx, ty));
    const x = hx + cos * t;
    const y = hy + sin * t;
    const pulse = 0.65 + 0.35 * Math.sin(this.time.now / 180);
    const r = 11;
    g.fillStyle(0xffd34d, pulse).lineStyle(2, 0x000000, 0.6);
    const pts = [0, 2.4, -2.4].map((k) => new Phaser.Math.Vector2(x + Math.cos(a + k) * r * (k ? 0.8 : 1.3), y + Math.sin(a + k) * r * (k ? 0.8 : 1.3)));
    g.fillPoints(pts, true).strokePoints(pts, true);
  }

  update() {
    const s = this.shared.state;
    if (!s) return;
    const W = this.scale.width / DPR;
    const p = s.player;
    const bw = Math.min(220, W * 0.5);
    this.hpBar.clear();
    this.hpBar.fillStyle(0x000000, 0.55).fillRoundedRect(12, 6, bw, 16, 6);
    const ratio = p.hp / p.maxHp;
    this.hpBar.fillStyle(ratio > 0.5 ? 0x4cc38a : ratio > 0.25 ? 0xf0b429 : 0xe5534b, 1).fillRoundedRect(14, 8, (bw - 4) * ratio, 12, 5);
    this.hpText.setPosition(12 + bw / 2, 14).setText(`${p.def.name}  ${p.hp}/${p.maxHp}`);
    this.enemyText.setText(`남은 적 ${s.monsters.filter((m) => m.hp > 0).length}`);
    this.drawPointer(s);
    const st = this.shared.stage;
    const par = st.hardMul ? hardParSeconds(st.id) : parSeconds(st.id);
    if (st.towerFloor) {
      this.starHp.setText('');
      this.starTime.setText(`${Math.floor(this.shared.realMs / 1000)}초`).setColor('#ffffff');
    } else {
      if (this.shared.starRule === 'hits') {
        const ok = p.hits <= HIT_STAR_LIMIT;
        this.starHp.setText(`${ok ? '★' : '☆'} 리더 피격 ${p.hits}/${HIT_STAR_LIMIT}`).setColor(ok ? '#ffd34d' : '#9a98a8');
      } else {
        const ok = p.hp * 2 >= p.maxHp;
        this.starHp.setText(`${ok ? '★' : '☆'} 체력 50% 이상`).setColor(ok ? '#ffd34d' : '#9a98a8');
      }
      const sec = this.shared.realMs / 1000; // 서버 별 기준과 같은 실제 시간
      const timeOk = sec <= par;
      this.starTime.setText(`${timeOk ? '★' : '☆'} ${par}초 안에 · ${Math.floor(sec)}초`).setColor(timeOk ? '#ffd34d' : '#9a98a8');
    }

    const left = Math.max(0, p.skillReadyAt - s.t);
    const btn = this.skillBtn;
    btn.setFillStyle(hexColor(p.def.colors.accent === '#ffffff' ? '#2a9d8f' : p.def.colors.outfit), 0.92);
    this.skillCd.clear();
    if (left > 0) {
      this.skillCd.fillStyle(0x000000, 0.55);
      this.skillCd.slice(btn.x, btn.y, btn.radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * left) / p.skillCd, false).fillPath();
      this.skillText.setText(`${Math.ceil(left)}`);
    } else {
      this.skillText.setText(p.def.skillName);
    }

    // 동료 얼굴 버튼: 리더가 바뀌면(쓰러지면) 버튼이 가리키는 동료도 바뀜
    const others = s.party.map((_, i) => i).filter((i) => i !== s.leader);
    this.allyBtns.forEach((b, j) => {
      const idx = others[j];
      const h = idx === undefined ? undefined : s.party[idx];
      b.idx = idx ?? -1;
      const visible = !!h;
      b.bg.setVisible(visible);
      b.face.setVisible(visible);
      b.cd.clear();
      b.hp.clear();
      if (!h) return;
      if (b.face.texture.key !== `hero-${h.def.id}`) {
        const sd = b.face.texture.getSourceImage().width / b.face.texture.getSourceImage().height > 2;
        b.face.setTexture(`hero-${h.def.id}`, sd ? 4 : 0);
        b.bg.setFillStyle(hexColor(h.def.colors.outfit), 0.95);
      }
      b.face.setAlpha(h.down ? 0.35 : 1);
      const cdLeft = Math.max(0, h.skillReadyAt - s.t);
      if (h.down) b.cd.fillStyle(0x000000, 0.6).fillCircle(b.x, b.y, b.r);
      else if (cdLeft > 0) b.cd.fillStyle(0x000000, 0.55).slice(b.x, b.y, b.r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * cdLeft) / h.skillCd, false).fillPath();
      else b.cd.lineStyle(3, 0xffd34d, 0.6 + 0.4 * Math.sin(this.time.now / 150)).strokeCircle(b.x, b.y, b.r + 2);
      // 동료 체력 (버튼 아래 막대)
      const hr = h.hp / h.maxHp;
      b.hp.fillStyle(0x000000, 0.6).fillRect(b.x - b.r, b.y + b.r + 3, b.r * 2, 4);
      b.hp.fillStyle(hr > 0.5 ? 0x4cc38a : hr > 0.25 ? 0xf0b429 : 0xe5534b, 1).fillRect(b.x - b.r, b.y + b.r + 3, b.r * 2 * hr, 4);
    });
  }
}

export default function BattleView({ heroIds, stageId, floor, attempt, hard = false, muls, starRule = 'hits', onFinish, onEvent }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const heroes = heroIds
      .map((id, i) => {
        const base = CHARACTER_BY_ID[id];
        const m = muls[i] ?? { hp: 1, atk: 1, cd: 1 };
        return base && { ...base, hp: Math.round(base.hp * m.hp), atk: Math.round(base.atk * m.atk), skillCd: base.skillCd * m.cd };
      })
      .filter(Boolean) as CharacterDef[];
    const found = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    const stage = floor ? towerStage(floor) : hard ? { ...found, hardMul: HARD_MUL } : found;
    if (!host.current || !heroes.length) return;

    const shared: Shared = {
      heroes,
      stage,
      input: { dx: 0, dy: 0, attack: false, skill: false },
      allySkill: [false, false, false],
      state: null,
      ...loadPrefs(),
      realMs: 0,
      starRule,
      finish: (won, ms, hpPct, hits) => {
        onFinish({ won, ms, hpPct, hits }).catch(() => {});
      },
      event: (e) => {
        onEvent?.(e)?.catch(() => {});
      },
    };

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: host.current,
      backgroundColor: '#1b1d2b',
      pixelArt: true,
      // 실제 픽셀(CSS 크기 × DPR)로 그리고 1/DPR로 줄여 보여 줌
      scale: { mode: Phaser.Scale.NONE, width: host.current.clientWidth * DPR, height: host.current.clientHeight * DPR, zoom: 1 / DPR },
      input: { activePointers: 4 },
      banner: false,
      scene: [],
    });
    game.scene.add('battle', BattleScene, true, { shared });
    game.scene.add('ui', UIScene, false);
    (window as unknown as { __battle?: unknown }).__battle = { game, shared };

    const onResize = () => {
      if (host.current) game.scale.resize(host.current.clientWidth * DPR, host.current.clientHeight * DPR);
    };
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('resize', onResize);
      game.destroy(true);
    };
    // attempt가 바뀌면 처음부터 다시
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [heroIds.join(','), stageId, floor, attempt, hard, JSON.stringify(muls), starRule]);

  return (
    <div
      ref={host}
      style={{ width: '100vw', height: '100vh', overflow: 'hidden', touchAction: 'none', userSelect: 'none', background: '#1b1d2b' }}
    />
  );
}
