'use dom';

// 엄폐 사격전(시안) 화면. 규칙은 ../cover.ts, 여기서는 그림·효과·손가락 조작만.
// 좌표는 가로 390 기준(cover.ts의 CW)으로 쓰고 카메라 확대로 실제 화면에 맞춤
import React, { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { CHARACTER_BY_ID } from '../characters';
import {
  autoCover, breakNeed, burstSlots, coreOf, COVER_BURSTS, createCover, CoverEvent, CoverInput, CoverState, CW, foeBox, Foe, FoeKind, FULL_BURST, MAX_AMMO, nearY, PARTY_SLOTS, shotPos, stepCover, WAVES,
} from '../cover';
import { ART } from './artData';
import { COVER_ART } from './coverArt';
import { sfx, type Sfx } from './sfx';

const DPR = Math.min(2.5, Math.max(1, (typeof window !== 'undefined' && window.devicePixelRatio) || 1));
const PREF_KEY = 'cover:prefs:v1';
const DRAG_GAIN = 1.45; // 손가락을 조금만 움직여도 조준선이 넉넉히 따라오게
const ROMAN = ['', 'Ⅰ', 'Ⅱ', 'Ⅲ'];

export type CoverViewEvent = { kind: 'burst'; hero: string; stage: number };
type Props = {
  /** 다섯 자리. 빈 자리는 null */
  slots: (string | null)[];
  attempt: number;
  onFinish: (r: { won: boolean; sec: number; hpPct: number; kills: number; acc: number }) => Promise<void>;
  onEvent?: (e: CoverViewEvent) => Promise<void>;
  dom?: import('expo/dom').DOMProps;
};
type Prefs = { auto: boolean; sound: boolean };
type Shared = { slots: (string | null)[]; prefs: Prefs; state: CoverState | null; finish: Props['onFinish']; event: (e: CoverViewEvent) => void };

function loadPrefs(): Prefs {
  try {
    const v = JSON.parse(window.localStorage.getItem(PREF_KEY) || '{}');
    return { auto: v.auto === true, sound: v.sound !== false };
  } catch {
    return { auto: false, sound: true };
  }
}
const savePrefs = (p: Prefs) => {
  try {
    window.localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {}
};

type FoeView = { img: Phaser.GameObjects.Image; shadow: Phaser.GameObjects.Ellipse; gone: boolean };
type Box = { x: number; y: number; w: number; h: number };
const inside = (x: number, y: number, b: Box, pad = 4) => Math.abs(x - b.x) <= b.w / 2 + pad && Math.abs(y - b.y) <= b.h / 2 + pad;

class CoverScene extends Phaser.Scene {
  private sh!: Shared;
  private s!: CoverState;
  private k = 1;
  private H = 844;
  private input2: CoverInput = { hold: false, x: CW / 2, y: 350, burst: null };
  private drag: { id: number; x: number; y: number } | null = null;
  private foes = new Map<number, FoeView>();
  private popTexts = new Map<number, Phaser.GameObjects.Text>();
  private bg!: Phaser.GameObjects.Image;
  private wall!: Phaser.GameObjects.Image;
  private hero!: Record<'cover' | 'aim' | 'reload', Phaser.GameObjects.Image>;
  private gun!: Phaser.GameObjects.Image;
  private heroUp = 0;
  private back!: Phaser.GameObjects.Graphics;
  private fx!: Phaser.GameObjects.Graphics;
  private ui!: Phaser.GameObjects.Graphics;
  private tint!: Phaser.GameObjects.Rectangle;
  private faces: (Phaser.GameObjects.Image | null)[] = [];
  private txt!: Record<'wave' | 'boss' | 'ammo' | 'burst' | 'auto' | 'sound' | 'hp' | 'wall' | 'tip', Phaser.GameObjects.Text>;
  private stageTxt: Phaser.GameObjects.Text[] = [];
  private tracers: { x0: number; y0: number; x: number; y: number; t: number; full: boolean }[] = [];
  private sparks: { x: number; y: number; vx: number; vy: number; t: number; life: number; c: number; r: number }[] = [];
  private slash = -9;
  private ended = false;

  constructor() {
    super('cover');
  }
  init(d: { shared: Shared }) {
    this.sh = d.shared;
    this.foes.clear();
    this.popTexts.clear();
    this.faces = [];
    this.stageTxt = [];
    this.tracers = [];
    this.sparks = [];
    this.ended = false;
    this.slash = -9;
    this.drag = null;
    this.heroUp = 0;
  }
  preload() {
    for (const [k, v] of Object.entries(COVER_ART)) this.load.image(`cv-${k}`, v);
    for (const k of ['pill_on', 'pill_off'] as const) this.load.image(`cv-${k}`, ART.hud[k]);
  }

  private text(x: number, y: number, size: number, color = '#ffffff', stroke = 3) {
    return this.add
      .text(x, y, '', { fontFamily: 'sans-serif', fontSize: `${size}px`, fontStyle: 'bold', color, stroke: '#120c1c', strokeThickness: stroke, resolution: Math.max(1, this.k) })
      .setOrigin(0.5);
  }

  create() {
    this.fit();
    this.s = createCover(this.sh.slots.map((id) => (id ? (CHARACTER_BY_ID[id] ?? null) : null)), this.H, 1 + Math.floor(Math.random() * 1e6));
    this.sh.state = this.s;
    this.input2 = { hold: false, x: CW / 2, y: this.H * 0.42, burst: null };

    this.bg = this.add.image(CW / 2, 0, 'cv-field').setOrigin(0.5, 0).setDepth(-10);
    this.back = this.add.graphics().setDepth(5);
    this.wall = this.add.image(CW / 2, 0, 'cv-wall').setOrigin(0.5, 0).setDepth(20);
    this.gun = this.add.image(0, 0, 'cv-crossbow').setOrigin(0.5, 0.96).setDepth(24);
    const id = this.sh.slots.find(Boolean) ?? 'c01';
    const im = (k: string, h: number, oy: number) => {
      const o = this.add.image(CW / 2, 0, `cv-${id}_${k}`).setOrigin(0.5, oy).setDepth(25);
      return o.setScale(h / o.height);
    };
    // 세 그림의 머리 크기가 같아지도록 맞춘 높이
    this.hero = { aim: im('aim', 318, 0), cover: im('cover', 300, 0), reload: im('reload', 262, 0) };
    this.fx = this.add.graphics().setDepth(40);
    this.tint = this.add.rectangle(CW / 2, 0, CW * 3, 4000, 0xffffff, 0).setDepth(45);
    this.ui = this.add.graphics().setDepth(50);
    for (let i = 0; i < PARTY_SLOTS; i++) {
      const sid = this.sh.slots[i];
      this.faces.push(sid ? this.add.image(0, 0, `cv-${sid}_face`).setDepth(51) : null);
    }
    for (let i = 1; i <= 3; i++) this.stageTxt.push(this.text(0, 0, 11).setText(ROMAN[i]).setDepth(52));
    const T = (size: number, c?: string) => this.text(0, 0, size, c).setDepth(53);
    this.txt = { wave: T(14), boss: T(12), ammo: T(13), burst: T(13, '#ffe27a'), auto: T(12), sound: T(12), hp: T(10), wall: T(10), tip: T(13) };
    this.txt.tip.setText('누른 채 끌어서 조준 · 떼면 엄폐와 장전').setDepth(60);
    this.tweens.add({ targets: this.txt.tip, alpha: 0, delay: 4200, duration: 600 });
    this.layout();
    this.scale.on('resize', this.onResize, this);
    this.events.once('shutdown', () => this.scale.off('resize', this.onResize, this));

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.down(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.move(p));
    const up = (p: Phaser.Input.Pointer) => {
      if (this.drag?.id !== p.id) return;
      this.drag = null;
      this.input2.hold = false;
    };
    this.input.on('pointerup', up);
    this.input.on('pointerupoutside', up);
    // 손가락을 뗀 것을 못 받는 경우(알림창이 덮는 등)에도 사격이 멈추게
    this.game.events.on('blur', () => {
      this.drag = null;
      this.input2.hold = false;
    });
    this.cameras.main.fadeIn(300, 0, 0, 0);
  }

  private fit() {
    const w = this.scale.width, h = this.scale.height;
    this.k = Math.min(w / CW, h / 600);
    this.H = h / this.k;
    this.cameras.main.setZoom(this.k).centerOn(CW / 2, this.H / 2);
  }
  private onResize() {
    this.fit();
    this.s.h = this.H;
    this.layout();
  }
  private slotBox(i: number): Box {
    return { x: CW / 2 + (i - 2) * 66, y: this.H - 48, w: 58, h: 58 };
  }
  private autoBox = (): Box => ({ x: CW - 34, y: this.H * 0.055 + 52, w: 54, h: 30 });
  private soundBox = (): Box => ({ x: CW - 34, y: this.H * 0.055 + 88, w: 54, h: 30 });
  private pills: Phaser.GameObjects.Image[] = [];

  private layout() {
    const H = this.H;
    // 배경의 지평선(위에서 31.5%)을 규칙의 지평선(33.5%)에 맞추고 빈틈 없이 덮음
    const d = Math.max(H * 1.15, (this.scale.width / this.k) * 2.14); // 흔들려도 가장자리가 비지 않게 여유
    this.bg.setDisplaySize(d / 2, d).setY(Math.min(0, H * 0.335 - d * 0.315));
    this.wall.setDisplaySize(CW * 1.5, CW * 1.68 * (this.wall.height / this.wall.width)).setY(nearY(H) + 2);
    this.tint.setY(H / 2);
    this.faces.forEach((f, i) => f?.setPosition(this.slotBox(i).x, this.slotBox(i).y).setDisplaySize(52, 52));
    const a = this.autoBox(), b = this.soundBox();
    this.pills.forEach((p) => p.destroy());
    this.pills = [a, b].map((q) => this.add.image(q.x, q.y, 'cv-pill_off').setDisplaySize(q.w, q.h).setDepth(50));
    this.txt.auto.setPosition(a.x, a.y);
    this.txt.sound.setPosition(b.x, b.y);
    this.txt.wave.setPosition(CW / 2, H * 0.055);
    this.txt.boss.setPosition(CW / 2, H * 0.055 + 24);
    this.txt.tip.setPosition(CW / 2, H * 0.25);
    this.drawToggles();
  }
  private drawToggles() {
    const { auto, sound } = this.sh.prefs;
    this.pills[0]?.setTexture(auto ? 'cv-pill_on' : 'cv-pill_off').setDisplaySize(54, 30);
    this.txt.auto.setText('AUTO').setColor(auto ? '#3a2300' : '#ffffff').setStroke('#120c1c', auto ? 0 : 3);
    this.txt.sound.setText(sound ? '소리 ♪' : '소리 –');
  }

  private at(p: Phaser.Input.Pointer) {
    return { x: (p.x - this.scale.width / 2) / this.k + CW / 2, y: p.y / this.k };
  }
  private down(p: Phaser.Input.Pointer) {
    const { x, y } = this.at(p);
    const pf = this.sh.prefs;
    if (inside(x, y, this.autoBox())) pf.auto = !pf.auto;
    else if (inside(x, y, this.soundBox())) pf.sound = !pf.sound;
    else {
      const slot = Array.from({ length: PARTY_SLOTS }, (_, i) => i).find((i) => inside(x, y, this.slotBox(i)));
      if (slot !== undefined) this.input2.burst = slot;
      else if (!this.drag) {
        this.drag = { id: p.id, x, y };
        this.input2.hold = true;
        if (!p.wasTouch) Object.assign(this.input2, { x, y });
      }
      return;
    }
    savePrefs(pf);
    this.drawToggles();
  }
  private move(p: Phaser.Input.Pointer) {
    if (this.drag?.id !== p.id) return;
    const { x, y } = this.at(p);
    // 손가락은 끈 만큼(목표를 가리지 않게), 마우스는 가리킨 곳으로
    if (p.wasTouch) {
      this.input2.x = Phaser.Math.Clamp(this.input2.x + (x - this.drag.x) * DRAG_GAIN, 6, CW - 6);
      this.input2.y = Phaser.Math.Clamp(this.input2.y + (y - this.drag.y) * DRAG_GAIN, this.H * 0.12, this.H * 0.68);
    } else Object.assign(this.input2, { x, y });
    this.drag.x = x;
    this.drag.y = y;
  }

  private play(k: Sfx) {
    if (this.sh.prefs.sound) sfx(k);
  }
  private burstOut(x: number, y: number, n: number, c: number, v = 120, life = 0.35, r = 3) {
    for (let i = 0; i < n && this.sparks.length < 160; i++) {
      const a = Math.random() * Math.PI * 2, q = v * (0.4 + Math.random() * 0.8);
      this.sparks.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - v * 0.3, t: 0, life: life * (0.6 + Math.random() * 0.6), c, r: r * (0.6 + Math.random()) });
    }
  }
  private flash(color: number, alpha: number, ms: number) {
    this.tweens.killTweensOf(this.tint);
    this.tint.setFillStyle(color, 1).setAlpha(alpha);
    this.tweens.add({ targets: this.tint, alpha: 0, duration: ms });
  }
  private banner(t: string, color: string, size = 28, y = 0.27) {
    const o = this.text(CW / 2, this.H * y, size, color, 6).setText(t).setDepth(70).setAlpha(0).setScale(0.7);
    this.tweens.add({ targets: o, alpha: 1, scale: 1, duration: 220, ease: 'Back.easeOut', yoyo: true, hold: 850, onComplete: () => o.destroy() });
  }
  /** 석궁 끝(화살이 나가는 곳) */
  private muzzle() {
    const a = this.gun.rotation, l = this.gun.displayHeight * 0.9;
    return { x: this.gun.x + Math.sin(a) * l, y: this.gun.y - Math.cos(a) * l };
  }

  private onEvent(e: CoverEvent) {
    const s = this.s;
    const cam = this.cameras.main;
    switch (e.kind) {
      case 'fire': {
        const m = this.muzzle();
        const full = s.t < s.fullUntil;
        this.tracers.push({ x0: m.x, y0: m.y, x: e.x, y: e.y, t: 0, full });
        this.burstOut(e.x, e.y, e.hit ? 5 : 2, e.hit ? (full ? 0xffd34d : 0x8fe9ff) : 0xb9a58a, 90, 0.25, 2.2);
        this.play('shot');
        if (e.hit) this.play('hit');
        break;
      }
      case 'kill':
        this.burstOut(e.x, e.y, e.foe === 'boss' ? 60 : 16, { slime: 0x6fe3cf, bat: 0x9b6bd6, knight: 0x9fd8ff, archer: 0x9ad06a, boss: 0xff9a3d }[e.foe], e.foe === 'boss' ? 300 : 170, 0.55, 4);
        this.play(e.foe === 'boss' ? 'boss' : 'kill');
        break;
      case 'hurt':
      case 'bigHit':
        cam.shake(e.kind === 'bigHit' ? 420 : 160, e.kind === 'bigHit' ? 0.007 : 0.0035);
        this.flash(0xff2a2a, e.kind === 'bigHit' ? 0.5 : 0.28, 350);
        this.play('hurt');
        break;
      case 'wall':
        cam.shake(110, 0.0025);
        this.burstOut(CW / 2 + (Math.random() - 0.5) * 120, nearY(this.H) + 20, 8, 0xa9a39a, 110, 0.4, 3);
        this.play('block');
        break;
      case 'wallBroken':
        cam.shake(350, 0.007);
        this.burstOut(CW / 2, nearY(this.H) + 30, 50, 0x8f8a84, 240, 0.7, 5);
        this.banner('바리케이드가 부서졌어요!', '#ff9a7a', 20);
        this.play('boss');
        break;
      case 'reload': this.play('reload'); break;
      case 'wave':
        if (s.wave >= WAVES.length - 1) {
          this.banner('경고 · 고대 골렘', '#ff8a5c');
          this.play('warn');
        } else this.banner(`물결 ${s.wave + 1}`, '#ffffff');
        break;
      case 'warn':
        this.banner('강공격! 가슴의 코어를 쏘세요', '#ffb03a', 20, 0.57); // 코어를 가리지 않게 아래쪽에
        this.play('warn');
        break;
      case 'break':
        cam.shake(260, 0.005);
        this.flash(0xffe9a8, 0.45, 300);
        this.banner('코어 파괴! 기절', '#ffe27a', 24);
        this.play('crit');
        break;
      case 'burst': {
        const id = s.party[e.slot]!.def.id;
        this.sh.event({ kind: 'burst', hero: id, stage: e.stage });
        if (COVER_BURSTS[id][e.stage - 1]?.effect === 'slash') {
          this.slash = s.t;
          cam.shake(400, 0.006);
          this.flash(0xbfe6ff, 0.6, 420);
        } else this.flash(e.stage === 1 ? 0x7fd8ff : 0x8fffb8, 0.28, 400);
        this.play('skill');
        break;
      }
      case 'full':
        this.time.delayedCall(350, () => this.banner('FULL BURST', '#ffd34d', 36));
        this.play('win');
        break;
      case 'won':
      case 'lost':
        this.play(e.kind === 'won' ? 'win' : 'lose');
        if (!this.ended) {
          this.ended = true;
          const h = s.party[s.leader]!;
          this.time.delayedCall(1100, () =>
            this.sh.finish({ won: e.kind === 'won', sec: s.t, hpPct: (h.hp / h.maxHp) * 100, kills: s.kills, acc: s.shotsFired ? (s.shotsHit / s.shotsFired) * 100 : 0 }).catch(() => {})
          );
        }
    }
  }

  update(_: number, ms: number) {
    const s = this.s;
    const dt = Math.min(0.05, ms / 1000);
    const inp = this.sh.prefs.auto && !this.drag ? { ...autoCover(s, dt), ...(this.input2.burst !== null ? { burst: this.input2.burst } : {}) } : this.input2;
    if (inp !== this.input2) {
      this.input2.x = inp.x; // 자동 중에 손을 대면 그 자리에서 이어서 조준
      this.input2.y = inp.y;
    }
    stepCover(s, dt, inp);
    this.input2.burst = null;
    for (const e of s.events.splice(0)) this.onEvent(e);
    this.drawFoes();
    this.drawHero(dt);
    this.drawFx(dt);
    this.drawUi();
  }

  private drawFoes() {
    const s = this.s;
    const g = this.back;
    g.clear();
    const seen = new Set<number>();
    for (const f of s.foes) {
      seen.add(f.id);
      let v = this.foes.get(f.id);
      if (!v) {
        v = { img: this.add.image(0, 0, `cv-${f.kind}`).setOrigin(0.5, 1).setAlpha(0), shadow: this.add.ellipse(0, 0, 10, 4, 0x1a0f10, 0.35), gone: false };
        this.foes.set(f.id, v);
      }
      this.drawFoe(f, v, g);
    }
    for (const [id, v] of this.foes)
      if (!seen.has(id)) {
        v.img.destroy();
        v.shadow.destroy();
        this.foes.delete(id);
      }
  }
  private drawFoe(f: Foe, v: FoeView, g: Phaser.GameObjects.Graphics) {
    const s = this.s;
    const b = foeBox(s, f);
    const p = b.s;
    const near = 1 - f.z;
    const moving = s.t > f.stunUntil && f.deadAt === null;
    const beat = Math.sin(f.t * ({ slime: 6, bat: 13, knight: 5, archer: 6, boss: 2.6 } as Record<FoeKind, number>)[f.kind] + f.id);
    const atk = Math.max(0, 1 - (s.t - f.attackAt) / 0.35);
    let sx = 1, sy = 1, rot = 0, dy = 0;
    if (moving) {
      if (f.kind === 'slime') { sx = 1 + beat * 0.07; sy = 1 - beat * 0.09; dy = -Math.max(0, beat) * 9 * p; }
      else if (f.kind === 'bat') { sx = 1 - Math.max(0, beat) * 0.16; sy = 1 + beat * 0.05; }
      else { rot = beat * (f.kind === 'boss' ? 0.012 : 0.035); dy = -Math.abs(beat) * 4 * p; }
    } else if (f.deadAt === null) rot = Math.sin(s.t * 20) * 0.02;
    const grow = 1 + Math.sin(atk * Math.PI) * 0.16;
    const hit = s.t - f.hitAt;
    const dead = f.deadAt === null ? 0 : Math.min(1, (s.t - f.deadAt) / 0.5);
    v.img
      .setPosition(b.x + (hit < 0.08 ? (Math.random() - 0.5) * 5 * p : 0), b.y + dy + dead * 14)
      .setDisplaySize(b.w * sx * grow * (1 + dead * 0.15), b.h * sy * grow * (1 - dead * 0.35))
      .setRotation(rot)
      .setDepth(6 + near * 10)
      .setAlpha(dead ? 1 - dead : Math.min(1, f.t * 2));
    if (dead || (hit < 0.04 && f.kind !== 'boss')) v.img.setTintFill(0xffffff);
    else if (f.charge) v.img.setTint(Math.sin(s.t * 14) > 0 ? 0xffb07a : 0xffffff);
    else if (f.stunUntil > s.t) v.img.setTint(0x9aa4d8);
    else if (hit < 0.05) v.img.setTint(0xffc9a8);
    else v.img.setTint(Phaser.Display.Color.GetColor(228 + 27 * near, 215 + 40 * near, 228 + 27 * near)); // 멀리 있을수록 노을빛에 잠김
    const lift = f.kind === 'bat' ? 130 * p : 0;
    v.shadow.setPosition(b.x, b.y + lift).setSize(b.w * 0.8, b.w * 0.16).setAlpha(0.35 * (1 - dead)).setDepth(5.5 + near * 10);
    if (f.deadAt === null && f.kind !== 'boss' && f.hp < f.maxHp) {
      const w = Math.max(26, b.w * 0.7), y = b.y - b.h - 9;
      this.fxBars.push([b.x - w / 2, y, w, f.hp / f.maxHp]);
    }
  }
  private fxBars: [number, number, number, number][] = [];

  private drawHero(dt: number) {
    const s = this.s;
    const H = this.H;
    const up = s.stance === 'raise' || s.stance === 'fire' ? 1 : 0;
    this.heroUp += (up - this.heroUp) * Math.min(1, dt * 16);
    const u = this.heroUp;
    const show = u > 0.4 ? 'aim' : s.stance === 'reload' && s.t - s.stanceAt > 0.08 ? 'reload' : 'cover';
    const breath = Math.sin(s.t * 2.4) * 1.6;
    const kick = Math.max(0, 1 - (s.t - s.firedAt) / 0.09);
    const hurt = Math.max(0, 1 - (s.t - s.hurtAt) / 0.3);
    const lean = (s.aim.x - CW / 2) / CW;
    const top = { aim: nearY(H) - 42 + (1 - u) * 70, cover: nearY(H) - 4 + u * -40, reload: nearY(H) + 26 }[show];
    const cx = CW / 2 - 6 + lean * 22 * u + (hurt ? Math.sin(s.t * 70) * 5 * hurt : 0);
    for (const k of ['aim', 'cover', 'reload'] as const) {
      const o = this.hero[k];
      o.setVisible(k === show);
      if (k !== show) continue;
      o.setPosition(cx, top + breath + kick * 3).setRotation(k === 'aim' ? lean * 0.1 : 0);
      if (hurt > 0.5) o.setTint(0xff8f8f);
      else if (s.t < s.fullUntil) o.setTint(0xfff0c0);
      else o.clearTint();
    }
    // 석궁: 오른쪽 어깨 위에서 조준선 쪽으로 돌아감
    const gx = cx + 42, gy = top + 78 + breath;
    const ang = Phaser.Math.Clamp(Math.atan2(s.aim.x - gx, gy - s.aim.y), -0.6, 0.6);
    const L = 104 + Phaser.Math.Clamp((gy - s.aim.y) / H, 0, 0.5) * 30;
    this.gun
      .setVisible(show === 'aim')
      .setPosition(gx - Math.sin(ang) * kick * 9, gy + Math.cos(ang) * kick * 9)
      .setDisplaySize(L * 1.02, L)
      .setRotation(ang);
    this.wall.setVisible(true).setTint(s.wall > s.maxWall * 0.5 ? 0xffffff : s.wall > 0 ? 0xd0a898 : 0x6a5a5c).setAlpha(s.wall > 0 ? 1 : 0.55);
  }

  private drawFx(dt: number) {
    const s = this.s;
    const g = this.fx;
    g.clear();
    for (const [x, y, w, r] of this.fxBars.splice(0)) {
      g.fillStyle(0x120c1c, 0.75).fillRect(x - 1, y - 1, w + 2, 5);
      g.fillStyle(0xff6b57, 1).fillRect(x, y, w * r, 3);
    }
    // 보스 코어: 모으는 동안 줄어드는 고리
    for (const f of s.foes) {
      if (!f.charge || f.deadAt !== null) continue;
      const c = coreOf(foeBox(s, f));
      const left = (f.charge.until - s.t) / (f.charge.until - f.charge.from);
      g.fillStyle(0xff7a1a, 0.25 + 0.2 * Math.sin(s.t * 16)).fillCircle(c.x, c.y, c.r * 1.5);
      g.lineStyle(3, 0xfff0b0, 0.95).strokeCircle(c.x, c.y, c.r * (1 + left * 2.4));
      g.lineStyle(5, 0x120c1c, 0.7).beginPath().arc(c.x, c.y, c.r * 1.25, 0, Math.PI * 2).strokePath();
      g.lineStyle(4, 0x7fe9ff, 1).beginPath().arc(c.x, c.y, c.r * 1.25, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(1, f.charge.dmg / breakNeed(f))).strokePath();
    }
    // 날아오는 화살·바위 (쏘면 떨어짐)
    for (const b of s.shots) {
      const p = shotPos(s, b);
      g.fillStyle(0xff3b1f, 0.25).fillCircle(p.x, p.y, p.r * 1.7);
      g.fillStyle(b.big ? 0x6b5a4a : 0xffb35c, 1).fillCircle(p.x, p.y, p.r);
      g.fillStyle(b.big ? 0xff9a3d : 0xfff3c4, 1).fillCircle(p.x - p.r * 0.2, p.y - p.r * 0.2, p.r * 0.45);
      g.lineStyle(2, 0xff5a3c, 0.9).strokeCircle(p.x, p.y, p.r * 1.7);
    }
    // 빛 화살 자국
    this.tracers = this.tracers.filter((t) => (t.t += dt) < 0.1);
    for (const t of this.tracers) {
      const a = Math.min(1, t.t / 0.06), b = Math.max(0, a - 0.55), m = (q: number) => [t.x0 + (t.x - t.x0) * q, t.y0 + (t.y - t.y0) * q] as const;
      const c = t.full ? 0xffc83d : 0x49c8ff;
      g.lineStyle(7 - 3 * a, c, 0.4).lineBetween(...m(b), ...m(a));
      g.lineStyle(2.4, 0xffffff, 0.95).lineBetween(...m(b), ...m(a));
    }
    if (s.t - s.firedAt < 0.05 && this.gun.visible) {
      const m = this.muzzle();
      g.fillStyle(s.t < s.fullUntil ? 0xffd34d : 0x7fe0ff, 0.55).fillCircle(m.x, m.y, 17);
      g.fillStyle(0xffffff, 0.95).fillCircle(m.x, m.y, 8);
    }
    // 검기: 아래에서 위로 쓸고 가는 커다란 초승달
    const q = (s.t - this.slash) / 0.55;
    if (q >= 0 && q < 1) {
      const cy = nearY(this.H) + 120 - q * this.H * 0.5, r = 250 - q * 110;
      for (const [w, c, a] of [[46, 0x3aa8ff, 0.35], [26, 0x9fe3ff, 0.7], [9, 0xffffff, 1]] as const)
        g.lineStyle(w * (1 - q * 0.6), c, a * (1 - q * q)).beginPath().arc(CW / 2, cy + r * 0.6, r, -Math.PI * 0.88, -Math.PI * 0.12).strokePath();
    }
    this.sparks = this.sparks.filter((p) => (p.t += dt) < p.life);
    for (const p of this.sparks) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 320 * dt;
      g.fillStyle(p.c, 1 - p.t / p.life).fillRect(p.x - p.r / 2, p.y - p.r / 2, p.r, p.r);
    }
    // 피해 숫자
    const live = new Set<number>();
    for (const p of s.pops) {
      live.add(p.id);
      let t = this.popTexts.get(p.id);
      if (!t) {
        const [c, z] = { hit: ['#ffffff', 13], weak: ['#ffcf4a', 17], hurt: ['#ff6b5c', 20], wall: ['#d9d3c8', 14] }[p.kind] as [string, number];
        t = this.text(p.x, p.y, z, c).setText(p.kind === 'hurt' || p.kind === 'wall' ? `-${p.n}` : `${p.n}`).setDepth(42);
        this.popTexts.set(p.id, t);
      }
      const a = (s.t - p.t) / 0.8;
      t.setPosition(p.x, p.y - 34 * Math.sqrt(a)).setAlpha(1 - a * a);
    }
    for (const [id, t] of this.popTexts)
      if (!live.has(id)) {
        t.destroy();
        this.popTexts.delete(id);
      }
  }

  private bar(x: number, y: number, w: number, h: number, r: number, c: number) {
    this.ui.fillStyle(0x120c1c, 0.85).fillRoundedRect(x - 2, y - 2, w + 4, h + 4, 3);
    this.ui.lineStyle(1, 0xb98a3a, 0.9).strokeRoundedRect(x - 2, y - 2, w + 4, h + 4, 3);
    if (r > 0) this.ui.fillStyle(c, 1).fillRect(x, y, w * Math.min(1, r), h).fillStyle(0xffffff, 0.25).fillRect(x, y, w * Math.min(1, r), h * 0.35);
  }
  private drawUi() {
    const s = this.s;
    const g = this.ui;
    const H = this.H;
    g.clear();
    // 조준선 + 남은 화살 고리
    const { x, y } = s.aim;
    const on = s.stance === 'fire' || s.stance === 'raise';
    const full = s.t < s.fullUntil;
    const c = full ? 0xffd34d : on ? 0xffffff : 0xcfd6e6;
    const spread = 15 + Math.max(0, 1 - (s.t - s.firedAt) / 0.1) * 5;
    for (const [w, col, a] of [[5, 0x120c1c, 0.55], [2.4, c, on ? 1 : 0.6]] as const) {
      g.lineStyle(w, col, a);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) g.lineBetween(x + dx * (spread - 9), y + dy * (spread - 9), x + dx * spread, y + dy * spread);
    }
    g.fillStyle(0xff5a4a, 1).fillCircle(x, y, 2);
    const load = s.stance === 'reload' ? 1 - Math.max(0, s.reloadEnd - s.t) / 1.3 : s.ammo / MAX_AMMO;
    g.lineStyle(5, 0x120c1c, 0.5).beginPath().arc(x, y, 30, 0, Math.PI * 2).strokePath();
    g.lineStyle(3, s.stance === 'reload' ? 0xffb03a : load < 0.25 ? 0xff6b57 : 0x8fe9ff, 0.95).beginPath().arc(x, y, 30, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.min(0.9999, load)).strokePath();
    this.txt.ammo.setPosition(x + 50, y + 22).setText(s.stance === 'reload' ? '장전' : full ? '∞' : `${s.ammo}`);

    // 위: 물결, 보스 체력
    const boss = s.foes.find((f) => f.kind === 'boss' && f.deadAt === null);
    this.txt.wave.setText(`물결 ${s.wave + 1}/${WAVES.length}`);
    this.txt.boss.setVisible(!!boss);
    if (boss) {
      const yy = H * 0.055 + 40;
      this.bar(62, yy, CW - 130, 9, boss.hp / boss.maxHp, 0xff7a3d);
      this.txt.boss.setText('고대 골렘');
    }

    // 아래: 체력·바리케이드, 버스트 게이지, 다섯 자리
    const hero = s.party[s.leader]!;
    const r = hero.hp / hero.maxHp;
    const by = H - 118;
    g.fillStyle(0x120c1c, 0.62).fillRoundedRect(8, by - 12, CW - 16, 122, 10);
    this.bar(20, by, 166, 11, r, r > 0.5 ? 0x4cc38a : r > 0.25 ? 0xf0b429 : 0xe5534b);
    this.bar(204, by, 166, 11, s.wall / s.maxWall, 0x9aa9c4);
    this.txt.hp.setPosition(103, by + 5.5).setText(`체력 ${Math.ceil(hero.hp)}/${hero.maxHp}`);
    this.txt.wall.setPosition(287, by + 5.5).setText(s.wall > 0 ? `엄폐물 ${Math.ceil(s.wall)}/${s.maxWall}` : '엄폐물 부서짐');
    const gy = by + 21;
    const st = s.burst.stage;
    const gauge = full ? (s.fullUntil - s.t) / FULL_BURST : st > 1 ? (s.burst.until - s.t) / 10 : s.gauge / 100;
    this.bar(20, gy, CW - 120, 8, gauge, full ? 0xffd34d : st ? 0xff8fd0 : 0xb06ad9);
    this.stageTxt.forEach((t, i) => {
      const cx = CW - 78 + i * 26, done = full || st > i + 1, now = st === i + 1;
      g.fillStyle(now ? 0xffd34d : done ? 0xb06ad9 : 0x2a2148, 1).fillCircle(cx, gy + 4, now ? 11 + Math.sin(s.t * 9) : 10);
      g.lineStyle(1.5, 0xe2b65a, now || done ? 1 : 0.5).strokeCircle(cx, gy + 4, 10);
      t.setPosition(cx, gy + 4).setAlpha(now || done ? 1 : 0.5);
    });
    const can = burstSlots(s);
    for (let i = 0; i < PARTY_SLOTS; i++) {
      const b = this.slotBox(i);
      const h = s.party[i];
      const ready = can.includes(i);
      const pulse = 0.5 + 0.5 * Math.sin(s.t * 9);
      if (ready) g.fillStyle(0xffd34d, 0.35 + 0.35 * pulse).fillRoundedRect(b.x - 34, b.y - 34, 68, 68, 10);
      g.fillStyle(h ? 0x2a4f8f : 0x241d38, h ? 1 : 0.7).fillRoundedRect(b.x - 28, b.y - 28, 56, 56, 7);
      g.lineStyle(ready ? 3 : 2, ready ? 0xfff0b0 : h ? 0xe2b65a : 0x5a5272, 1).strokeRoundedRect(b.x - 28, b.y - 28, 56, 56, 7);
      if (!h) g.lineStyle(3, 0x5a5272, 1).lineBetween(b.x - 8, b.y, b.x + 8, b.y).lineBetween(b.x, b.y - 8, b.x, b.y + 8);
    }
    const sk = can.length ? COVER_BURSTS[s.party[can[0]]!.def.id].find((b) => b.stage === st) : null;
    this.txt.burst.setVisible(!!sk);
    if (sk) this.txt.burst.setPosition(this.slotBox(can[0]).x, by - 26).setText(`버스트 ${ROMAN[st]} · ${sk.name}`);
  }
}

export default function CoverView({ slots, attempt, onFinish, onEvent }: Props) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    const shared: Shared = { slots, prefs: loadPrefs(), state: null, finish: onFinish, event: (e) => { onEvent?.(e)?.catch(() => {}); } };
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: el,
      backgroundColor: '#1b1d2b',
      scale: { mode: Phaser.Scale.NONE, width: el.clientWidth * DPR, height: el.clientHeight * DPR, zoom: 1 / DPR },
      input: { activePointers: 3 },
      banner: false,
      scene: [],
    });
    game.scene.add('cover', CoverScene, true, { shared });
    (window as unknown as { __cover?: unknown }).__cover = { game, shared };
    const onResize = () => game.scale.resize(el.clientWidth * DPR, el.clientHeight * DPR);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      game.destroy(true);
    };
    // attempt가 바뀌면 처음부터 다시
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots.join(','), attempt]);
  return <div ref={host} style={{ width: '100vw', height: '100vh', overflow: 'hidden', touchAction: 'none', userSelect: 'none', background: '#1b1d2b' }} />;
}
