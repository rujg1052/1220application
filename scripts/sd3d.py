#!/usr/bin/env python3
"""전투 도트를 '간단한 3D 인형 → 도트'로 그리는 방식 (시안)

몸(관절·팔다리)·머리·머리카락·옷·무기를 거리함수(SDF) 도형으로 세우고, 바라보는 방향으로 실제로 돌려서
한 칸 96×96 도트로 찍습니다. 명암은 빛 방향으로 5단 + 반대쪽 림라이트, 외곽선은 바깥쪽만(색 외곽선),
얼굴(눈·입)은 머리 위치를 화면에 옮겨 도트로 직접 찍습니다.

사용: python3 scripts/sd3d.py [c01 ...]  (numpy, Pillow 필요) → art/heroes/<id>.png
"""
import math
import os
import sys

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CELL = 96
COLS = 18
DIRS = ['down', 'down_left', 'left', 'up_left', 'up', 'up_right', 'right', 'down_right']
THETA = {'down': 0, 'down_left': -45, 'left': -90, 'up_left': -135, 'up': 180, 'up_right': 135, 'right': 90, 'down_right': 45}
TILT = math.radians(22)
CX, CY = 48, 88
FWD = np.array([0, -math.sin(TILT), -math.cos(TILT)])
UPC = np.array([0, math.cos(TILT), -math.sin(TILT)])
RIGHT = np.array([1.0, 0, 0])
LIGHT = np.array([-0.72, 0.62, 0.32]); LIGHT /= np.linalg.norm(LIGHT)

HEROES = {
    'c01': dict(hair='#8a5a2b', eye='#7a4a22', outfit='#3566d0', accent='#efe6cc', trim='#d9a93a', pants='#5a3a24', boots='#4a2e1c',
                style='bob', wear='tunic', weapon='sword'),
    'c02': dict(hair='#e8b64a', eye='#2f8f4a', outfit='#3f9a48', accent='#7a4e22', trim='#d9c27a', pants='#5a4030', boots='#4a2e1c',
                style='pony', wear='tunic', weapon='bow'),
    'c03': dict(hair='#6a52c4', eye='#8a5ae0', outfit='#6e44c8', accent='#f4c430', trim='#f4c430', pants='#3e2a70', boots='#4a2e1c',
                style='bob', wear='robe', hat='wizard', weapon='staff'),
    'c04': dict(hair='#35333c', eye='#4a5a80', outfit='#8d929c', accent='#d9a93a', trim='#d9a93a', pants='#5a5560', boots='#4a2e1c',
                style='short', wear='armor', hat='helm', weapon='shield'),
    'c05': dict(hair='#79d3bf', eye='#1f8a7a', outfit='#2a9d8f', accent='#f7f7f2', trim='#f7f7f2', pants='#1f6b62', boots='#2e3a40',
                style='side', wear='dress', weapon='fan'),
    'c06': dict(hair='#d6eaff', eye='#3d7bd8', outfit='#3558b8', accent='#a8e6ff', trim='#a8e6ff', pants='#27407a', boots='#2e3a5a',
                style='long', wear='dress', hat='witch', weapon='ice'),
    'c07': dict(hair='#cc3a2c', eye='#e0801e', outfit='#34343f', accent='#e87e22', trim='#e87e22', pants='#26262e', boots='#3a1e1e',
                style='spiky', wear='armor', cape='#a8282b', weapon='spear'),
    'c08': dict(hair='#f6df8a', eye='#c98f2a', outfit='#f7f6ff', accent='#f1c40f', trim='#f1c40f', pants='#d8d4ea', boots='#c9a36a',
                style='long', wear='robe', hat='halo', weapon='star'),
}
COMMON = dict(skin='#f7d2b4', metal='#d4dbe6', wood='#8b5a2b', gold='#e6b545', white='#f4f1ea', string='#efe8d0', halo='#ffe27a')


# ---------------- 색 ----------------
def rgb(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def hsv(c):
    import colorsys
    return colorsys.rgb_to_hsv(*(c / 255))


def from_hsv(h, s, v):
    import colorsys
    return np.array(colorsys.hsv_to_rgb(h % 1, min(1, max(0, s)), min(1, max(0, v)))) * 255


def shift(c, toward, amt, ds, dv):
    h, s, v = hsv(c)
    d = ((toward - h + 0.5) % 1) - 0.5
    if s < 0.12:
        d = 0
    return from_hsv(h + d * amt, s + ds, v + dv)


def ramp(hexc):
    c = rgb(hexc)
    h, s, v = hsv(c)
    grey = s < 0.12
    tones = [
        shift(c, 0.72, 0.22, 0.12, -0.42),   # 0 가장 어두움
        shift(c, 0.72, 0.13, 0.08, -0.22),   # 1 그늘
        c,                                   # 2 기본
        shift(c, 0.13, 0.08, -0.06, 0.1),    # 3 밝음
        shift(c, 0.13, 0.14, -0.16, 0.2),    # 4 가장 밝음
    ]
    if grey:
        tones[0] = tones[0] * 0.85 + np.array([60, 60, 110]) * 0.15
        tones[1] = tones[1] * 0.85 + np.array([90, 90, 140]) * 0.15
    tones[4] = tones[4] * 0.85 + np.array([255, 250, 230]) * 0.15
    return [np.clip(t, 0, 255) for t in tones]


# ---------------- 거리함수 ----------------
def v3(x, y, z):
    return np.array([x, y, z], float)


def rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])


def sd_sphere(P, c, r):
    return np.linalg.norm(P - c, axis=1) - r


def sd_ellipsoid(P, c, rad, R=None):
    q = P - c
    if R is not None:
        q = q @ R  # 로컬로 (R의 열이 로컬 축)
    k0 = np.linalg.norm(q / rad, axis=1)
    k1 = np.linalg.norm(q / (rad * rad), axis=1)
    return k0 * (k0 - 1) / np.maximum(k1, 1e-6)


