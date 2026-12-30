'use dom';

// Phaser로 그리는 전투 화면. 앱 안의 웹뷰(Expo DOM 컴포넌트)에서 돌아갑니다.
// 전투 규칙은 ../engine.ts를 그대로 쓰고, 여기서는 그림·애니메이션·효과·조작만 담당합니다.
import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CHARACTER_BY_ID, CharacterDef } from '../characters';
import { STAGES, StageDef } from '../stages';
import { BattleState, createBattle, Input, MONSTER_STATS, step } from '../engine';
import { autoInput } from '../auto';
import { ART } from './artData';
import { HARD_MUL, hardParSeconds, parSeconds } from '../economy';

const T = 32; // 타일 크기(게임 안 단위). 캐릭터 그림 한 칸은 몇 px이든 이 크기에 맞춰 줄여 그림
// 휴대폰 화면의 실제 픽셀 밀도로 그려야 고해상도 캐릭터 그림이 뭉개지지 않음 (최대 3배)
const DPR = Math.min(3, Math.max(1, Math.round((typeof window !== 'undefined' && window.devicePixelRatio) || 1)));
const HERO_SIZE = 46; // 주인공이 차지하는 크기(게임 안 단위, 타일 32보다 조금 크게)
const HERO_SIZE_SD = 56; // SD 그림(가로 18칸)은 머리가 커서 조금 더 크게
// SD 그림 칸 배치 (art/heroes/<id>.png 가로 18칸): 걷기·대기·공격·스킬·맞음
const SD_ANIMS = [
  { key: 'walk', start: 0, n: 4, rate: 9, loop: true },
  { key: 'idle', start: 4, n: 4, rate: 3, loop: true },
  { key: 'attack', start: 8, n: 4, rate: 18, loop: false },
  { key: 'skill', start: 12, n: 4, rate: 9, loop: false },
  { key: 'hit', start: 16, n: 2, rate: 8, loop: false },
] as const;
const SD_COLS = 18;
/** 자동전투·배속 설정 (다음 전투에도 유지) */
const PREF_KEY = 'battle:prefs:v1';
function loadPrefs(): { auto: boolean; speed: 1 | 2 } {
  try {
    const v = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}');
    return { auto: v.auto !== false, speed: v.speed === 2 ? 2 : 1 };
  } catch {
    return { auto: true, speed: 1 };
  }
}
function savePrefs(p: { auto: boolean; speed: 1 | 2 }) {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {}
}
// 주인공 걷기 그림의 줄 순서 (art/heroes/<id>.png)
// 8줄: 정면·반측면·측면·반측면 뒤·뒤 … / 4줄(옛 배치): 아래·왼쪽·오른쪽·위
const DIRS8 = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right'];
const DIRS4 = ['down', 'left', 'right', 'up'];
const BY_ANGLE = ['right', 'down_right', 'down', 'down_left', 'left', 'up_left', 'up', 'up_right'];

/** 바라보는 방향(faceX, faceY) → 줄 이름 */
function faceDir(fx: number, fy: number, eight: boolean): string {
  if (eight) return BY_ANGLE[(Math.round(Math.atan2(fy, fx) / (Math.PI / 4)) + 8) % 8];
  return Math.abs(fx) > Math.abs(fy) ? (fx < 0 ? 'left' : 'right') : fy < 0 ? 'up' : 'down';
}

type Props = {
  heroId: string;
  stageId: number;
  attempt: number;
  /** 성장(레벨·돌파·무기) 반영 배율 */
  hpMul?: number;
  atkMul?: number;
  cdMul?: number;
  /** 하드 스테이지 */
  hard?: boolean;
  onFinish: (result: { won: boolean; ms: number; hpPct: number }) => Promise<void>;
  /** 앱 쪽 초상·컷인용 알림 (맞음·회복·스킬·끝). hp는 0~1 */
  onEvent?: (e: BattleEvent) => Promise<void>;
  dom?: import('expo/dom').DOMProps;
};

