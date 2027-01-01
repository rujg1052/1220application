#!/usr/bin/env python3
"""SD 전투 도트 (진짜 저해상도 도트: 한 칸 32×32로 그리고 3배로 키움)

만드는 것 (덮어씀 — 직접 그린 그림이 있으면 그 id는 빼고 돌리세요):
  art/heroes/<id>.png  1728×768: 한 칸 96×96(=32×32 도트 × 3), 가로 18칸 × 세로 8줄
    칸: 0~3 걷기 · 4~7 대기(숨쉬기·눈 깜빡) · 8~11 공격(예비·잔상·타격·회복) · 12~15 스킬(들기·모으기·발사·회복) · 16~17 맞음
    줄: 정면 · 왼쪽 아래 · 왼쪽 · 왼쪽 위 · 뒤 · 오른쪽 위 · 오른쪽 · 오른쪽 아래
사용: python3 scripts/make-heroes-sd.py [c01 c02 ...]   (필요: Pillow)

도트 기준 (공개 도트 강좌들에서 공통으로 권하는 것을 이 게임 크기에 맞춤)
  - 비율: 키 25px 안팎에 머리 13px (약 2등신). 머리가 키의 절반 → 작은 화면에서도 얼굴·머리색이 읽힘
  - 외곽선: 바깥쪽만 1px, 검정 대신 옆 색을 어둡게 한 색. 빛(왼쪽 위) 반대쪽 외곽선이 더 어두움(셀아웃)
  - 명암: 재질마다 3단(그늘·기본·밝음), 그늘은 푸른보라 쪽, 밝음은 노란 쪽으로 색상을 살짝 돌림(휴 시프트)
          앞머리 아래 얼굴에 그림자 1줄, 머리에는 천사링 빛 몇 점. 가운데가 볼록한 베개 명암은 쓰지 않음
  - 팔레트: 캐릭터 하나에 20색 안팎 (재질 7~8개 × 3단 + 눈·입·볼)
  - 움직임: 걷기 4칸(딛기·지나기 반복, 지나기 칸에서 몸 1px 위로), 대기 4칸(숨쉬기 1px, 마지막 칸 눈 깜빡),
          공격은 예비 동작 → 잔상(스미어) 1칸 → 타격 → 회복, 맞음은 뒤로 젖힘 2칸
  - 방향 5개(정면·반측면·측면·반후면·뒤)를 그리고 왼쪽은 좌우 반전
"""
import colorsys
import os
import sys

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
N = 32          # 도트 칸
S = 3           # 키우는 배수 → 96
COLS = 18
DIRS = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right']
ANGLE = {'down': 0, 'down_right': 45, 'right': 90, 'up_right': 135, 'up': 180}

# ---------------- 캐릭터 (서 있는 그림·초상과 같은 머리색·옷·무기) ----------------
HEROES = {
    'c01': dict(hair='#8a5a2b', eye='#7a4a22', outfit='#3566d0', accent='#efe6cc', trim='#d9a93a', pants='#5a3a24', boots='#4a2e1c',
                style='bob', wear='tunic', weapon='sword'),
    'c02': dict(hair='#e8b64a', eye='#2f8f4a', outfit='#3f9a48', accent='#7a4e22', trim='#d9c27a', pants='#5a4030', boots='#4a2e1c',
                style='pony', wear='tunic', weapon='bow'),
    'c03': dict(hair='#6a52c4', eye='#8a5ae0', outfit='#6e44c8', accent='#f4c430', trim='#f4c430', pants='#3e2a70', boots='#4a2e1c',
                style='bob', wear='robe', hat='wizard', weapon='staff'),
    'c04': dict(hair='#35333c', eye='#4a5a80', outfit='#8d929c', accent='#d9a93a', trim='#d9a93a', pants='#5a5560', boots='#4a2e1c',
                style='bob', wear='armor', hat='helm', weapon='shield'),
    'c05': dict(hair='#79d3bf', eye='#1f8a7a', outfit='#2a9d8f', accent='#f7f7f2', trim='#f7f7f2', pants='#1f6b62', boots='#2e3a40',
                style='side', wear='dress', weapon='fan'),
    'c06': dict(hair='#d6eaff', eye='#3d7bd8', outfit='#3558b8', accent='#a8e6ff', trim='#a8e6ff', pants='#27407a', boots='#2e3a5a',
                style='long', wear='dress', hat='witch', weapon='ice'),
    'c07': dict(hair='#cc3a2c', eye='#e0801e', outfit='#34343f', accent='#e87e22', trim='#e87e22', pants='#26262e', boots='#3a1e1e',
                style='spiky', wear='armor', cape='#a8282b', weapon='spear'),
    'c08': dict(hair='#f6df8a', eye='#c98f2a', outfit='#f7f6ff', accent='#f1c40f', trim='#f1c40f', pants='#d8d4ea', boots='#c9a36a',
                style='long', wear='robe', hat='halo', weapon='star'),
}
COMMON = dict(skin='#f7d4b6', eyeline='#2b1d30', shine='#ffffff', mouth='#c8705e', blush='#f4a0a0',
              metal='#dde3ec', wood='#8b5a2b', gold='#e9b949', smear='#fffbe8', white='#f4f1ea', string='#f2ecd8')