def sd_cone(P, a, b, r1, r2):
    """둥근 원뿔 (iq sdRoundCone, 두 점)"""
    ba = b - a
    l2 = ba @ ba
    rr = r1 - r2
    a2 = l2 - rr * rr
    il2 = 1.0 / l2
    pa = P - a
    y = pa @ ba
    z = y - l2
    xv = pa * l2 - np.outer(y, ba)
    x2 = np.einsum('ij,ij->i', xv, xv)
    y2 = y * y * l2
    z2 = z * z * l2
    k = np.sign(rr) * rr * rr * x2
    out = np.empty(len(P))
    m1 = np.sign(z) * a2 * z2 > k
    m2 = np.sign(y) * a2 * y2 < k
    out[:] = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - r1
    out[m1] = np.sqrt(x2[m1] + z2[m1]) * il2 - r2
    out[m2 & ~m1] = np.sqrt(x2[m2 & ~m1] + y2[m2 & ~m1]) * il2 - r1
    return out


def sd_box(P, c, half, R=None, r=0.0):
    q = P - c
    if R is not None:
        q = q @ R
    q = np.abs(q) - (half - r)
    return np.linalg.norm(np.maximum(q, 0), axis=1) + np.minimum(q.max(axis=1), 0) - r


def sd_torus(P, c, R_, r, Rm=None):
    q = P - c
    if Rm is not None:
        q = q @ Rm
    qx = np.sqrt(q[:, 0] ** 2 + q[:, 2] ** 2) - R_
    return np.sqrt(qx ** 2 + q[:, 1] ** 2) - r


def smin(a, b, k):
    h = np.clip(0.5 + 0.5 * (b - a) / k, 0, 1)
    return b * (1 - h) + a * h - k * h * (1 - h)


# ---------------- 자세 ----------------
def pose(anim, f):
    """관절 각도(도). 바라보는 쪽이 +z. 왼손(+x)에 무기"""
    P = dict(bob=0.0, sway=0.0, lean=0.0, twist=0.0, head=(0, 0),
             lp=0.0, lk=4.0, rp=0.0, rk=4.0, lout=0.0, rout=0.0,
             ap=(0.0, 0.0), aa=(8.0, 8.0), ab=(12.0, 12.0),   # 팔: 앞뒤, 벌림, 팔꿈치 (오른팔, 왼팔)
             wpn='rest', eyes='open', fx=None, breathe=0.0)
    if anim == 'walk':
        # 딛기(다리 벌어짐) · 지나기(한 다리로 서고 다른 다리 접어서 지나감)
        P.update([
            dict(lp=26, lk=6, rp=-22, rk=14, ap=(24, -20), bob=-1.5, twist=6),
            dict(lp=2, lk=2, rp=14, rk=48, ap=(8, -6), bob=0.5, twist=2),
            dict(lp=-22, lk=14, rp=26, rk=6, ap=(-20, 24), bob=-1.5, twist=-6),
            dict(lp=14, lk=48, rp=2, rk=2, ap=(-6, 8), bob=0.5, twist=-2),
        ][f])
        P['lean'] = 5
    elif anim == 'idle':
        # 오른 다리에 무게, 왼 무릎 살짝 굽힘 · 숨쉬기
        P.update(dict(sway=-1.5, lp=8, lk=14, lout=6, rp=-2, rk=2, rout=3, ap=(4, 6), aa=(10, 12)))
        P['breathe'] = [0, 0.6, 1.0, 0.4][f]
        P['bob'] = -[0, 0.3, 0.6, 0.3][f]
        P['eyes'] = 'blink' if f == 3 else 'open'
        P['head'] = (0.6, 0)
    elif anim == 'attack':
        P.update([
            dict(lean=-6, twist=-24, ap=(10, 150), aa=(10, 30), ab=(20, 30), wpn='back', lp=-10, rp=16, rk=10, bob=-1),
            dict(lean=10, twist=22, ap=(-10, 70), aa=(10, 20), ab=(20, 10), wpn='smear', lp=18, lk=10, rp=-14, rk=12, bob=-2),
            dict(lean=12, twist=26, ap=(-14, 40), aa=(12, 18), ab=(20, 6), wpn='strike', lp=22, lk=12, rp=-16, rk=14, bob=-2.5),
            dict(lean=4, twist=8, ap=(0, 20), aa=(10, 14), ab=(16, 20), wpn='mid', lp=8, lk=8, rp=-4, rk=6, bob=-1),
        ][f])
    elif anim == 'skill':
        P.update([
            dict(bob=-3, lean=8, lp=10, lk=30, rp=10, rk=30, ap=(20, 20), ab=(40, 40), wpn='low', fx='charge0'),
            dict(bob=1.5, lean=-4, ap=(-10, 175), aa=(30, 10), ab=(10, 10), wpn='raise', fx='charge1', eyes='shut', lp=-6, rp=4, rk=10),
            dict(bob=0, lean=8, twist=10, ap=(-10, 90), aa=(30, 10), ab=(10, 4), wpn='strike', fx='burst', lp=16, lk=10, rp=-10, rk=10),
            dict(bob=-1, ap=(4, 30), wpn='mid', fx='fade', lp=4, lk=8, rp=-2, rk=6),
        ][f])
    elif anim == 'hit':
        P.update([
            dict(lean=-16, bob=-1, ap=(30, 30), aa=(30, 30), ab=(50, 50), eyes='hurt', wpn='drop', lp=-14, lk=18, rp=10, rk=4, head=(0, -1)),
            dict(lean=-8, bob=-1, ap=(14, 14), aa=(16, 16), ab=(30, 30), eyes='hurt', wpn='rest', lp=-6, lk=10, rp=6, rk=4),
        ][f])
    return P