export type BattleEvent = { kind: 'hit' | 'heal' | 'skill' | 'won' | 'lost'; hp: number };

type Shared = {
  hero: CharacterDef;
  stage: StageDef;
  input: Input;
  state: BattleState | null;
  /** 자동전투(이동·스킬을 알아서), 배속 */
  auto: boolean;
  speed: 1 | 2;
  /** 실제로 흐른 시간(ms). 2배속이어도 서버에는 이 시간을 보냄 (서버의 너무 빠른 클리어 검사와 맞춤) */
  realMs: number;
  finish: (won: boolean, ms: number, hpPct: number) => void;
  event: (e: BattleEvent) => void;
};

// ---------------- 전투 장면 ----------------
class BattleScene extends Phaser.Scene {
  private shared!: Shared;
  private s!: BattleState;
  private heroSprite!: Phaser.GameObjects.Sprite;
  private heroShadow!: Phaser.GameObjects.Ellipse;
  private monsterSprites = new Map<number, { sprite: Phaser.GameObjects.Sprite; shadow: Phaser.GameObjects.Ellipse; bar: Phaser.GameObjects.Graphics; lastHp: number; dead: boolean }>();
  private seenEffects = new Set<number>();
  private lastHeroHp = 0;
  private lastSkillReady = 0;
  private lastHitEvent = 0;
  private ended = false;
  private dirs: string[] = DIRS8;
  private heroFrame = T;
  /** SD 그림(동작별 칸)인지 */
  private sd = false;
  /** 지금 재생 중인 한 번짜리 동작 (공격·스킬·맞음) */
  private action: { key: string; until: number; prio: number } | null = null;
  private lastAttackAt = 0;
  private lastHitUntil = 0;

  constructor() {
    super('battle');
  }

  init(data: { shared: Shared }) {
    this.shared = data.shared;
    this.monsterSprites.clear();
    this.seenEffects.clear();
    this.ended = false;
  }