# 명암·외곽선을 넣지 않는 작은 부분
FLAT = {'halo', 'eyeline', 'shine', 'mouth', 'blush', 'eye', 'eyed', 'smear', 'fx', 'fx2', 'string'}
# 외곽선을 만들지 않는 것 (잔상·빛)
NO_OUTLINE = {'smear', 'fx', 'fx2', 'halo'}


# ---------------- 색 ----------------
def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def hsv_shift(c, dh=0.0, ds=0.0, dv=0.0):
    r, g, b = [v / 255 for v in c]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    h = (h + dh) % 1
    s = min(1, max(0, s + ds))
    v = min(1, max(0, v + dv))
    return tuple(round(x * 255) for x in colorsys.hsv_to_rgb(h, s, v))


def mix(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def toward_hue(c, target_h, amt):
    """색상(h)을 target 쪽으로 amt만큼 돌림 (그늘은 파랑보라 0.72, 빛은 노랑 0.14 쪽)"""
    r, g, b = [v / 255 for v in c]
    h, s, v = colorsys.rgb_to_hsv(r, g, b)
    d = ((target_h - h + 0.5) % 1) - 0.5
    h = (h + d * amt) % 1
    return tuple(round(x * 255) for x in colorsys.hsv_to_rgb(h, s, v))


def ramp(base):
    c = rgb(base)
    r, g, b = [v / 255 for v in c]
    _, s, v = colorsys.rgb_to_hsv(r, g, b)
    shade = toward_hue(c, 0.72, 0.12 if s > 0.15 else 0)
    shade = hsv_shift(shade, ds=0.08 if s > 0.1 else 0.02, dv=-0.2 if v > 0.5 else -0.13)
    if s < 0.12:  # 흰·회색은 푸르스름한 그늘
        shade = mix(shade, (110, 110, 160), 0.25)
    light = toward_hue(c, 0.14, 0.1 if s > 0.15 else 0)
    light = hsv_shift(light, ds=-0.1, dv=0.12)
    light = mix(light, (255, 250, 228), 0.15)
    dark = hsv_shift(shade, ds=0.05, dv=-0.22)
    return dict(shade=shade, base=c, light=light, dark=dark)


def outline_color(base, strong):
    c = rgb(base) if isinstance(base, str) else base
    o = mix(hsv_shift(c, ds=0.15, dv=-0.55), (34, 20, 48), 0.45)
    return mix(o, (20, 12, 30), 0.35) if strong else o


# ---------------- 칸 ----------------
class Cell:
    def __init__(self):
        self.m = {}      # (x,y) -> 재질
        self.tone = {}   # (x,y) -> 'light'|'shade' 직접 지정

    def px(self, x, y, mat, tone=None):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < N and 0 <= y < N:
            self.m[(x, y)] = mat
            if tone:
                self.tone[(x, y)] = tone
            else:
                self.tone.pop((x, y), None)

    def rect(self, x0, y0, x1, y1, mat, tone=None):
        for y in range(int(y0), int(y1) + 1):
            for x in range(int(x0), int(x1) + 1):
                self.px(x, y, mat, tone)

    def rows(self, x0, y0, spans, mat):
        """spans: 줄마다 (시작, 끝) 상대 좌표. None이면 비움"""
        for j, sp in enumerate(spans):
            if sp:
                self.rect(x0 + sp[0], y0 + j, x0 + sp[1], y0 + j, mat)

    def line(self, x0, y0, x1, y1, mat, tone=None):
        dx, dy = abs(x1 - x0), abs(y1 - y0)
        n = max(dx, dy)
        for i in range(n + 1):
            t = i / n if n else 0
            self.px(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, mat, tone)

    def get(self, x, y):
        return self.m.get((x, y))


def render(cell, hero):
    pal = {}
    for k, v in {**COMMON, **hero}.items():
        if isinstance(v, str) and v.startswith('#'):
            pal[k] = ramp(v)
    pal['eye'] = ramp(hero['eye'])
    pal['eyed'] = {'base': ramp(hero['eye'])['shade']}
    pal['fx'] = {'base': rgb('#fff6c0')}
    pal['fx2'] = {'base': ramp(hero['accent'])['light']}
    pal['smear'] = {'base': rgb(COMMON['smear'])}
    pal['halo'] = {'base': rgb('#ffe680')}
    img = Image.new('RGBA', (N, N), (0, 0, 0, 0))
    solid = {p for p, mat in cell.m.items() if mat not in NO_OUTLINE}

    def mat_of(p):
        return cell.m.get(p)

    for (x, y), mat in cell.m.items():
        p = pal.get(mat) or pal['outfit']
        tone = cell.tone.get((x, y))
        if tone is None and mat not in FLAT:
            right = mat_of((x + 1, y))
            below = mat_of((x, y + 1))
            left = mat_of((x - 1, y))
            above = mat_of((x, y - 1))
            # 오른쪽·아래가 비었거나 다른 재질 → 그늘 (빛은 왼쪽 위)
            if (x + 1, y) not in solid or (x, y + 1) not in solid:
                tone = 'shade'
            elif mat == 'skin' and above in ('hair', 'hat'):
                tone = 'shade'   # 앞머리·모자 그림자
            elif mat in ('outfit', 'cape', 'pants') and (right in ('skin',) or below in ('trim', 'boots')):
                tone = 'shade'
            elif mat in ('metal', 'gold', 'hair', 'hat', 'trim') and ((x - 1, y) not in solid or (x, y - 1) not in solid):
                tone = 'light'
        col = p.get(tone or 'base', p['base']) if isinstance(p, dict) else p
        img.putpixel((x, y), (*col, 255))
    # 외곽선: 바깥쪽 1px, 옆 재질의 어두운 색. 빛 반대쪽(오른쪽·아래)이 더 어두움
    for y in range(N):
        for x in range(N):
            if (x, y) in solid:
                continue
            nb = None
            strong = False
            for dx, dy, st in ((-1, 0, True), (0, -1, True), (1, 0, False), (0, 1, False)):
                q = (x + dx, y + dy)
                if q in solid:
                    nb = cell.m[q]
                    strong = strong or st
            if nb is None:
                continue
            m = pal.get(nb) or pal['outfit']
            if cell.m.get((x, y)) in NO_OUTLINE:
                continue
            img.putpixel((x, y), (*outline_color(m['base'], strong), 255))
    return img


# ---------------- 자세 ----------------
# 각 칸: bob(몸 위아래) · lean(앞뒤로 기울기, 바라보는 쪽 +) · legs · arm · weapon · eyes · fx
def pose(anim, f):
    p = dict(bob=0, lean=0, step=0, arm=0, wpn='rest', eyes='open', fx=None)
    if anim == 'walk':
        p['step'] = [1, 0, -1, 0][f]
        p['bob'] = [0, -1, 0, -1][f]
        p['arm'] = [-1, 0, 1, 0][f]
    elif anim == 'idle':
        p['bob'] = [0, 0, 1, 1][f]
        p['eyes'] = 'blink' if f == 3 else 'open'
    elif anim == 'attack':
        p.update([dict(lean=-1, wpn='back', bob=0), dict(lean=1, wpn='smear', bob=0),
                  dict(lean=1, wpn='strike', bob=0, step=1), dict(lean=0, wpn='mid', bob=0)][f])
    elif anim == 'skill':
        p.update([dict(bob=1, wpn='raise', fx='charge0'), dict(bob=-1, wpn='raise', fx='charge1', eyes='shut'),
                  dict(bob=-1, lean=1, wpn='strike', fx='burst'), dict(bob=0, wpn='mid', fx='fade')][f])
    elif anim == 'hit':
        p.update([dict(lean=-2, bob=0, eyes='hurt', wpn='drop', arm=-1), dict(lean=-1, bob=0, eyes='hurt', wpn='rest')][f])
    return p


# ---------------- 부분 그리기 (오른쪽을 보는 쪽 기준, ang 0/45/90/135/180) ----------------
def facing_vec(ang):
    import math
    a = math.radians(ang)
    return (math.sin(a), math.cos(a))  # 화면 기준 x(오른쪽), y(아래)


def lean_xy(ang, lean):
    fx, fy = facing_vec(ang)
    return (round(fx * lean), round(fy * lean * 0.5))


def eye(c, ex, ey, eyes, side):
    """눈 2×4: 속눈썹(바깥으로 1px 더) · 빛+눈동자 · 눈동자 · 진한 아래. side -1 왼쪽 눈, 1 오른쪽 눈"""
    if eyes in ('blink', 'shut'):
        c.rect(ex, ey + 2, ex + 1, ey + 2, 'eyeline')
        if side:
            c.px(ex + (1 if side > 0 else 0) + side, ey + 1, 'eyeline')
        return
    if eyes == 'hurt':
        if side >= 0:
            c.px(ex, ey + 1, 'eyeline'); c.px(ex + 1, ey + 2, 'eyeline'); c.px(ex, ey + 3, 'eyeline')
        else:
            c.px(ex + 1, ey + 1, 'eyeline'); c.px(ex, ey + 2, 'eyeline'); c.px(ex + 1, ey + 3, 'eyeline')
        return
    c.rect(ex, ey, ex + 1, ey, 'eyeline')
    if side:
        c.px(ex + (2 if side > 0 else -1), ey, 'eyeline')
    c.px(ex, ey + 1, 'shine'); c.px(ex + 1, ey + 1, 'eye')
    c.rect(ex, ey + 2, ex + 1, ey + 2, 'eye')
    c.rect(ex, ey + 3, ex + 1, ey + 3, 'eyed')


def draw_head(c, h, ang, ox, oy, eyes):
    """머리: 가로 14 × 세로 13 (y 4~16). ox, oy = 기울기·숨쉬기"""
    X, Y = 9 + ox, 4 + oy
    style = h['style']
    hat = h.get('hat')
    # 얼굴 피부
    if ang <= 45:
        sx = 1 if ang == 0 else 2
        c.rows(X + sx, Y + 3, [(0, 11 - (sx - 1))] * 9 + [(1, 10 - (sx - 1))], 'skin')
    elif ang == 90:
        c.rows(X + 5, Y + 4, [(0, 7)] * 7 + [(0, 6), (1, 5)], 'skin')
    elif ang == 135:
        c.rows(X + 10, Y + 7, [(0, 2), (0, 2), (0, 2), (0, 1), (0, 1)], 'skin')
    # 머리카락 (뒤통수 덩어리)
    top = [(4, 9), (2, 11), (1, 12), (0, 13), (0, 13)]
    c.rows(X, Y, top, 'hair')
    if ang == 0:
        c.rect(X, Y + 5, X + 13, Y + 5, 'hair')
        fringe = [2, 2, 1, 2, 1, 2, 2, 1, 2, 1, 2, 2]
        for i, d in enumerate(fringe):
            c.rect(X + 1 + i, Y + 5, X + 1 + i, Y + 5 + d - 1, 'hair')
        side = 10 if style in ('bob', 'pony', 'spiky') else 17
        c.rect(X, Y + 5, X, Y + side, 'hair')
        c.rect(X + 13, Y + 5, X + 13, Y + side, 'hair')
        c.rect(X + 1, Y + 5, X + 1, Y + 7, 'hair')
        c.rect(X + 12, Y + 5, X + 12, Y + 7, 'hair')
        if style in ('long',):
            c.rect(X - 1, Y + 7, X, Y + 16, 'hair')
            c.rect(X + 13, Y + 7, X + 14, Y + 16, 'hair')
            c.px(X, Y + 17, 'hair'); c.px(X + 13, Y + 17, 'hair')
        if style == 'side':  # 옆으로 묶은 머리 (캐릭터 왼쪽 = 화면 오른쪽)
            c.rows(X + 13, Y + 6, [(0, 2), (0, 3), (1, 3), (1, 3), (1, 3), (1, 2), (1, 2), (2, 2)], 'hair')
        # 천사링 빛
        for x in (X + 3, X + 4, X + 5, X + 9, X + 10):
            c.px(x, Y + 2, 'hair', 'light')
        # 눈 (2×3, 빛은 왼쪽 위)
        eye(c, X + 3, Y + 7, eyes, -1)
        eye(c, X + 9, Y + 7, eyes, 1)
        c.px(X + 2, Y + 10, 'blush'); c.px(X + 11, Y + 10, 'blush')
        c.rect(X + 6, Y + 11, X + 7, Y + 11, 'mouth') if eyes == 'hurt' else c.px(X + 7, Y + 11, 'mouth')
    elif ang == 45:
        c.rect(X, Y + 5, X + 13, Y + 5, 'hair')
        c.rect(X, Y + 5, X + 3, Y + 11, 'hair')      # 뒤통수 쪽
        c.rect(X + 4, Y + 6, X + 4, Y + 8, 'hair')
        fringe = [1, 2, 1, 1, 2, 1, 2, 1]
        for i, d in enumerate(fringe):
            c.rect(X + 5 + i, Y + 5, X + 5 + i, Y + 5 + d - 1, 'hair')
        c.rect(X + 13, Y + 5, X + 13, Y + 7, 'hair')
        if style == 'long':
            c.rect(X - 1, Y + 7, X + 2, Y + 17, 'hair')
        if style == 'side':
            c.rows(X + 13, Y + 6, [(0, 1), (0, 2), (0, 2), (1, 2), (1, 2), (1, 2)], 'hair')
        if style == 'pony':
            c.rows(X - 2, Y + 6, [(1, 2), (0, 2), (0, 2), (1, 2)], 'hair')
        for x in (X + 4, X + 5, X + 9):
            c.px(x, Y + 2, 'hair', 'light')
        eye(c, X + 6, Y + 7, eyes, 0)
        eye(c, X + 10, Y + 7, eyes, 1)
        c.px(X + 12, Y + 10, 'blush'); c.px(X + 5, Y + 10, 'blush')
        c.px(X + 10, Y + 11, 'mouth')
    elif ang == 90:
        c.rect(X, Y + 5, X + 13, Y + 5, 'hair')
        c.rect(X, Y + 5, X + 6, Y + 11, 'hair')
        c.rect(X + 1, Y + 12, X + 5, Y + 12, 'hair')
        c.rect(X + 7, Y + 5, X + 7, Y + 8, 'hair')
        for i, d in enumerate([2, 1, 2, 2, 1, 1]):
            c.rect(X + 8 + i, Y + 5, X + 8 + i, Y + 5 + d - 1, 'hair')
        c.px(X + 6, Y + 9, 'skin'); c.px(X + 6, Y + 10, 'skin', 'shade')   # 귀
        if style == 'long':
            c.rect(X, Y + 8, X + 4, Y + 17, 'hair')
        if style == 'pony':
            c.rows(X - 2, Y + 6, [(1, 2), (0, 2), (0, 2), (0, 2), (1, 2), (1, 1)], 'hair')
        if style == 'side':
            c.rows(X + 1, Y + 11, [(1, 4), (1, 4), (2, 4), (2, 3)], 'hair')
        for x in (X + 4, X + 5, X + 6):
            c.px(x, Y + 2, 'hair', 'light')
        eye(c, X + 10, Y + 7, eyes, 1)
        c.px(X + 11, Y + 10, 'blush')
        c.px(X + 12, Y + 11, 'mouth')
    else:  # 135, 180: 뒤통수
        c.rect(X, Y + 5, X + 13, Y + 11, 'hair')
        c.rect(X + 1, Y + 12, X + 12, Y + 12, 'hair')
        if ang == 135:
            c.rect(X + 11, Y + 8, X + 12, Y + 11, 'skin')
            c.px(X + 13, Y + 8, 'hair')
            c.rect(X + 13, Y + 9, X + 13, Y + 10, 'skin')
        if style == 'long':
            c.rect(X, Y + 12, X + 13, Y + 18, 'hair')
            for i, x in enumerate(range(X + 1, X + 13)):
                if i % 3 != 2:
                    c.px(x, Y + 19, 'hair')
            for x, y0, y1 in ((X + 4, Y + 11, Y + 16), (X + 9, Y + 9, Y + 14)):   # 머리결 (길이 다르게)
                c.rect(x, y0, x, y1, 'hair', 'shade')
        if style == 'pony':
            c.rows(X + 5, Y + 11, [(0, 3), (0, 3), (1, 2), (1, 2), (1, 1)], 'hair')
        if style == 'side':
            c.rows(X - 2 if ang == 180 else X + 12, Y + 7, [(0, 2), (0, 2), (0, 2), (0, 2), (1, 2), (1, 1)], 'hair')
        # 가마·결
        c.px(X + 7, Y + 3, 'hair', 'shade')
        for x, y0 in ((X + 3, Y + 10), (X + 6, Y + 9), (X + 10, Y + 10)):   # 머리결: 아래 끝에 짧은 선
            c.rect(x, y0, x, Y + 12, 'hair', 'shade')
        for x in (X + 3, X + 4, X + 9, X + 10):
            c.px(x, Y + 2, 'hair', 'light')
    # 뾰족머리
    if style == 'spiky' and not hat:
        for sx, sy in ((1, -2), (4, -3), (7, -3), (10, -3), (12, -1)):
            c.rect(X + sx, Y + sy + 1, X + sx, Y + 1, 'hair')
            c.px(X + sx + (1 if ang <= 90 else 0), Y + sy + 2, 'hair')
    # 모자
    if hat == 'wizard' or hat == 'witch':
        band = 'accent'
        c.rows(X - 2, Y + 3, [(0, 17), (1, 16)], 'hat')
        c.rows(X + 2, Y - 3, [(4, 5), (3, 6), (2, 7), (1, 8), (1, 9), (0, 9)], 'hat')
        tipx = X + (7 if ang >= 90 else 6) + (2 if hat == 'witch' else 0)
        c.px(tipx, Y - 4, 'hat'); c.px(tipx + 1, Y - 5, 'hat')
        c.rect(X + 2, Y + 2, X + 11, Y + 2, band)
    elif hat == 'helm':
        c.rows(X - 1, Y - 1, [(4, 11), (2, 13), (1, 14), (0, 15), (0, 15), (0, 15), (0, 15)], 'metal')
        if ang <= 45:
            c.rect(X + 7 + (1 if ang == 45 else 0), Y - 1, X + 7 + (1 if ang == 45 else 0), Y + 5, 'trim')
        else:
            c.rect(X + 6, Y - 1, X + 6, Y + 5, 'trim')
        if ang >= 135:
            c.rect(X - 1, Y + 6, X + 14, Y + 11, 'metal')
        else:
            c.rect(X - 1, Y + 6, X + (0 if ang == 0 else 5), Y + 11, 'metal')
            if ang == 0:
                c.rect(X + 14, Y + 6, X + 14, Y + 11, 'metal')
    elif hat == 'halo':
        c.rows(X + 2, Y - 3, [(2, 7), None, (2, 7)], 'halo')
        c.px(X + 3, Y - 2, 'halo'); c.px(X + 10, Y - 2, 'halo')


def draw_body(c, h, ang, ox, oy, p):
    wear = h['wear']
    arm = p['arm']
    step = p['step']
    by = 17 + oy
    robe = wear in ('robe', 'dress')
    # 다리 (발은 y 28에 고정, 몸이 뜨면 다리가 길어짐)
    if ang in (0, 180, 45, 135):
        lx, rx = (12, 17) if ang in (0, 180) else (13, 17)
        ll = -1 if step == -1 else 0
        rl = -1 if step == 1 else 0
        for x0, lift in ((lx, ll), (rx, rl)):
            c.rect(x0 + ox // 2, by + 6, x0 + 2 + ox // 2, 26 + lift, 'pants')
            c.rect(x0 + ox // 2, 27 + lift, x0 + 2 + ox // 2, 28 + lift, 'boots')
            if ang in (0, 45):
                c.px(x0 + 2 + ox // 2 + (1 if ang == 45 else 0), 28 + lift, 'boots')
    else:  # 90 측면: 보폭
        for k, (x0, d) in enumerate(((14, -step), (16, step))):
            xx = x0 + d * 2 + ox // 2
            c.rect(xx, by + 6, xx + 2, 26, 'pants' if k else 'pants')
            c.rect(xx, 27, xx + 3, 28, 'boots')
    # 망토 (몸 뒤, 뒤에서 보면 위)
    # 몸통
    if ang in (0, 180):
        x0, x1 = 11, 20
    elif ang == 90:
        x0, x1 = 13, 19
    else:
        x0, x1 = 12, 20
    x0 += ox
    x1 += ox
    c.rect(x0, by, x1, by + 5, 'outfit')
    if robe:
        c.rect(x0 - 1, by + 6, x1 + 1, by + 8 + (1 if wear == 'robe' else 0), 'outfit')
        c.rect(x0, by + 5, x1, by + 5, 'outfit')
    # 옷 장식
    if ang in (0, 45):
        cx = (x0 + x1) // 2 + (1 if ang == 45 else 0)
        if wear == 'tunic':
            c.rect(cx - 1, by, cx + 1, by, 'accent'); c.px(cx, by + 1, 'accent')
            c.rect(x0, by + 5, x1, by + 5, 'trim' if h['weapon'] != 'sword' else 'accent')
            c.rect(x0, by + 5, x1, by + 5, 'wood' if h['weapon'] == 'sword' else 'wood')
            c.px(cx, by + 5, 'gold')
        elif wear == 'robe':
            c.rect(cx, by, cx, by + 9, 'trim'); c.rect(cx - 2, by + 3, cx + 2, by + 3, 'trim')
        elif wear == 'dress':
            c.rect(cx - 2, by, cx + 2, by, 'accent'); c.rect(cx - 1, by + 1, cx + 1, by + 1, 'accent')
            c.rect(x0 - 1, by + 8, x1 + 1, by + 8, 'accent')
        elif wear == 'armor':
            c.rect(x0 + 1, by + 1, x1 - 1, by + 3, 'metal' if h['hat'] == 'helm' else 'outfit') if h.get('hat') == 'helm' else None
            c.rect(x0, by + 5, x1, by + 5, 'trim')
            c.rect(x0 + 1, by, x0 + 2, by, 'metal'); c.rect(x1 - 2, by, x1 - 1, by, 'metal')
    elif ang == 90:
        if wear == 'tunic':
            c.rect(x0, by + 5, x1, by + 5, 'wood'); c.px(x1 - 1, by, 'accent')
        elif wear == 'robe':
            c.rect(x1 - 1, by, x1 - 1, by + 8, 'trim')
        elif wear == 'dress':
            c.rect(x1 - 2, by, x1, by, 'accent'); c.rect(x0 - 1, by + 8, x1 + 1, by + 8, 'accent')
        elif wear == 'armor':
            c.rect(x0, by + 5, x1, by + 5, 'trim')
    else:
        if wear in ('tunic', 'armor'):
            c.rect(x0, by + 5, x1, by + 5, 'wood' if wear == 'tunic' else 'trim')
        if wear == 'dress':
            c.rect(x0 - 1, by + 8, x1 + 1, by + 8, 'accent')
    # 망토: 뒤에서 보면 몸 위를 덮음
    if h.get('cape') and ang >= 135:
        c.rect(x0 - 1, by, x1 + 1, by + 7, 'cape')
        c.rect(x0, by + 8, x1, by + 8, 'cape')
    # 팔
    hand = None
    if ang in (0, 180):
        for k, ax in enumerate((x0 - 2, x1 + 1)):
            sw = arm if k == 0 else -arm
            c.rect(ax, by, ax + 1, by + 3 + min(0, sw), 'outfit')
            c.rect(ax, by + 4 + min(0, sw), ax + 1, by + 5 + min(0, sw), 'skin')
        hand = (x1 + 1, by + 4) if ang == 0 else (x0 - 2, by + 4)
    elif ang == 90:
        sw = arm
        c.rect(x0 + 2 + sw, by, x0 + 3 + sw, by + 3, 'outfit')
        c.rect(x0 + 2 + sw, by + 4, x0 + 3 + sw, by + 5, 'skin')
        hand = (x0 + 3 + sw, by + 4)
    else:
        c.rect(x0 - 1, by + 1, x0, by + 3, 'outfit'); c.rect(x0 - 1, by + 4, x0, by + 4, 'skin')
        c.rect(x1 + 1, by, x1 + 2, by + 3 + min(0, arm), 'outfit')
        c.rect(x1 + 1, by + 4 + min(0, arm), x1 + 2, by + 5 + min(0, arm), 'skin')
        hand = (x1 + 2, by + 4)
    return hand


def draw_cape_back(c, h, ang, ox, oy):
    if not h.get('cape') or ang >= 135:
        return
    by = 17 + oy
    if ang == 0:
        c.rect(10 + ox, by, 21 + ox, by + 8, 'cape')
    elif ang == 90:
        c.rows(10 + ox, by, [(1, 4), (0, 4), (0, 4), (-1, 4), (-1, 3), (-2, 3), (-2, 3), (-2, 2), (-1, 1)], 'cape')
    else:
        c.rect(10 + ox, by, 15 + ox, by + 8, 'cape')


# 무기: 손에서 각도(화면, 0 오른쪽 · 90 아래 · -90 위) 방향으로
def wpn_angle(ang, kind):
    strike = {0: 45, 45: 30, 90: 0, 135: -30, 180: -45}[ang]
    return {'rest': -80, 'back': -140, 'smear': strike, 'strike': strike, 'mid': -30,
            'raise': -90, 'drop': -55}[kind]


def draw_weapon(c, h, ang, hand, p):
    import math
    w = h['weapon']
    kind = p['wpn']
    hx, hy = hand
    a = math.radians(wpn_angle(ang, kind))
    ux, uy = math.cos(a), math.sin(a)

    def seg(d0, d1, mat, tone=None, width=1):
        for i in range(d0, d1 + 1):
            x, y = hx + ux * i, hy + uy * i
            c.px(x, y, mat, tone)
            if width > 1:
                c.px(x - uy, y + ux, mat, tone)

    def arc(r, frm, to, mat):
        steps = 24
        for i in range(steps + 1):
            t = math.radians(frm + (to - frm) * i / steps)
            c.px(hx + math.cos(t) * r, hy + math.sin(t) * r, mat)

    if kind == 'smear':
        to = wpn_angle(ang, 'strike')
        frm = (wpn_angle(ang, 'back') + to) / 2
        rr = {'sword': 10, 'spear': 11, 'staff': 7, 'star': 7, 'ice': 6, 'fan': 5, 'bow': 0, 'shield': 0}[w]
        for r in range(max(1, rr - 1), rr + 1):
            arc(r, frm, to, 'smear')
    if w == 'sword':
        seg(-1, 0, 'wood')
        # 가로날밑
        gx, gy = hx + ux * 1, hy + uy * 1
        c.px(gx - uy, gy + ux, 'gold'); c.px(gx + uy, gy - ux, 'gold'); c.px(gx, gy, 'gold')
        seg(2, 10, 'metal')
        seg(2, 9, 'metal', 'light')
        seg(10, 10, 'metal', 'shade')
    elif w == 'spear':
        seg(-4, 8, 'wood')
        seg(9, 11, 'metal', 'light')
        c.px(hx + ux * 9 - uy, hy + uy * 9 + ux, 'metal')
        c.px(hx + ux * 9 + uy, hy + uy * 9 - ux, 'metal')
        c.px(hx + ux * 7, hy + uy * 7, 'trim')
    elif w in ('staff', 'star', 'ice'):
        seg(-3, 7, 'wood' if w != 'star' else 'gold')
        tx, ty = hx + ux * 9, hy + uy * 9
        if w == 'staff':
            c.rect(tx - 1, ty - 1, tx + 1, ty + 1, 'trim'); c.px(tx - 1, ty - 1, 'trim', 'light')
        elif w == 'ice':
            c.px(tx, ty - 2, 'accent', 'light'); c.rect(tx - 1, ty - 1, tx + 1, ty + 1, 'accent'); c.px(tx, ty + 2, 'accent')
        else:
            c.rect(tx - 2, ty, tx + 2, ty, 'gold'); c.rect(tx, ty - 2, tx, ty + 2, 'gold'); c.px(tx, ty, 'white')
    elif w == 'fan':
        fx, fy = hx + ux * 2, hy + uy * 2
        for i in range(-2, 3):
            t = a + i * 0.35
            for r in range(1, 5):
                c.px(fx + math.cos(t) * r, fy + math.sin(t) * r, 'accent' if r < 4 else 'trim')
        c.px(hx, hy, 'wood')
    elif w == 'bow':
        drawn = kind in ('smear', 'strike')
        aa = math.radians(wpn_angle(ang, 'strike')) if drawn or kind == 'back' else math.radians(-10)
        bx, by = math.cos(aa), math.sin(aa)
        # 활대: 손을 가운데로 한 반원 (바라보는 쪽으로 볼록)
        px_, py_ = -by, bx
        for i in range(-6, 7):
            bend = 2 - abs(i) * 2 / 6
            c.px(hx + px_ * i + bx * bend, hy + py_ * i + by * bend, 'wood')
        # 시위
        pull = 3 if kind in ('back', 'smear') else 0
        for i in range(-6, 7):
            k = 1 - abs(i) / 6
            c.px(hx + px_ * i - bx * pull * k, hy + py_ * i - by * pull * k, 'string')
        if kind in ('back', 'smear'):
            for r in range(-3, 6):
                c.px(hx + bx * r, hy + by * r, 'wood' if r < 4 else 'metal')
    elif w == 'shield':
        off = 2 if kind in ('smear', 'strike') else 0
        fxv, fyv = facing_vec(ang)
        sx = hx + round(fxv * off) - 2
        sy = hy + round(fyv * off) - 5
        if ang == 90:
            c.rows(sx + 2, sy, [(0, 1), (0, 2), (0, 2), (0, 2), (0, 2), (0, 2), (0, 2), (0, 1)], 'gold')
            c.rect(sx + 3, sy + 1, sx + 3, sy + 6, 'trim', 'light')
        elif ang < 135:
            c.rows(sx, sy, [(1, 4), (0, 5), (0, 5), (0, 5), (0, 5), (0, 5), (0, 5), (1, 4), (2, 3)], 'gold')
            c.rect(sx + 2, sy + 1, sx + 3, sy + 6, 'metal')
            c.rect(sx + 2, sy + 2, sx + 2, sy + 5, 'metal', 'light')
        else:
            c.rows(sx, sy, [(1, 4), (0, 5), (0, 5), (0, 5), (0, 5), (0, 5), (1, 4)], 'wood')
            c.rect(sx + 2, sy + 2, sx + 3, sy + 4, 'metal')
        # 칼 (방패 반대 손에 짧은 칼은 없음: 방패로 밀침)
    # 손을 무기 위에 다시
    c.px(hx, hy, 'skin')


def draw_fx(c, h, hand, p, ang):
    import math
    if not p['fx']:
        return
    hx, hy = hand
    a = math.radians(wpn_angle(ang, p['wpn']))
    tx, ty = hx + math.cos(a) * 9, hy + math.sin(a) * 9
    if p['fx'] == 'charge0':
        for dx, dy in ((-3, 0), (3, 0), (0, -3), (0, 3)):
            c.px(tx + dx, ty + dy, 'fx2')
    elif p['fx'] == 'charge1':
        for dx, dy in ((-2, -2), (2, -2), (-2, 2), (2, 2), (-4, 0), (4, 0), (0, -4)):
            c.px(tx + dx, ty + dy, 'fx')
        c.px(tx, ty, 'fx')
    elif p['fx'] == 'burst':
        for i in range(8):
            t = i * math.pi / 4
            for r in (3, 4, 5):
                if (i + r) % 2 == 0:
                    c.px(tx + math.cos(t) * r, ty + math.sin(t) * r, 'fx' if r < 5 else 'fx2')
    elif p['fx'] == 'fade':
        for dx, dy in ((-3, -1), (2, -3), (3, 2)):
            c.px(tx + dx, ty + dy, 'fx2')


def frame(h, ang, anim, f):
    p = pose(anim, f)
    c = Cell()
    lx, ly = lean_xy(ang, p['lean'])
    ox, oy = lx, p['bob'] + ly
    # 뒤로 기울어 맞는 칸: 바라보는 반대쪽으로
    behind = ang >= 135
    # 무기 손 위치는 몸을 그릴 때 정해지므로 임시 칸에 먼저 몸을 그려 손 위치를 얻음
    tmp = Cell()
    hand = draw_body(tmp, h, ang, ox, oy, p)
    if h['weapon'] == 'shield' and ang in (0, 45):
        hand = (hand[0] - 1, hand[1])
    draw_cape_back(c, h, ang, ox, oy)
    if behind or (ang == 90 and p['wpn'] in ('rest', 'drop') and h['weapon'] not in ('shield',)):
        draw_weapon(c, h, ang, hand, p)
    if h['style'] == 'long' and ang <= 90:
        pass
    draw_body(c, h, ang, ox, oy, p)
    draw_head(c, h, ang, ox, oy, p['eyes'])
    if not (behind or (ang == 90 and p['wpn'] in ('rest', 'drop') and h['weapon'] not in ('shield',))):
        draw_weapon(c, h, ang, hand, p)
    draw_fx(c, h, hand, p, ang)
    return c


ANIMS = [('walk', 4), ('idle', 4), ('attack', 4), ('skill', 4), ('hit', 2)]


def sheet(hid):
    h = dict(HEROES[hid])
    h.setdefault('hat', None)
    if 'cape' in h:
        pass
    out = Image.new('RGBA', (COLS * N, 8 * N), (0, 0, 0, 0))
    cache = {}
    for ang in (0, 45, 90, 135, 180):
        col = 0
        imgs = []
        for anim, n in ANIMS:
            for f in range(n):
                imgs.append(render(frame(h, ang, anim, f), h))
        cache[ang] = imgs
    for row, d in enumerate(DIRS):
        if d in ANGLE:
            imgs = cache[ANGLE[d]]
        else:
            src = {'down_left': 45, 'left': 90, 'up_left': 135}[d]
            imgs = [im.transpose(Image.FLIP_LEFT_RIGHT) for im in cache[src]]
        for col, im in enumerate(imgs):
            out.paste(im, (col * N, row * N))
    return out.resize((COLS * N * S, 8 * N * S), Image.NEAREST)


def main():
    ids = sys.argv[1:] or list(HEROES)
    os.makedirs(os.path.join(ROOT, 'art', 'heroes'), exist_ok=True)
    for hid in ids:
        im = sheet(hid)
        path = os.path.join(ROOT, 'art', 'heroes', f'{hid}.png')
        # 색 수가 적어서 팔레트 PNG로 저장 (손실 없음, 파일 작음)
        colors = im.getcolors(256)
        if colors is not None:
            im.quantize(colors=len(colors), method=Image.FASTOCTREE, dither=Image.NONE).save(path, optimize=True)
            check = Image.open(path).convert('RGBA')
            if check.tobytes() != im.tobytes():
                im.save(path, optimize=True)
        else:
            im.save(path, optimize=True)
        print(hid, path, os.path.getsize(path) // 1024, 'KB', (len(colors) if colors else '>256'), 'colors')


if __name__ == '__main__':
    main()