def skeleton(P):
    d = math.radians
    pelvis = v3(P['sway'], 35 + P['bob'], 0)
    Rt = rot_y(d(P['twist'])) @ rot_x(-d(P['lean']))
    waist = pelvis + Rt @ v3(0, 6, 0)
    chest = pelvis + Rt @ v3(0, 15 + P['breathe'] * 0.5, 0.5)
    neck = pelvis + Rt @ v3(0, 22 + P['breathe'] * 0.6, 0)
    head = neck + Rt @ v3(P['head'][0], 11.2 + P['head'][1], 0.8)
    sh = [pelvis + Rt @ v3(s * 8.2, 19.5 + P['breathe'] * 0.6, -0.3) for s in (-1, 1)]

    def leg(side, p, k, out):
        hip = pelvis + v3(side * 4.2, 0, 0)
        a = d(p)
        o = d(out) * side
        d1 = np.array([math.sin(o), -math.cos(a) * math.cos(o), math.sin(a)])
        knee = hip + 15.5 * d1
        b = a - d(k)
        d2 = np.array([math.sin(o) * 0.5, -math.cos(b), math.sin(b)])
        ankle = knee + 15.0 * d2
        toe = ankle + v3(side * 0.6, -1.6, 4.6)
        return hip, knee, ankle, toe

    def arm(side, pitch, abd, bend):
        s = sh[0 if side < 0 else 1]
        a = d(pitch)
        o = d(abd) * side
        u = Rt @ np.array([math.sin(o), -math.cos(a) * math.cos(o), math.sin(a) * math.cos(o)])
        elbow = s + 10.5 * u
        b = a + d(bend)
        f = Rt @ np.array([math.sin(o) * 0.6, -math.cos(b), math.sin(b)])
        f /= np.linalg.norm(f)
        hand = elbow + 9.5 * f
        return s, elbow, hand, f

    L = leg(1, P['lp'], P['lk'], P['lout'])
    R = leg(-1, P['rp'], P['rk'], P['rout'])
    AR = arm(-1, P['ap'][0], P['aa'][0], P['ab'][0])
    AL = arm(1, P['ap'][1], P['aa'][1], P['ab'][1])
    return dict(pelvis=pelvis, waist=waist, chest=chest, neck=neck, head=head, Rt=Rt, legL=L, legR=R, armL=AL, armR=AR)


# ---------------- 인형 만들기: (거리함수, 재질) 목록 ----------------
def weapon_dir(h, P, sk):
    """무기 방향(로컬). 자세마다"""
    w = P['wpn']
    Rt = sk['Rt']
    table = {
        'rest': v3(0.15, 1, 0.35), 'back': v3(-0.3, 0.6, -0.9), 'smear': v3(-0.2, 0.2, 1), 'strike': v3(-0.35, -0.35, 1),
        'mid': v3(0.2, 0.5, 0.8), 'raise': v3(0.05, 1, 0.1), 'low': v3(0.4, -0.2, 0.9), 'drop': v3(0.7, 0.3, -0.2),
    }
    v = table[w]
    if h['weapon'] in ('staff', 'ice', 'star', 'spear') and w == 'rest':
        v = v3(0.05, 1, 0.08)
    v = Rt @ v
    return v / np.linalg.norm(v)