  preload() {
    const { hero } = this.shared;
    this.load.spritesheet('tiles', ART.tiles, { frameWidth: T, frameHeight: T });
    this.load.image('hero-src', (ART.heroes as Record<string, string>)[hero.id]); // 칸 배치는 create()에서 그림 비율로 판단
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
    const { hero, stage } = this.shared;
    this.s = createBattle(hero, stage);
    this.shared.state = this.s;
    this.lastHeroHp = this.s.player.hp;
    this.lastSkillReady = this.s.player.skillReadyAt;

    this.drawMap(stage);

    // 주인공 그림: SD(가로 18칸 × 8줄, 동작별) 또는 예전 걷기 그림(가로 4칸). 칸은 정사각형
    const src = this.textures.get('hero-src').getSourceImage() as HTMLImageElement;
    this.sd = src.width / src.height > 2;
    this.heroFrame = this.sd ? Math.floor(src.height / 8) : Math.floor(src.width / 4);
    if (this.textures.exists('hero')) this.textures.remove('hero');
    this.textures.addSpriteSheet('hero', src, { frameWidth: this.heroFrame, frameHeight: this.heroFrame });
    const cols = this.sd ? SD_COLS : 4;
    // 애니메이션: 그림이 8줄이면 8방향, 4줄이면 4방향
    const heroRows = Math.floor(this.textures.get('hero').frameTotal / cols);
    this.dirs = heroRows >= 8 ? DIRS8 : DIRS4;
    this.dirs.forEach((d, row) => {
      for (const a of this.sd ? SD_ANIMS : [SD_ANIMS[0]]) {
        this.anims.remove(`${a.key}-${d}`);
        this.anims.create({
          key: `${a.key}-${d}`,
          frames: this.anims.generateFrameNumbers('hero', { start: row * cols + a.start, end: row * cols + a.start + a.n - 1 }),
          frameRate: a.rate,
          repeat: a.loop ? -1 : 0,
        });
      }
    });
    for (const k of ['s', 'b', 'k']) {
      if (!this.anims.exists(`mon-${k}`)) {
        this.anims.create({ key: `mon-${k}`, frames: this.anims.generateFrameNumbers(`mon-${k}`, { start: 0, end: 3 }), frameRate: k === 'b' ? 10 : 6, repeat: -1 });
      }
    }

    // 주인공
    const p = this.s.player;
    this.heroShadow = this.add.ellipse(p.x * T, p.y * T + 12, 20, 7, 0x000000, 0.3);
    this.heroSprite = this.add
      .sprite(p.x * T, p.y * T, 'hero', this.dirs.indexOf('up') * cols)
      .setOrigin(0.5, this.sd ? 0.68 : 0.6)
      .setScale((this.heroFrame === T ? T : this.sd ? HERO_SIZE_SD : HERO_SIZE) / this.heroFrame);

    // 몬스터
    for (const m of this.s.monsters) {
      const st = MONSTER_STATS[m.kind];
      const shadow = this.add.ellipse(m.x * T, m.y * T + 10 * st.size, 20 * st.size, 7 * st.size, 0x000000, 0.3);
      const sprite = this.add.sprite(m.x * T, m.y * T, `mon-${st.sprite}`).setOrigin(0.5, 0.6).setScale(st.size);
      sprite.play({ key: `mon-${st.sprite}`, startFrame: m.id % 4 });
      if (st.tint) sprite.setTint(st.tint);
      const bar = this.add.graphics();
      this.monsterSprites.set(m.id, { sprite, shadow, bar, lastHp: m.hp, dead: false });
    }

    // 카메라: 주인공을 따라감, 화면 가로에 9칸 정도가 보이게
    // 주인공이 항상 화면 한가운데: 지도 끝에서도 멈추지 않음(지도 밖은 벽으로 채워 둠)
    const cam = this.cameras.main;
    cam.setBackgroundColor('#1d1a26');
    cam.setRoundPixels(true);
    const fit = () =>
      cam.setZoom(DPR * Math.max(1, Math.min(this.scale.width / DPR / (9.5 * T), this.scale.height / DPR / (11 * T))));
    fit();
    this.scale.on('resize', fit);
    cam.startFollow(this.heroSprite, true, 1, 1);
    cam.fadeIn(350, 0, 0, 0);

    this.scene.launch('ui', { shared: this.shared });
    this.scene.bringToTop('ui');
    this.showBanner(`${stage.hardMul ? '하드 ' : ''}${stage.chapter}-${((stage.id - 1) % 5) + 1}  ${stage.name}`, stage.hardMul ? '#ff9a7a' : '#ffffff');
  }