def build(h, P):
    sk = skeleton(P)
    prims = []  # (fn, mat, group)  group: 같은 그룹은 부드럽게 붙임

    def add(fn, mat, group=None):
        prims.append((fn, mat, group))

    Rt = sk['Rt']
    head = sk['head']
    robe = h['wear'] in ('robe', 'dress')
    # 다리
    for side, (hip, knee, ankle, toe) in ((1, sk['legL']), (-1, sk['legR'])):
        add(lambda Q, a=hip, b=knee: sd_cone(Q, a, b, 3.8, 3.0), 'pants', 'leg%d' % side)
        add(lambda Q, a=knee, b=ankle: sd_cone(Q, a, b, 3.0, 2.3), 'pants', 'leg%d' % side)
        bt = knee + (ankle - knee) * 0.45
        add(lambda Q, a=bt, b=ankle: sd_cone(Q, a, b, 3.2, 2.7), 'boots', 'boot%d' % side)
        add(lambda Q, a=ankle, b=toe: sd_cone(Q, a, b, 2.6, 2.1), 'boots', 'boot%d' % side)
    # 몸통
    pel, waist, chest, neck = sk['pelvis'], sk['waist'], sk['chest'], sk['neck']
    add(lambda Q: sd_ellipsoid(Q, pel + v3(0, 1.5, 0), v3(6.6, 4.6, 4.6), Rt), 'pants', 'body')
    add(lambda Q: sd_ellipsoid(Q, waist, v3(6.0, 5.0, 4.3), Rt), 'outfit', 'body')
    add(lambda Q: sd_ellipsoid(Q, chest, v3(8.0, 6.6, 5.0), Rt), 'outfit', 'body')
    add(lambda Q: sd_cone(Q, chest, neck + Rt @ v3(0, 2, 0), 2.6, 2.2), 'skin', 'neck')
    # 옷
    if h['wear'] == 'tunic':
        hem = pel + Rt @ v3(0, -7, 0.3)
        hem = pel + Rt @ v3(0, -5.5, 0.3)
        add(lambda Q: sd_cone(Q, waist + Rt @ v3(0, 1, 0), hem, 6.2, 7.0), 'outfit', 'body')
        add(lambda Q: sd_torus(Q, hem + Rt @ v3(0, 0.6, 0), 6.6, 0.9, Rt), 'trim')
        add(lambda Q: sd_torus(Q, waist + Rt @ v3(0, -1.5, 0), 6.3, 1.1, Rt), 'wood')
        add(lambda Q: sd_box(Q, waist + Rt @ v3(0, -1.5, 6.4), v3(1.4, 1.4, 0.6), Rt), 'gold')
        add(lambda Q: sd_torus(Q, neck + Rt @ v3(0, -2.2, 0.6), 3.2, 1.0, Rt @ rot_x(-0.35)), 'accent')
    elif robe:
        long_ = h['wear'] == 'robe'
        hem = pel + Rt @ v3(0, -22 if long_ else -15, 0.5)
        top = chest + Rt @ v3(0, -2, 0)
        hem_y = hem[1] + 1.5
        low = hem + (hem - top) * 0.35   # 원뿔을 길게 늘인 뒤 밑단에서 잘라 평평한 밑단을 만듦

        def skirt(Q, top=top, low=low, hy=hem_y, r2=(12.5 if long_ else 11.5)):
            return np.maximum(sd_cone(Q, top, low, 6.8, r2 * 1.25), hy - Q[:, 1])
        add(skirt, 'outfit', 'body')
        hem = hem + v3(0, 1.5, 0)
        if long_:
            add(lambda Q: sd_box(Q, chest + Rt @ v3(0, -11, 7.9), v3(1.1, 12, 0.8), Rt @ rot_x(-0.3)), 'trim')
            add(lambda Q: sd_box(Q, chest + Rt @ v3(0, -2.5, 5.8), v3(4.2, 1.0, 0.8), Rt), 'trim')
        else:
            add(lambda Q: sd_torus(Q, hem + Rt @ v3(0, 0.6, 0), 12.6, 1.1, Rt), 'accent')
            add(lambda Q: sd_torus(Q, neck + Rt @ v3(0, -2.2, 0.6), 3.6, 1.2, Rt @ rot_x(-0.35)), 'accent')
    elif h['wear'] == 'armor':
        hem = pel + Rt @ v3(0, -6, 0.3)
        add(lambda Q: sd_cone(Q, waist, hem, 6.6, 8.0), 'outfit', 'body')
        add(lambda Q: sd_torus(Q, waist + Rt @ v3(0, -1.2, 0), 6.6, 1.2, Rt), 'trim')
        add(lambda Q: sd_ellipsoid(Q, chest + Rt @ v3(0, 0.5, 1.4), v3(7.4, 5.6, 4.6), Rt), 'metal' if h.get('hat') == 'helm' else 'outfit')
        for s in (-1, 1):
            sp = sk['armL'][0] if s > 0 else sk['armR'][0]
            add(lambda Q, c=sp: sd_ellipsoid(Q, c + v3(0, 1.2, 0), v3(3.8, 2.8, 3.6), Rt), 'metal')
    if h.get('cape'):
        cc = chest + Rt @ v3(0, -9, -6.5)

        def cape(Q, cc=cc):
            d = sd_ellipsoid(Q, cc, v3(10.5, 16, 3.2), Rt @ rot_x(0.18))
            d = np.maximum(d, -sd_ellipsoid(Q, cc + Rt @ v3(0, 0, 1.6), v3(9.3, 15, 2.6), Rt @ rot_x(0.18)))
            return np.maximum(d, Q[:, 1] - (chest[1] + 5))  # 위쪽은 어깨까지
        add(cape, 'cape')
    # 팔
    for side, (s, e, hnd, f) in ((-1, sk['armR']), (1, sk['armL'])):
        add(lambda Q, a=s, b=e: sd_cone(Q, a, b, 2.9, 2.4), 'outfit', 'arm%d' % side)
        add(lambda Q, a=e, b=hnd - f * 1.5: sd_cone(Q, a, b, 2.3, 2.0), 'outfit' if h['wear'] != 'tunic' else 'outfit', 'arm%d' % side)
        add(lambda Q, c=hnd: sd_sphere(Q, c, 2.5), 'skin', 'hand%d' % side)
    # 머리
    Hr = Rt @ rot_x(0)
    add(lambda Q: sd_ellipsoid(Q, head, v3(10.4, 10.6, 9.6), Hr), 'skin', 'head')
    hair_parts(h, head, Hr, add)
    hat_parts(h, head, Hr, add)
    weapon_parts(h, P, sk, add)
    return prims, sk


def hair_parts(h, head, R, add):
    st = h['style']
    L = lambda x, y, z: head + R @ v3(x, y, z)
    cap_c = L(0, 1.2, -0.8)
    cap_r = v3(11.6, 11.9, 11.2)
    cut_c = L(0, -10.0, 11.5)
    cut_h = v3(7.6 if st != 'short' else 8.2, 11.3, 9.5)

    def cap(Q):
        d = sd_ellipsoid(Q, cap_c, cap_r, R)
        d = np.maximum(d, -sd_box(Q, cut_c, cut_h, R))
        if st in ('spiky', 'short'):
            d = np.maximum(d, -sd_box(Q, L(0, -14, 0), v3(14, 10.5, 14), R))  # 옆·뒤 짧게
        return d

    if h.get('hat') != 'helm':
        add(cap, 'hair', 'hair')
    # 앞머리 (이마를 덮는 가닥)
    xs = [-6.5, -3.6, -0.8, 2.2, 5.0, 7.2]
    ln = [4.4, 5.6, 4.6, 5.8, 4.8, 3.8]
    for x, l in zip(xs, ln):
        a = L(x * 0.8, 9.5, 7.6)
        b = L(x, 9.5 - l - 1.5, 10.2 - abs(x) * 0.12)
        add(lambda Q, a=a, b=b: sd_cone(Q, a, b, 2.6, 0.9), 'hair', 'hair')
    if st in ('bob', 'pony', 'side', 'long'):
        for (x, z, l) in ((-9, -3, 9.5), (-7, -7.5, 10.5), (-3, -10, 9.5), (1, -10.4, 10.5), (5, -8.6, 9.5), (8.5, -4.5, 10)):
            add(lambda Q, a=L(x * 0.9, 0, z * 0.9), b=L(x, -l, z): sd_cone(Q, a, b, 3.2, 1.1), 'hair', 'hair')  # 뒷머리 끝 가닥
        for s in (-1, 1):  # 옆머리
            add(lambda Q, a=L(s * 9.2, 2, 3), b=L(s * 9.0, -8.5, 4.5): sd_cone(Q, a, b, 2.8, 1.4), 'hair', 'hair')
    if st == 'pony':
        add(lambda Q: sd_cone(Q, L(0, 3, -9.5), L(0, -3, -14), 3.0, 2.2), 'hair', 'hair')
        add(lambda Q: sd_cone(Q, L(0, -3, -14), L(0, -13, -13), 2.2, 1.0), 'hair', 'hair')
        add(lambda Q: sd_sphere(Q, L(0, 3.5, -10.5), 1.6), 'accent')
    if st == 'side':
        add(lambda Q: sd_cone(Q, L(10, 3, -3), L(14.5, -5, -2), 3.2, 2.4), 'hair', 'hair')
        add(lambda Q: sd_cone(Q, L(14.5, -5, -2), L(14, -14, -1), 2.4, 0.9), 'hair', 'hair')
        add(lambda Q: sd_sphere(Q, L(10.6, 3.5, -2.5), 1.7), 'accent')
    if st == 'long':
        add(lambda Q: sd_box(Q, L(0, -12, -6.2), v3(9.5, 13, 2.6), R, 2.4), 'hair', 'hair')
        for s in (-1, 1):
            add(lambda Q, a=L(s * 8.5, -6, 1), b=L(s * 8.2, -22, -1.5): sd_cone(Q, a, b, 2.6, 1.6), 'hair', 'hair')
    if st == 'spiky':
        for (x, y, z, tx, ty, tz) in ((0, 9, 2, 0, 17, 4), (-5, 8, 0, -9, 15, -1), (5, 8, 0, 9, 15, 0), (-2, 8, -5, -4, 14, -11),
                                      (3, 7, -6, 6, 12, -12), (-8, 4, -2, -14, 7, -4), (8, 4, -3, 14, 7, -4), (0, 3, -9, 0, 5, -16)):
            add(lambda Q, a=L(x, y, z), b=L(tx, ty, tz): sd_cone(Q, a, b, 3.6, 0.6), 'hair', 'hair')


def hat_parts(h, head, R, add):
    hat = h.get('hat')
    L = lambda x, y, z: head + R @ v3(x, y, z)
    if hat in ('wizard', 'witch'):
        add(lambda Q: sd_ellipsoid(Q, L(0, 8.2, 0), v3(16, 1.6, 15), R @ rot_x(0.12)), 'hat_' + ('w' if hat == 'wizard' else 'b'))
        tip = L(0, 22, -6) if hat == 'witch' else L(0, 21, -3)
        mid = L(0, 15, -1.5)
        add(lambda Q: sd_cone(Q, L(0, 9, 0), mid, 9.5, 6.0), 'hat_' + ('w' if hat == 'wizard' else 'b'))
        add(lambda Q: sd_cone(Q, mid, tip, 6.0, 0.8), 'hat_' + ('w' if hat == 'wizard' else 'b'))
        add(lambda Q: sd_torus(Q, L(0, 10.2, 0), 9.0, 1.2, R @ rot_x(0.12)), 'accent')
    elif hat == 'helm':
        def helm(Q):
            d = sd_ellipsoid(Q, L(0, 1.2, -0.4), v3(11.6, 11.6, 11.0), R)
            d = np.maximum(d, -sd_box(Q, L(0, -9.5, 12), v3(14, 11, 11), R))      # 앞쪽 아래(얼굴)는 열림
            return np.maximum(d, -sd_box(Q, L(0, -16, 0), v3(14, 9.5, 14), R))    # 뒤·옆은 귀 위까지
        add(helm, 'metal')
        add(lambda Q: sd_box(Q, L(0, 6, 0), v3(1.3, 7, 11.4), R, 1.0), 'trim')
        add(lambda Q: sd_box(Q, L(0, 1.0, 10.6), v3(1.0, 2.6, 0.8), R, 0.4), 'trim')   # 코 가리개
    elif hat == 'halo':
        add(lambda Q: sd_torus(Q, L(0, 15.5, -1), 6.5, 0.9, R @ rot_x(-0.2)), 'halo')