  private drawMap(stage: StageDef) {
    const rows = stage.map.length;
    const cols = stage.map[0].length;
    const at = (x: number, y: number) => (y < 0 || y >= rows || x < 0 || x >= cols ? '#' : stage.map[y][x]);
    const M = 8; // 지도 밖 여백(벽)
    for (let y = -M; y < rows + M; y++) {
      for (let x = -M; x < cols + M; x++) {
        const ch = at(x, y);
        const px = x * T + T / 2;
        const py = y * T + T / 2;
        if (ch === '#') {
          // 아래가 길이면 벽 앞면, 아니면 윗면
          this.add.image(px, py, 'tiles', at(x, y + 1) === '#' ? 4 : 5).setDepth(-10);
          continue;
        }
        // 바닥: = 흙길, * 꽃, P는 옆이 흙길이면 흙길, 나머지는 풀(가끔 무늬)
        const n = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
        const nearPath = [at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)].includes('=');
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
          continue;
        }
        if (stage.floor === 'stone') {
          // 3장: 젖은 돌바닥 (가끔 이끼 낀 돌), 길(=)은 붉은 융단
          this.add.image(px, py, 'tiles', ch === '=' ? 11 : ch === 'R' ? 13 : n < 0.2 ? 12 : 8).setDepth(-20);
          continue;
        }
        const floor = ch === '=' || (ch === 'P' && nearPath) ? 3 : ch === '*' ? 2 : n < 0.25 ? 1 : 0;
        this.add.image(px, py, 'tiles', floor).setDepth(-20);
        if (ch === 'T') this.add.image(px, py - 6, 'tiles', 6).setDepth(py + 10);
        if (ch === 'R') this.add.image(px, py, 'tiles', 7).setDepth(py);
      }
    }
  }

  /** 화면 가운데 큰 글씨: 조작 화면(UIScene)이 그림 (카메라 확대와 무관하게) */
  showBanner(text: string, color: string) {
    this.time.delayedCall(50, () => this.game.events.emit('banner', text, color));
  }

  private floatText(x: number, y: number, text: string, color: string) {
    const t = this.add
      .text(x, y, text, { fontFamily: 'sans-serif', resolution: DPR, fontSize: '12px', fontStyle: 'bold', color, stroke: '#000', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(9000);
    this.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 650, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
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
    const dt = Math.min(0.05, deltaMs / 1000);
    const p = s.player;
    const bx = p.x;
    const by = p.y;
    if (s.status === 'playing') {
      this.shared.realMs += Math.min(100, deltaMs);
      const sh = this.shared;
      for (let i = 0; i < sh.speed && s.status === 'playing'; i++) {
        let input = sh.input;
        if (sh.auto) {
          // 자동: 조이스틱을 움직이면 그 순간은 직접 조작이 우선, 스킬 버튼도 그대로 됨
          const a = autoInput(s);
          const manual = sh.input.dx !== 0 || sh.input.dy !== 0;
          input = { dx: manual ? sh.input.dx : a.dx, dy: manual ? sh.input.dy : a.dy, attack: false, skill: sh.input.skill || a.skill };
        }
        step(s, dt, input);
      }
    }

    // 주인공 동작: 스킬 > 맞음 > 공격 > 걷기 > 대기
    const moving = Math.hypot(p.x - bx, p.y - by) > 0.0005 && s.status === 'playing';
    const dir = faceDir(p.faceX, p.faceY, this.dirs.length === 8);
    const row = this.dirs.indexOf(dir);
    const now = this.time.now;
    const animSpeed = this.shared.speed;
    this.heroSprite.anims.timeScale = animSpeed;
    if (this.sd) {
      const start = (key: string, ms: number, prio: number) => {
        if (this.action && this.action.until > now && this.action.prio > prio) return;
        this.action = { key, until: now + ms / animSpeed, prio };
        this.heroSprite.play(`${key}-${dir}`, false);
      };
      if (p.skillReadyAt > this.lastSkillReady) start('skill', 440, 3);
      else if (p.hitUntil > this.lastHitUntil && p.hitUntil > s.t) start('hit', 250, 2);
      else if (p.attackReadyAt > this.lastAttackAt && s.monsters.some((m) => m.hp > 0)) start('attack', 220, 1);
      this.lastAttackAt = p.attackReadyAt;
      this.lastHitUntil = p.hitUntil;
      if (!this.action || this.action.until <= now) {
        this.action = null;
        this.heroSprite.play(`${moving ? 'walk' : 'idle'}-${dir}`, true);
      }
    } else if (moving) this.heroSprite.play(`walk-${dir}`, true);
    else {
      this.heroSprite.stop();
      this.heroSprite.setFrame(row * 4);
    }
    this.heroSprite.setPosition(p.x * T, p.y * T).setDepth(p.y * T);
    this.heroShadow.setPosition(p.x * T, p.y * T + 12).setDepth(p.y * T - 1);
    if (p.shieldUntil > s.t) this.heroSprite.setTint(0xfff3a0);
    else if (p.hitUntil > s.t) this.heroSprite.setTint(0xff8080);
    else this.heroSprite.clearTint();

    const hpr = Math.max(0, p.hp / p.maxHp);
    if (p.skillReadyAt > this.lastSkillReady) this.shared.event({ kind: 'skill', hp: hpr });
    this.lastSkillReady = p.skillReadyAt;
    if (p.hp !== this.lastHeroHp && this.time.now - this.lastHitEvent > 450) {
      // 앱 쪽 알림은 너무 자주 보내지 않게
      this.lastHitEvent = this.time.now;
      this.shared.event({ kind: p.hp < this.lastHeroHp ? 'hit' : 'heal', hp: hpr });
    }
    if (p.hp < this.lastHeroHp) {
      this.cameras.main.shake(120, 0.006);
      this.floatText(p.x * T, p.y * T - 18, `-${this.lastHeroHp - p.hp}`, '#ff6b6b');
    } else if (p.hp > this.lastHeroHp) {
      this.floatText(p.x * T, p.y * T - 18, `+${p.hp - this.lastHeroHp}`, '#7dffa8');
      this.burst(p.x * T, p.y * T, 0xfff07a, 14);
    }
    this.lastHeroHp = p.hp;

    // 몬스터
    for (const m of s.monsters) {
      const v = this.monsterSprites.get(m.id);
      if (!v || v.dead) continue;
      const size = MONSTER_STATS[m.kind].size;
      if (m.hp < v.lastHp) {
        this.floatText(m.x * T, m.y * T - 16 * size, `${v.lastHp - m.hp}`, '#ffffff');
        this.burst(m.x * T, m.y * T, 0xffffff, 5);
      }
      v.lastHp = m.hp;
      if (m.hp <= 0) {
        v.dead = true;
        v.bar.destroy();
        this.burst(m.x * T, m.y * T, m.kind === 's' ? 0x56c271 : m.kind === 'b' ? 0x8a6bc9 : 0xe8e4d8, 16);
        this.tweens.add({ targets: [v.sprite, v.shadow], alpha: 0, scale: size * 1.4, duration: 300, onComplete: () => { v.sprite.destroy(); v.shadow.destroy(); } });
        continue;
      }
      v.sprite.setPosition(m.x * T, m.y * T).setDepth(m.y * T);
      v.sprite.setFlipX(m.x > p.x);
      v.shadow.setPosition(m.x * T, m.y * T + 10 * size).setDepth(m.y * T - 1);
      if (m.frozenUntil > s.t) {
        v.sprite.setTint(0x9fe3ff);
        v.sprite.anims.pause();
      } else {
        if (v.sprite.anims.isPaused) v.sprite.anims.resume();
        if (m.hitUntil > s.t) v.sprite.setTintFill(0xffffff);
        else if (MONSTER_STATS[m.kind].tint) v.sprite.setTint(MONSTER_STATS[m.kind].tint!);
        else v.sprite.clearTint();
      }
      // 체력 막대
      const w = 22 * size;
      v.bar.clear();
      v.bar.fillStyle(0x000000, 0.6).fillRect(m.x * T - w / 2, m.y * T - 20 * size, w, 4);
      v.bar.fillStyle(MONSTER_STATS[m.kind].boss ? 0xff4d4d : 0xe5534b, 1).fillRect(m.x * T - w / 2, m.y * T - 20 * size, (w * m.hp) / m.maxHp, 4);
      v.bar.setDepth(9000);
    }

    // 엔진이 만든 효과를 화면 효과로
    for (const e of s.effects) {
      if (this.seenEffects.has(e.id)) continue;
      this.seenEffects.add(e.id);
      if (e.kind === 'ring') {
        const color = Phaser.Display.Color.HexStringToColor(e.color.slice(0, 7)).color;
        const ring = this.add.circle(e.x * T, e.y * T, 4, color, 0.25).setStrokeStyle(3, color, 0.9).setDepth(7000);
        this.tweens.add({ targets: ring, radius: e.r * T, alpha: 0, duration: 380, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        if (e.r >= 3) this.cameras.main.shake(200, 0.01);
        this.burst(e.x * T, e.y * T, color, 20);
      } else if (e.kind === 'line' && e.x2 !== undefined && e.y2 !== undefined) {
        const color = Phaser.Display.Color.HexStringToColor(e.color.slice(0, 7)).color;
        const bolt = this.add.rectangle(e.x * T, e.y * T, 10, 3, color).setDepth(7000);
        bolt.setRotation(Math.atan2(e.y2 - e.y, e.x2 - e.x));
        this.tweens.add({ targets: bolt, x: e.x2 * T, y: e.y2 * T, duration: 110, onComplete: () => bolt.destroy() });
      } else if (e.kind === 'warn') {
        // 보스 공격 예고: 바닥에 붉은 원이 차오르고, 다 차면 터짐
        const ms = Math.max(200, (e.until - s.t) * 1000);
        const edge = this.add.circle(e.x * T, e.y * T, e.r * T, 0xff3b30, 0.12).setStrokeStyle(2, 0xff3b30, 0.9).setDepth(-5);
        const fill = this.add.circle(e.x * T, e.y * T, e.r * T, 0xff3b30, 0.35).setScale(0.05).setDepth(-4);
        this.tweens.add({ targets: fill, scale: 1, duration: ms, ease: 'Linear', onComplete: () => { fill.destroy(); edge.destroy(); } });
      } else if (e.kind === 'hit') {
        const slash = this.add.arc(e.x * T, e.y * T, 10, 200, 340, false, 0xffffff, 0).setStrokeStyle(2, 0xffffff, 0.9).setDepth(7000);
        this.tweens.add({ targets: slash, scale: 1.6, alpha: 0, duration: 140, onComplete: () => slash.destroy() });
      }
    }

    if (s.status !== 'playing' && !this.ended) {
      this.ended = true;
      const won = s.status === 'won';
      this.showBanner(won ? 'STAGE CLEAR!' : 'DEFEATED…', won ? '#ffd166' : '#ff6b6b');
      if (won) this.cameras.main.flash(250, 255, 240, 200);
      else this.tweens.add({ targets: this.heroSprite, angle: 90, alpha: 0.6, duration: 400 });
      // 서버에는 실제로 흐른 시간을 보냄 (2배속이면 게임 시간이 실제보다 빨라서 '너무 빠른 클리어'로 거부되므로)
      // 서버는 3초 미만을 거부: 2배속으로 3초 안에 끝나도 3초로
      const ms = Math.max(3000, Math.round(this.shared.realMs));
      const hpPct = Math.max(0, (s.player.hp / s.player.maxHp) * 100);
      this.shared.event({ kind: won ? 'won' : 'lost', hp: hpPct / 100 });
      setTimeout(() => this.shared.finish(won, ms, hpPct), 1100);
    }
  }
}

// ---------------- 조작 화면(위에 겹치는 장면) ----------------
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
  private autoBtn!: { bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; x: number; y: number; w: number; h: number };
  private speedBtn!: { bg: Phaser.GameObjects.Graphics; label: Phaser.GameObjects.Text; x: number; y: number; w: number; h: number };

  constructor() {
    super('ui');
  }

  init(data: { shared: Shared }) {
    this.shared = data.shared;
  }

  create() {
    this.input.addPointer(3);
    // 화면 픽셀 밀도만큼 확대: 아래 좌표는 모두 CSS px 기준
    this.cameras.main.setOrigin(0, 0).setZoom(DPR);
    const W = (this.scale.width / DPR);
    const H = (this.scale.height / DPR);
    const R = Math.min(W, H) * 0.13;

    // 상단: 체력·남은 적
    this.hpBar = this.add.graphics();
    this.hpText = this.add.text(0, 0, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '12px', fontStyle: 'bold', color: '#ffffff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5);
    this.pointer = this.add.graphics();
    // 별 조건(서버 stage_finish와 같은 기준): 체력 50% 이상, 기준 시간 안에. 지키고 있으면 노란 별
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

    // 오른쪽 아래: 스킬. 기본 공격은 사거리 안 적에게 자동으로 나감
    this.skillBtn = this.add.circle(W - R * 1.4, H - R * 1.4, R * 0.85, 0xb06ad9, 0.9).setStrokeStyle(3, 0x000000, 0.3);
    this.skillCd = this.add.graphics();
    this.skillText = this.add.text(this.skillBtn.x, this.skillBtn.y, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '13px', fontStyle: 'bold', color: '#fff', align: 'center' }).setOrigin(0.5);

    // 스킬 버튼 위: 자동전투, 배속 (켜져 있으면 노란색)
    const pill = (x: number, y: number) => {
      const w = Math.max(50, R * 1.1);
      const h = Math.max(26, R * 0.55);
      return {
        bg: this.add.graphics(),
        label: this.add.text(x, y, '', { fontFamily: 'sans-serif', resolution: DPR, fontSize: '13px', fontStyle: 'bold', color: '#fff', stroke: '#000', strokeThickness: 3 }).setOrigin(0.5),
        x, y, w, h,
      };
    };
    const rowY = this.skillBtn.y - this.skillBtn.radius - Math.max(26, R * 0.55) / 2 - 12;
    this.speedBtn = pill(W - Math.max(50, R * 1.1) / 2 - 10, rowY);
    this.autoBtn = pill(this.speedBtn.x - Math.max(50, R * 1.1) - 8, rowY);
    this.drawToggles();
    const inPill = (pt: Phaser.Input.Pointer, b: { x: number; y: number; w: number; h: number }) =>
      Math.abs(pt.x / DPR - b.x) <= b.w / 2 + 4 && Math.abs(pt.y / DPR - b.y) <= b.h / 2 + 6;

    const inCircle = (pt: Phaser.Input.Pointer, c: Phaser.GameObjects.Arc) => Phaser.Math.Distance.Between((pt.x / DPR), (pt.y / DPR), c.x, c.y) <= c.radius * 1.15;
    const held = new Map<number, 'skill'>();

    this.input.on('pointerdown', (pt: Phaser.Input.Pointer) => {
      if (inPill(pt, this.autoBtn)) {
        this.shared.auto = !this.shared.auto;
        savePrefs({ auto: this.shared.auto, speed: this.shared.speed });
        this.drawToggles();
      } else if (inPill(pt, this.speedBtn)) {
        this.shared.speed = this.shared.speed === 2 ? 1 : 2;
        savePrefs({ auto: this.shared.auto, speed: this.shared.speed });
        this.drawToggles();
      } else if (inCircle(pt, this.skillBtn)) {
        held.set(pt.id, 'skill');
        this.shared.input.skill = true;
        this.skillBtn.setScale(0.92);
      } else if ((pt.x / DPR) < (this.scale.width / DPR) * 0.5 && this.stick.pointerId === null) {
        this.stick.pointerId = pt.id;
        this.stick.cx = (pt.x / DPR);
        this.stick.cy = (pt.y / DPR);
        this.stick.base.setPosition((pt.x / DPR), (pt.y / DPR));
        this.stick.knob.setPosition((pt.x / DPR), (pt.y / DPR));
      }
    });
    this.input.on('pointermove', (pt: Phaser.Input.Pointer) => {
      if (pt.id !== this.stick.pointerId) return;
      const dx = (pt.x / DPR) - this.stick.cx;
      const dy = (pt.y / DPR) - this.stick.cy;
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
        .text((this.scale.width / DPR) / 2, (this.scale.height / DPR) * 0.32, text, {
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
      this.tweens.add({
        targets: label,
        alpha: 1,
        scale: 1,
        duration: 260,
        ease: 'Back.easeOut',
        yoyo: true,
        hold: 1000,
        onComplete: () => label.destroy(),
      });
    };
    this.game.events.on('banner', onBanner);
    this.events.once('shutdown', () => this.game.events.off('banner', onBanner));
  }

  private drawToggles() {
    const draw = (b: UIScene['autoBtn'], on: boolean, text: string) => {
      b.bg.clear();
      b.bg.fillStyle(on ? 0xffc93c : 0x000000, on ? 0.95 : 0.5).fillRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
      b.bg.lineStyle(2, on ? 0x7a4a00 : 0xffffff, on ? 0.9 : 0.4).strokeRoundedRect(b.x - b.w / 2, b.y - b.h / 2, b.w, b.h, b.h / 2);
      b.label.setText(text).setColor(on ? '#3a2300' : '#ffffff').setStroke(on ? '#ffe9a8' : '#000000', on ? 0 : 3);
    };
    draw(this.autoBtn, this.shared.auto, 'AUTO');
    draw(this.speedBtn, this.shared.speed === 2, `×${this.shared.speed}`);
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
    const W = (this.scale.width / DPR);
    const p = s.player;
    const bw = Math.min(220, W * 0.5);
    this.hpBar.clear();
    this.hpBar.fillStyle(0x000000, 0.55).fillRoundedRect(12, 6, bw, 16, 6);
    const ratio = p.hp / p.maxHp;
    this.hpBar.fillStyle(ratio > 0.5 ? 0x4cc38a : ratio > 0.25 ? 0xf0b429 : 0xe5534b, 1).fillRoundedRect(14, 8, (bw - 4) * ratio, 12, 5);
    this.hpText.setPosition(12 + bw / 2, 14).setText(`${this.shared.hero.name}  ${p.hp}/${p.maxHp}`);
    this.enemyText.setText(`남은 적 ${s.monsters.filter((m) => m.hp > 0).length}`);
    this.drawPointer(s);
    const par = this.shared.stage.hardMul ? hardParSeconds(this.shared.stage.id) : parSeconds(this.shared.stage.id);
    const hpOk = p.hp * 2 >= p.maxHp;
    const sec = this.shared.realMs / 1000; // 서버 별 기준과 같은 실제 시간
    const timeOk = sec <= par;
    this.starHp.setText(`${hpOk ? '★' : '☆'} 체력 50% 이상`).setColor(hpOk ? '#ffd34d' : '#9a98a8');
    this.starTime.setText(`${timeOk ? '★' : '☆'} ${par}초 안에 · ${Math.floor(sec)}초`).setColor(timeOk ? '#ffd34d' : '#9a98a8');

    const left = Math.max(0, p.skillReadyAt - s.t);
    const btn = this.skillBtn;
    this.skillCd.clear();
    if (left > 0) {
      this.skillCd.fillStyle(0x000000, 0.55);
      this.skillCd.slice(btn.x, btn.y, btn.radius, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * left) / this.shared.hero.skillCd, false).fillPath();
      this.skillText.setText(`${Math.ceil(left)}`);
    } else {
      this.skillText.setText(this.shared.hero.skillName);
    }
  }
}

export default function BattleView({ heroId, stageId, attempt, hard = false, hpMul = 1, atkMul = 1, cdMul = 1, onFinish, onEvent }: Props) {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const base = CHARACTER_BY_ID[heroId];
    const hero = base && {
      ...base,
      hp: Math.round(base.hp * hpMul),
      atk: Math.round(base.atk * atkMul),
      skillCd: base.skillCd * cdMul,
    };
    const found = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
    const stage = hard ? { ...found, hardMul: HARD_MUL } : found;
    if (!host.current || !hero) return;

    const shared: Shared = {
      hero,
      stage,
      input: { dx: 0, dy: 0, attack: false, skill: false },
      state: null,
      ...loadPrefs(),
      realMs: 0,
      finish: (won, ms, hpPct) => {
        onFinish({ won, ms, hpPct }).catch(() => {});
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
  }, [heroId, stageId, attempt, hard, hpMul, atkMul, cdMul]);

  return (
    <div
      ref={host}
      style={{ width: '100vw', height: '100vh', overflow: 'hidden', touchAction: 'none', userSelect: 'none', background: '#1b1d2b' }}
    />
  );
}