def weapon_parts(h, P, sk, add):
    w = h['weapon']
    s, e, hand, f = sk['armL']
    d = weapon_dir(h, P, sk)
    Rt = sk['Rt']
    side = np.cross(d, Rt @ v3(0, 0, 1))
    if np.linalg.norm(side) < 0.2:
        side = np.cross(d, Rt @ v3(1, 0, 0))
    side /= np.linalg.norm(side)
    up = np.cross(side, d)
    Rw = np.stack([side, d, up], axis=1)   # 로컬 x=옆, y=무기 방향, z=면
    at = lambda t: hand + d * t
    if w == 'sword':
        add(lambda Q: sd_cone(Q, at(-3), at(2), 1.2, 1.2), 'wood')
        add(lambda Q: sd_box(Q, at(2.2), v3(4.2, 0.9, 1.2), Rw, 0.4), 'gold')
        add(lambda Q: sd_box(Q, at(12.5), v3(1.5, 10, 0.55), Rw, 0.3), 'metal')
        add(lambda Q: sd_cone(Q, at(22), at(25), 1.4, 0.2), 'metal')
    elif w == 'spear':
        add(lambda Q: sd_cone(Q, at(-14), at(24), 1.1, 1.1), 'wood')
        add(lambda Q: sd_cone(Q, at(24), at(32), 2.4, 0.2), 'metal')
        add(lambda Q: sd_torus(Q, at(23.5), 1.6, 0.6, Rw), 'trim')
    elif w in ('staff', 'ice', 'star'):
        add(lambda Q: sd_cone(Q, at(-10), at(19), 1.1, 1.1), 'gold' if w == 'star' else 'wood')
        if w == 'staff':
            add(lambda Q: sd_sphere(Q, at(22), 3.0), 'accent')
            add(lambda Q: sd_torus(Q, at(19.5), 1.8, 0.7, Rw), 'gold')
        elif w == 'ice':
            add(lambda Q: sd_ellipsoid(Q, at(23), v3(2.2, 4.2, 2.2), Rw), 'accent')
            add(lambda Q: sd_torus(Q, at(19.5), 1.8, 0.7, Rw), 'accent')
        else:
            c = at(22.5)
            add(lambda Q: sd_box(Q, c, v3(5.5, 1.1, 1.1), Rw, 0.5), 'gold')
            add(lambda Q: sd_box(Q, c, v3(1.1, 5.5, 1.1), Rw, 0.5), 'gold')
            add(lambda Q: sd_sphere(Q, c, 1.8), 'white')
    elif w == 'fan':
        c = at(5)

        def fan(Q):
            dd = sd_ellipsoid(Q, at(1), v3(7.5, 7.5, 0.7), Rw)
            return np.maximum(dd, -sd_box(Q, at(-6), v3(12, 6.5, 4), Rw))
        add(fan, 'accent')
        add(lambda Q: sd_cone(Q, at(-1), at(1.5), 1.0, 1.0), 'wood')
    elif w == 'bow':
        bd = d if P['wpn'] in ('smear', 'strike', 'back') else Rt @ v3(0, 0, 1)
        axis = Rt @ v3(0, 1, 0)
        axis = axis - bd * (axis @ bd)
        axis /= np.linalg.norm(axis)
        pts = [hand + axis * t + bd * (3.2 * (1 - (t / 13) ** 2)) for t in np.linspace(-13, 13, 7)]
        for a, b in zip(pts[:-1], pts[1:]):
            add(lambda Q, a=a, b=b: sd_cone(Q, a, b, 1.1, 1.1), 'wood')
        pull = 4.5 if P['wpn'] in ('back', 'smear') else 0
        mid = hand - bd * pull
        add(lambda Q: sd_cone(Q, pts[0], mid, 0.35, 0.35), 'string')
        add(lambda Q: sd_cone(Q, mid, pts[-1], 0.35, 0.35), 'string')
        if pull:
            add(lambda Q: sd_cone(Q, mid, hand + bd * 9, 0.5, 0.5), 'wood')
            add(lambda Q: sd_cone(Q, hand + bd * 9, hand + bd * 12, 1.2, 0.1), 'metal')
    elif w == 'shield':
        fw = Rt @ v3(0, 0, 1)
        off = 3.5 if P['wpn'] in ('smear', 'strike') else 1.0
        c = e + (hand - e) * 0.4 + fw * off + Rt @ v3(1.5, 0, 0)
        Rs = Rt @ rot_y(0.35)
        add(lambda Q: sd_ellipsoid(Q, c, v3(7.0, 9.0, 1.7), Rs), 'gold')
        add(lambda Q: sd_ellipsoid(Q, c + Rs @ v3(0, 0, 1.4), v3(2.6, 6.5, 0.9), Rs), 'metal')


# ---------------- 찍기 ----------------
_grid = None


def rays():
    global _grid
    if _grid is None:
        ys, xs = np.mgrid[0:CELL, 0:CELL]
        px = xs.ravel() + 0.5
        py = ys.ravel() + 0.5
        O = np.outer(px - CX, RIGHT) + np.outer(CY - py, UPC) - FWD * 80
        _grid = O
    return _grid


def scene(prims, Q):
    """각 도형 거리 → (최소 거리, 재질 번호)"""
    ds = []
    groups = {}
    for i, (fn, mat, g) in enumerate(prims):
        dd = fn(Q)
        ds.append(dd)
    D = np.stack(ds, axis=1)
    # 같은 그룹끼리 부드럽게 붙이기(거리만; 재질은 가장 가까운 것)
    dmin = D.min(axis=1)
    idx = D.argmin(axis=1)
    for gname in set(g for _, _, g in prims if g):
        cols = [i for i, (_, _, g) in enumerate(prims) if g == gname]
        if len(cols) > 1:
            acc = D[:, cols[0]]
            for c in cols[1:]:
                acc = smin(acc, D[:, c], 1.6)
            dmin = np.minimum(dmin, acc)
    return dmin, idx


def render(h, P, theta):
    prims, sk = build(h, P)
    Rw = rot_y(math.radians(theta))   # 로컬 → 월드
    O = rays()
    dirL = FWD @ Rw                     # 월드 방향을 로컬로 (R^T d)
    Ol = O @ Rw
    t = np.zeros(len(O))
    alive = np.ones(len(O), bool)
    hit = np.zeros(len(O), bool)
    for _ in range(70):
        idx = np.where(alive)[0]
        if not len(idx):
            break
        Q = Ol[idx] + np.outer(t[idx], dirL)
        dd, _ = scene(prims, Q)
        t[idx] += dd * 0.9
        h_ = dd < 0.05
        hit[idx[h_]] = True
        gone = (t[idx] > 200)
        alive[idx[h_ | gone]] = False
    idx = np.where(hit)[0]
    Q = Ol[idx] + np.outer(t[idx], dirL)
    _, mi = scene(prims, Q)
    e = 0.25
    n = np.zeros((len(idx), 3))
    for k in range(3):
        dv = np.zeros(3); dv[k] = e
        n[:, k] = scene(prims, Q + dv)[0] - scene(prims, Q - dv)[0]
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-6)
    nw = n @ Rw.T    # 월드 법선
    mats = [m for _, m, _ in prims]
    return dict(idx=idx, t=t, mat=[mats[i] for i in mi], n=nw, sk=sk, Rw=Rw, Q=Q)


def palette(h):
    src = {**COMMON, **h}
    pal = {}
    for k, v in src.items():
        if isinstance(v, str) and v.startswith('#'):
            pal[k] = ramp(v)
    pal['hat_w'] = ramp(h['outfit'])
    pal['hat_b'] = ramp(h['outfit'])
    return pal


RIM = np.array([200, 225, 255], float)


def shade_img(h, R, theta):
    pal = palette(h)
    img = np.zeros((CELL, CELL, 4), np.uint8)
    depth = np.full(CELL * CELL, np.inf)
    matmap = [None] * (CELL * CELL)
    idx, n = R['idx'], R['n']
    V = -FWD
    lam = n @ LIGHT
    rimv = np.array([0.75, 0.1, -0.65])
    for j, p in enumerate(idx):
        mat = R['mat'][j]
        tones = pal.get(mat, pal['outfit'])
        l = lam[j]
        if mat == 'hair':
            # 머리결: 머리 둘레 각도·높이로 가닥 덩어리마다 밝기를 조금씩 다르게
            q = R['Q'][j] - R['sk']['head']
            ang = math.atan2(q[0], q[2])
            l += 0.22 * math.sin(ang * 7 + q[1] * 0.12) + 0.08 * math.sin(ang * 17)
        if mat == 'halo':
            col = tones[4]
        else:
            k = 4 if l > 0.78 else 3 if l > 0.42 else 2 if l > 0.0 else 1 if l > -0.38 else 0
            if mat in ('outfit', 'pants', 'cape', 'boots', 'wood', 'hat_w', 'hat_b') and k == 4:
                k = 3  # 천은 가장 밝은 단 없이
            col = tones[k].copy()
            # 림라이트: 빛 반대쪽 가장자리
            edge = 1 - abs(n[j] @ V)
            if edge > 0.55 and n[j] @ rimv > 0.35 and k <= 2:
                col = col * 0.55 + RIM * 0.45 if mat in ('metal', 'hair', 'gold') else col * 0.75 + RIM * 0.25
        y, x = divmod(p, CELL)
        img[y, x] = (*np.clip(col, 0, 255).astype(np.uint8), 255)
        depth[p] = R['t'][p]
        matmap[p] = mat
    # 안쪽 깊이 차이(팔이 몸 앞에 있을 때 등) → 뒤쪽 칸을 한 단 어둡게
    dep = depth.reshape(CELL, CELL)
    out = img.copy()
    for y in range(CELL):
        for x in range(CELL):
            if img[y, x, 3] == 0:
                continue
            d0 = dep[y, x]
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < CELL and 0 <= yy < CELL and img[yy, xx, 3] and dep[yy, xx] < d0 - 3.5:
                    m = matmap[y * CELL + x]
                    t = pal.get(m, pal['outfit'])
                    c = img[y, x, :3].astype(float)
                    out[y, x, :3] = np.clip(c * 0.72 + t[0] * 0.28, 0, 255).astype(np.uint8)
                    break
    img = out
    # 바깥 외곽선 (옆 재질의 가장 어두운 색, 빛 반대쪽은 더 어둡게)
    ink = np.array([28, 18, 40], float)
    out = img.copy()
    for y in range(CELL):
        for x in range(CELL):
            if img[y, x, 3]:
                continue
            best = None
            strong = False
            for dx, dy, st in ((1, 0, True), (0, 1, True), (-1, 0, False), (0, -1, False)):
                xx, yy = x + dx, y + dy
                if 0 <= xx < CELL and 0 <= yy < CELL and img[yy, xx, 3]:
                    best = matmap[yy * CELL + xx]
                    strong = strong or not st
            if best is None:
                continue
            t = pal.get(best, pal['outfit'])[0]
            c = t * 0.55 + ink * 0.45 if strong else t * 0.8 + ink * 0.2
            if best == 'halo':
                continue
            out[y, x] = (*np.clip(c, 0, 255).astype(np.uint8), 255)
    return out, dep, matmap


def project(p):
    return CX + p @ RIGHT, CY - p @ UPC, p @ FWD


def face(h, img, dep, R, P):
    sk = R['sk']
    Rw = R['Rw']
    head = sk['head']
    Rt = sk['Rt']
    pal = palette(h)
    eye_t = ramp(h['eye'])
    ink = np.array([43, 29, 48])
    skin = pal['skin']

    def put(x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < CELL and 0 <= y < CELL and img[y, x, 3]:
            img[y, x] = (*np.clip(c, 0, 255).astype(np.uint8), 255)

    def loc(x, y, z):
        return Rw @ (head + Rt @ v3(x, y, z))

    def visible(pw, nloc):
        nw = Rw @ (Rt @ nloc)
        if nw @ (-FWD) < 0.02:
            return False
        sx, sy, d = project(pw)
        xi, yi = int(sx), int(sy)
        if not (0 <= xi < CELL and 0 <= yi < CELL):
            return False
        return abs(dep[yi, xi] - (d + 80)) < 2.5
    fwd_face = (Rw @ (Rt @ v3(0, 0, 1))) @ (-FWD)
    turn = (Rw @ (Rt @ v3(0, 0, 1)))[0]  # 얼굴이 화면 오른쪽(+)/왼쪽(-)을 보는 정도
    for s in (-1, 1):
        nloc = v3(s * 0.38, -0.05, 0.92)
        nloc /= np.linalg.norm(nloc)
        pw = loc(s * 3.9, -2.8, 9.2)
        if not visible(pw, nloc):
            continue
        sx, sy, _ = project(pw)
        facing = (Rw @ (Rt @ nloc)) @ (-FWD)
        w = 3 if facing > 0.62 else 2
        x0 = int(round(sx - (w - 1) / 2))
        y0 = int(round(sy - 2.5))
        outer = 1 if (s > 0) == True else -1
        if P['eyes'] in ('blink', 'shut'):
            for i in range(w + 1):
                put(x0 + i - (1 if outer < 0 else 0), y0 + 2 + (1 if i in (0, w) else 0) * 0, ink)
            continue
        if P['eyes'] == 'hurt':
            for i, (dx, dy) in enumerate(((0, 0), (1, 1), (0, 2)) if s * (1 if turn >= -0.2 else -1) > 0 else ((1, 0), (0, 1), (1, 2))):
                put(x0 + dx, y0 + dy, ink)
            continue
        for i in range(w):
            put(x0 + i, y0, ink)
        put(x0 + (w if outer > 0 else -1), y0, ink)       # 바깥 속눈썹
        put(x0 + (w if outer > 0 else -1), y0 - 1, ink) if w == 3 else None
        for i in range(w):
            put(x0 + i, y0 + 1, eye_t[0])
            put(x0 + i, y0 + 2, eye_t[2])
            put(x0 + i, y0 + 3, eye_t[3])
            put(x0 + i, y0 + 4, eye_t[4])
        put(x0, y0 + 1, np.array([255, 255, 255]))
        put(x0, y0 + 2, np.array([255, 255, 255]))
        if w == 3:
            put(x0 + 2, y0 + 4, eye_t[4])
    # 입·볼
    pm = loc(0, -7.0, 9.0)
    if visible(pm, v3(0, -0.3, 0.95) / np.linalg.norm(v3(0, -0.3, 0.95))):
        sx, sy, _ = project(pm)
        put(sx, sy, skin[0] * 0.6 + np.array([200, 90, 90]) * 0.4)
        if P['eyes'] == 'hurt':
            put(sx + 1, sy, skin[0] * 0.6 + np.array([200, 90, 90]) * 0.4)
    for s in (-1, 1):
        pb = loc(s * 6.2, -5.2, 7.8)
        nb = v3(s * 0.6, -0.2, 0.78)
        nb /= np.linalg.norm(nb)
        if visible(pb, nb):
            sx, sy, _ = project(pb)
            put(sx, sy, np.array([244, 160, 160]))
            put(sx + s * 1, sy, np.array([244, 170, 165]))


def fx(h, img, R, P, prev=None):
    """잔상(스미어)·스킬 빛을 화면에 직접"""
    sk = R['sk']
    Rw = R['Rw']
    s, e, hand, f = sk['armL']

    def put(x, y, c, a=255):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < CELL and 0 <= y < CELL:
            if img[y, x, 3] and a < 255:
                base = img[y, x, :3].astype(float)
                img[y, x, :3] = np.clip(base * (1 - a / 255) + np.array(c) * (a / 255), 0, 255).astype(np.uint8)
            else:
                img[y, x] = (*c, 255)
    length = {'sword': 24, 'spear': 30, 'staff': 21, 'star': 21, 'ice': 21, 'fan': 8, 'bow': 0, 'shield': 0}[h['weapon']]
    if P['wpn'] == 'smear' and length:
        # 뒤에서 앞으로 휘두른 궤적: 손을 중심으로 한 호
        dirs = []
        for k in np.linspace(0, 1, 18):
            a = {'wpn': 'back'}
            da = weapon_dir(h, dict(P, wpn='back'), sk)
            db = weapon_dir(h, dict(P, wpn='strike'), sk)
            dv = da * (1 - k) + db * k
            dv /= np.linalg.norm(dv)
            dirs.append(dv)
        for i, dv in enumerate(dirs):
            for r in np.linspace(length * 0.55, length, 6):
                x, y, _ = project(Rw @ (hand + dv * r))
                put(x, y, (255, 251, 232), 90 + int(140 * i / len(dirs)))
    tip = hand + weapon_dir(h, P, sk) * (22 if h['weapon'] not in ('bow', 'shield', 'fan') else 6)
    tx, ty, _ = project(Rw @ tip)
    acc = ramp(h['accent'])[4]
    if P['fx'] == 'charge0':
        for dx, dy in ((-5, 0), (5, 0), (0, -5), (0, 5)):
            put(tx + dx, ty + dy, tuple(int(v) for v in acc))
    elif P['fx'] == 'charge1':
        for ang in range(0, 360, 45):
            a = math.radians(ang)
            for r in (3, 4):
                put(tx + math.cos(a) * r, ty + math.sin(a) * r, (255, 246, 190))
        put(tx, ty, (255, 255, 255))
    elif P['fx'] == 'burst':
        for ang in range(0, 360, 30):
            a = math.radians(ang)
            for r in (5, 6, 7, 9):
                if (ang // 30 + r) % 2 == 0:
                    put(tx + math.cos(a) * r, ty + math.sin(a) * r, (255, 246, 190) if r < 9 else tuple(int(v) for v in acc))
    elif P['fx'] == 'fade':
        for dx, dy in ((-6, -2), (4, -5), (6, 3)):
            put(tx + dx, ty + dy, tuple(int(v) for v in acc))


ANIMS = [('walk', 4), ('idle', 4), ('attack', 4), ('skill', 4), ('hit', 2)]


def frame(hid, d, anim, f):
    h = dict(HEROES[hid])
    P = pose(anim, f)
    th = THETA[d]
    R = render(h, P, th)
    img, dep, _ = shade_img(h, R, th)
    face(h, img, dep, R, P)
    fx(h, img, R, P)
    return Image.fromarray(img, 'RGBA')


def sheet(hid, dirs=DIRS, cols=None):
    cols = cols or list(range(COLS))
    out = Image.new('RGBA', (len(cols) * CELL, len(dirs) * CELL), (0, 0, 0, 0))
    seq = [(a, f) for a, n in ANIMS for f in range(n)]
    for r, d in enumerate(dirs):
        for ci, c in enumerate(cols):
            a, f = seq[c]
            out.paste(frame(hid, d, a, f), (ci * CELL, r * CELL))
    return out


def main():
    ids = sys.argv[1:] or list(HEROES)
    for hid in ids:
        im = sheet(hid)
        path = os.path.join(ROOT, 'art', 'heroes', f'{hid}.png')
        colors = im.getcolors(4096)
        # 256색 팔레트 PNG로 (림라이트 섞인 비슷한 색끼리 합쳐짐, 눈으로는 차이 없음)
        q = im.quantize(colors=min(256, len(colors) if colors else 256), method=Image.FASTOCTREE, dither=Image.NONE)
        q.save(path, optimize=True)
        print(hid, os.path.getsize(path) // 1024, 'KB', len(colors) if colors else '>1024', 'colors')


if __name__ == '__main__':
    main()
