#!/usr/bin/env python3
"""전투 SD 도트를 2D로 직접 그리는 생성기

관절 위치(자세)만 계산하고, 그림은 전부 2D 도트 도형으로 찍습니다.
- 팔다리: 굵기가 변하는 캡슐(빛 쪽 밝음 · 반대쪽 그늘 띠)
- 몸통·치마: 단면 폭을 줄마다 이어 붙인 실루엣 + 손으로 찍는 주름·밑단 강조 픽셀
- 머리: 둥근 머리 + 정수리에서 퍼지는 머리 가닥, 앞머리 끝은 V자로 뾰족하게, 천사링 하이라이트
- 얼굴: 방향별로 정해 둔 눈 도트(속눈썹 · 홍채 3단 · 하이라이트 2px) · 입 모양 · 볼터치 · 코
- 마지막에 색 외곽선(바깥쪽만, 빛 쪽은 한 단 밝게) + 그늘 쪽 림라이트

사용: python3 scripts/sd2d.py [c01 ...]  (numpy, Pillow 필요) → art/heroes/<id>.png
시트: 칸 96×96, 가로 18칸(걷기 4 · 대기 4 · 공격 4 · 스킬 4 · 피격 2) × 세로 8방향
"""
import math
import os
import sys

import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from sd3d import (ANIMS, CELL, COLS, COMMON, DIRS, FWD, HEROES, THETA, TILT, UPC, RIGHT, CX, CY,  # noqa: E402
                  pose, ramp, rgb, rot_y, skeleton, v3, weapon_dir)

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
N = CELL
SLOPE = math.tan(TILT)   # 화면 아래로 1px 갈 때 멀어지는 정도
L2 = np.array([-0.62, -0.78])          # 화면에서 빛이 오는 쪽(왼쪽 위)
INK = np.array([40, 26, 46], float)
NO_OUTLINE = {'halo', 'fxw', 'fxa', 'eyew', 'ink', 'mouth', 'blush', 'eye', 'brow'}

HELM_STEEL = '#9aa4b4'
# 비율 스타일: 'jp' = 일본 게임 전투 도트처럼 머리 크게·팔다리 굵게·어깨/허리/엉덩이 실루엣·손발 크게·외곽선 진하게·16색
STYLE = os.environ.get('SD_STYLE', 'jp')
K = dict(limb=1.38, hand=1.35, foot=1.3, head=1.22, chest=1.18, waist=1.08, hip=1.2, ink=0.7, leg=0.74) if STYLE == 'jp' else \
    dict(limb=1.0, hand=1.0, foot=1.0, head=1.0, chest=1.0, waist=1.0, hip=1.0, ink=0.45)
EXTRA = {'c04': dict(steel=HELM_STEEL), 'c07': dict(fur='#efe9e0')}

# 부위 번호 (안쪽 선·얼굴 찍기 판정용)
BODY, LEG, ARM, HEAD, HAIR, HAT, WPN, CAPE, FX, NECK = range(1, 11)


class Canvas:
    def __init__(self, pal):
        self.pal = pal
        self.names = list(pal)
        self.idx = {k: i for i, k in enumerate(self.names)}
        self.mat = np.full((N, N), -1, int)
        self.tone = np.zeros((N, N), int)
        self.z = np.full((N, N), -1e9)
        self.part = np.zeros((N, N), int)
        self.fixed = {}   # (y,x) -> rgb (얼굴 등)

    # 기본 찍기: 영역 함수가 (mask, z, tone)을 돌려줌
    def fill(self, x0, y0, x1, y1, fn, mat, part, force=False):
        x0, y0 = max(0, int(math.floor(x0))), max(0, int(math.floor(y0)))
        x1, y1 = min(N - 1, int(math.ceil(x1))), min(N - 1, int(math.ceil(y1)))
        if x1 < x0 or y1 < y0:
            return
        yy, xx = np.mgrid[y0:y1 + 1, x0:x1 + 1]
        m, z, t = fn(xx + 0.5, yy + 0.5)
        if isinstance(mat, str):
            mat = np.full(m.shape, self.idx[mat])
        cur = self.z[y0:y1 + 1, x0:x1 + 1]
        w = m & ((z > cur) | force)
        self.z[y0:y1 + 1, x0:x1 + 1][w] = z[w]
        self.mat[y0:y1 + 1, x0:x1 + 1][w] = mat[w]
        self.tone[y0:y1 + 1, x0:x1 + 1][w] = np.clip(t, 0, 4)[w]
        self.part[y0:y1 + 1, x0:x1 + 1][w] = part

    def px(self, x, y, mat, tone, parts=None, z=None):
        """한 픽셀 덧칠. parts가 있으면 그 부위 위에만"""
        x, y = int(round(x)), int(round(y))
        if not (0 <= x < N and 0 <= y < N):
            return False
        if parts is not None and self.part[y, x] not in parts:
            return False
        if z is not None and self.z[y, x] > z:
            return False
        self.mat[y, x] = self.idx[mat]
        self.tone[y, x] = tone
        if z is not None:
            self.z[y, x] = z
            if parts is None:
                self.part[y, x] = FX
        return True

    # ---- 도형 ----
    def capsule(self, a, b, ra, rb, za, zb, mat, part, shiny=False, band=True):
        a, b = np.array(a[:2], float), np.array(b[:2], float)
        ab = b - a
        ll = max(ab @ ab, 1e-6)
        nrm = np.array([-ab[1], ab[0]]) / math.sqrt(ll)
        if nrm @ L2 < 0:
            nrm = -nrm
        r = max(ra, rb)

        def fn(X, Y):
            px_ = X - a[0]
            py_ = Y - a[1]
            t = np.clip((px_ * ab[0] + py_ * ab[1]) / ll, 0, 1)
            cx = a[0] + ab[0] * t
            cy = a[1] + ab[1] * t
            rr = ra + (rb - ra) * t
            dx, dy = X - cx, Y - cy
            d = np.sqrt(dx * dx + dy * dy)
            m = d <= rr + 0.05
            u = (dx * nrm[0] + dy * nrm[1]) / np.maximum(rr, 0.5)
            z = za + (zb - za) * t + rr * np.sqrt(np.clip(1 - (d / np.maximum(rr, 0.5)) ** 2, 0, 1))
            tone = np.full(X.shape, 2)
            if band:
                tone[u > 0.3] = 3
                tone[u < -0.35] = 1
                if shiny:
                    tone[(u > 0.35) & (u < 0.7)] = 4
            return m, z, tone
        self.fill(min(a[0], b[0]) - r - 1, min(a[1], b[1]) - r - 1, max(a[0], b[0]) + r + 1, max(a[1], b[1]) + r + 1,
                  fn, mat, part)

    def ellipse(self, c, rx, ry, z0, zr, mat, part, shiny=False, flat=False, tones=(0.3, -0.38), clip=None):
        cx, cy = c[0], c[1]

        def fn(X, Y):
            u = (X - cx) / rx
            v = (Y - cy) / ry
            rr = u * u + v * v
            m = rr <= 1.0
            if clip is not None:
                m &= clip(X, Y)
            z = z0 + zr * np.sqrt(np.clip(1 - rr, 0, 1))
            l = (u * L2[0] + v * L2[1])
            tone = np.full(X.shape, 2)
            if not flat:
                tone[l > tones[0]] = 3
                tone[l < tones[1]] = 1
                if shiny:
                    tone[(l > 0.35) & (rr < 0.55) & (rr > 0.15)] = 4
            return m, z, tone
        self.fill(cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1, fn, mat, part)

    def poly(self, pts, z, mat, part, tone=2, yref=None):
        """yref를 주면 아래로 갈수록 멀어짐(세로로 늘어진 천·머리: 카메라가 위에서 내려다보므로)"""
        pts = np.array(pts, float)

        def fn(X, Y):
            inside = np.zeros(X.shape, bool)
            n = len(pts)
            j = n - 1
            for i in range(n):
                xi, yi = pts[i]
                xj, yj = pts[j]
                cond = ((yi > Y) != (yj > Y)) & (X < (xj - xi) * (Y - yi) / ((yj - yi) + 1e-9) + xi)
                inside ^= cond
                j = i
            zz = np.full(X.shape, z) if yref is None else z - (Y - yref) * SLOPE
            return inside, zz, np.full(X.shape, tone)
        self.fill(pts[:, 0].min() - 1, pts[:, 1].min() - 1, pts[:, 0].max() + 1, pts[:, 1].max() + 1, fn, mat, part)

    # ---- 마무리 ----
    def finish(self):
        img = np.zeros((N, N, 4), np.uint8)
        op = self.mat >= 0
        tone = self.tone.copy()
        # 안쪽 그늘선: 더 가까운 다른 부위 바로 옆(아래·오른쪽)은 한 단 어둡게
        for dy, dx in ((-1, 0), (0, -1), (-1, -1)):
            nz = np.roll(np.roll(self.z, -dy, 0), -dx, 1)
            npart = np.roll(np.roll(self.part, -dy, 0), -dx, 1)
            nop = np.roll(np.roll(op, -dy, 0), -dx, 1)
            occ = op & nop & (nz - self.z > 3.2) & (npart != self.part) & (self.part != FX)
            tone[occ] = np.maximum(0, tone[occ] - 1)
        cols = np.zeros((N, N, 3))
        for i, k in enumerate(self.names):
            sel = self.mat == i
            if not sel.any():
                continue
            rp = self.pal[k]
            for t in range(5):
                s2 = sel & (tone == t)
                cols[s2] = rp[t]
        # 외곽선
        tr = ~op
        up = np.roll(tr, 1, 0); up[0] = True
        dn = np.roll(tr, -1, 0); dn[-1] = True
        lf = np.roll(tr, 1, 1); lf[:, 0] = True
        rt = np.roll(tr, -1, 1); rt[:, -1] = True
        edge = op & (up | dn | lf | rt)
        noo = np.isin(self.mat, [self.idx[k] for k in NO_OUTLINE if k in self.idx])
        edge &= ~noo
        lightside = edge & (up | lf) & ~(dn | rt)
        for y, x in zip(*np.where(edge)):
            rp = self.pal[self.names[self.mat[y, x]]]
            if lightside[y, x]:
                c = rp[1] * 0.75 + INK * 0.25
            else:
                c = rp[0] * (1 - K['ink']) + INK * K['ink']
            cols[y, x] = c
        # 림라이트: 그늘 쪽(오른쪽) 외곽선 바로 안쪽 한 줄
        rim = op & ~edge & ~noo & np.roll(edge & rt & ~lf, 1, 1) & (tone <= 2) & (self.part != HEAD)
        for y, x in zip(*np.where(rim)):
            rp = self.pal[self.names[self.mat[y, x]]]
            cols[y, x] = rp[3] * 0.7 + np.array([205, 228, 255]) * 0.3
        for (y, x), c in self.fixed.items():
            if op[y, x]:
                cols[y, x] = c
        img[..., :3] = np.clip(cols, 0, 255).astype(np.uint8)
        img[..., 3] = op * 255
        return img


# ---------------- 색 ----------------
def palette(h, hid):
    src = {**COMMON, **h, **EXTRA.get(hid, {})}
    pal = {}
    for k, v in src.items():
        if isinstance(v, str) and v.startswith('#'):
            pal[k] = ramp(v)
    pal['hair'] = hair_ramp(h['hair'])
    pal['ink'] = [INK] * 5
    pal['eyew'] = [np.array([255, 255, 255.])] * 5
    er = ramp(h['eye'])
    pal['eye'] = [er[0] * 0.6 + INK * 0.4, er[0], er[2], er[3], er[4]]
    pal['mouth'] = [np.array([150, 60, 70.]), np.array([190, 80, 85.]), np.array([228, 120, 120.]), np.array([240, 160, 160.]), np.array([250, 200, 190.])]
    pal['blush'] = [np.array([244, 160, 160.])] * 5
    pal['brow'] = [pal['hair'][0] * 0.8 + INK * 0.2] * 5
    pal['fxw'] = [np.array([255, 252, 236.])] * 5
    a4 = ramp(h['accent'])[4]
    pal['fxa'] = [a4 * 0.5 + np.array([255, 255, 255.]) * 0.5, a4, a4, a4, a4]
    pal['halo'] = [np.array(c, float) for c in ((214, 170, 60), (238, 200, 90), (255, 226, 122), (255, 240, 170), (255, 250, 215))]
    return pal


def hair_ramp(hexc):
    r = ramp(hexc)
    # 머리카락은 하이라이트를 더 밝고 차갑게(천사링)
    r[4] = np.clip(r[4] * 0.7 + np.array([255, 255, 250.]) * 0.3, 0, 255)
    return r


# ---------------- 화면 좌표 ----------------
class Cam:
    def __init__(self, theta):
        self.Rw = rot_y(math.radians(theta))

    def __call__(self, p):
        if K.get('leg', 1.0) != 1.0:
            # 다리(골반 아래)를 줄여 3등신 쪽으로: 발은 바닥에 그대로
            y = p[1]
            y = 35 - (35 - y) * K['leg'] if y < 35 else y
            p = np.array([p[0], y - 35 * (1 - K['leg']), p[2]])
        q = self.Rw @ p
        return np.array([CX + q @ RIGHT, CY - q @ UPC, -(q @ FWD)])


def section(cam, c_local, W, D, yaw):
    """몸통 단면 (로컬 중심, 반폭 W, 반두께 D) → 화면 중심 x,y, 반폭, 앞면 깊이, 아래 볼록"""
    p = cam(c_local)
    hw = math.sqrt((W * math.cos(yaw)) ** 2 + (D * math.sin(yaw)) ** 2)
    zr = math.sqrt((W * math.sin(yaw)) ** 2 + (D * math.cos(yaw)) ** 2)
    return p[0], p[1], hw, p[2], zr


def loft(cv, secs, mat, part, top_round=3.0, bottom_curve=True, fn_tone=None):
    """단면들을 위→아래로 이어 실루엣을 만들고 줄마다 명암"""
    ys = [s[1] for s in secs]
    top, bot = ys[0] - top_round, ys[-1] + (secs[-1][4] * math.sin(TILT) + 0.6 if bottom_curve else 0)

    def at(y):
        if y <= ys[0]:
            s = secs[0]
            k = (ys[0] - y) / max(top_round, 0.1)
            return s[0], s[2] * math.sqrt(max(0, 1 - k * k)), s[3], s[4]
        for a, b in zip(secs[:-1], secs[1:]):
            if a[1] <= y <= b[1]:
                t = (y - a[1]) / max(b[1] - a[1], 1e-6)
                t2 = t * t * (3 - 2 * t) * 0.35 + t * 0.65
                return a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t2, a[3] + (b[3] - a[3]) * t, a[4] + (b[4] - a[4]) * t
        s = secs[-1]
        ry = max(s[4] * math.sin(TILT) + 0.6, 0.5)
        k = (y - s[1]) / ry
        return s[0], s[2] * math.sqrt(max(0, 1 - k * k)), s[3], s[4]

    rows = {}

    def fn(X, Y):
        m = np.zeros(X.shape, bool)
        z = np.zeros(X.shape)
        t = np.full(X.shape, 2)
        for j in range(X.shape[0]):
            y = Y[j, 0]
            if y < top or y > bot:
                continue
            cx, hw, zc, zr = at(y)
            rows[int(y)] = (cx, hw)
            u = (X[j] - cx) / max(hw, 0.5)
            mm = np.abs(u) <= 1.0
            m[j] = mm
            z[j] = zc + zr * np.sqrt(np.clip(1 - u * u, 0, 1))
            tt = np.full(u.shape, 2)
            tt[u < -0.5] = 3
            tt[u > 0.42] = 1
            if fn_tone:
                tt = fn_tone(y, u, tt)
            t[j] = tt
        return m, z, t
    xs = [s[0] for s in secs]
    w = max(s[2] for s in secs) + 2
    cv.fill(min(xs) - w, top - 1, max(xs) + w, bot + 1, fn, mat, part)
    return rows, at


# ---------------- 그리기 ----------------
def draw(hid, d, anim, f):
    h = dict(HEROES[hid])
    pal = palette(h, hid)
    cv = Canvas(pal)
    P = pose(anim, f)
    cv.lag = P.get('lag', 0.0)
    sk = skeleton(P)
    off = (K['chest'] - 1) * 8.2
    if off:
        for key, side in (('armL', 1), ('armR', -1)):
            a = sk[key]
            dv = sk['Rt'] @ v3(side * off, 0, 0)
            sk[key] = (a[0] + dv, a[1] + dv, a[2] + dv, a[3])
    theta = THETA[d]
    cam = Cam(theta)
    yaw = math.radians(theta + P['twist'])
    s_, c_ = math.sin(yaw), math.cos(yaw)
    Rt = sk['Rt']
    wear = h['wear']
    robe = wear in ('robe', 'dress')

    # --- 다리 ---
    for side, (hip, knee, ankle, toe) in ((1, sk['legL']), (-1, sk['legR'])):
        H, K_, A, T = cam(hip), cam(knee), cam(ankle), cam(toe)
        cv.capsule(H, K_, 3.4 * K['limb'], 2.8 * K['limb'], H[2], K_[2], 'pants', LEG)
        cv.capsule(K_, A, 2.7 * K['limb'], 2.2 * K['limb'], K_[2], A[2], 'pants', LEG)
        B = K_ + (A - K_) * 0.42
        cv.capsule(B, A, 2.9 * K['foot'], 2.5 * K['foot'], B[2] + 0.3, A[2] + 0.3, 'boots', LEG)
        cv.capsule(A, T + (T - A) * (K['foot'] - 1), 2.5 * K['foot'], 2.0 * K['foot'], A[2] + 0.4, T[2] + 0.4, 'boots', LEG, shiny=True)
        # 부츠 윗단 접힘
        cv.capsule(B + (A - B) * 0.02, B + (A - B) * 0.12, 3.2, 3.2, B[2] + 1.2, B[2] + 1.2, 'boots', LEG)

    # --- 망토(몸 뒤) ---
    if h.get('cape'):
        draw_cape(cv, cam, sk, yaw, h)

    # --- 몸통 ---
    pel = sk['pelvis']
    def S(y, W, D, z=0.0):
        m = K['chest'] if y >= 12 else (K['waist'] if y >= 5 else K['hip'])
        return section(cam, pel + Rt @ v3(0, y, z), W * m, D * (0.5 + 0.5 * m), yaw)
    br = P['breathe'] * 0.3
    if wear == 'tunic':
        secs = [S(19.8, 8.0 + br, 4.6), S(15, 7.4 + br, 4.8), S(8, 5.6, 4.0), S(3, 6.2, 4.4), S(-3, 7.4, 5.2), S(-7.5, 8.4, 6.0)]
    elif wear == 'robe':
        secs = [S(19.8, 8.0 + br, 4.8), S(15, 7.6 + br, 5.0), S(8, 6.2, 4.6), S(0, 8.0, 6.0), S(-12, 10.4, 7.6), S(-22, 12.2, 9.0)]
    elif wear == 'dress':
        secs = [S(19.8, 7.8 + br, 4.6), S(15, 7.2 + br, 4.8), S(8, 5.4, 4.0), S(3, 6.6, 4.8), S(-7, 9.6, 7.0), S(-15, 11.2, 8.2)]
    else:  # armor
        secs = [S(19.8, 8.4 + br, 5.0), S(15, 7.8 + br, 5.2), S(8, 6.0, 4.4), S(2, 6.6, 4.6), S(-5, 7.6, 5.4)]
    if wear in ('robe', 'dress', 'tunic') and cv.lag:
        x, y, hw, zc, zr = secs[-1]
        secs[-1] = (x + cv.lag * 0.6, y + (0.5 if cv.lag > 0 else 0), hw, zc, zr)
    rows, at = loft(cv, secs, 'outfit', BODY)
    torso_details(cv, h, hid, secs, rows, at, yaw, sk, cam, P)

    # 목
    nk = cam(sk['neck'])
    ch = cam(sk['chest'])
    cv.capsule(nk + np.array([0, -1.5, 0]), nk + np.array([0, 2.5, 0]), 2.3, 2.5, ch[2] + 2.5, ch[2] + 2.5, 'skin', NECK)
    collar(cv, h, secs, yaw, nk)

    # --- 팔 ---
    for side, (sh, el, hn, fw) in ((-1, sk['armR']), (1, sk['armL'])):
        Sh, El, Hn = cam(sh), cam(el), cam(hn)
        Wr = cam(hn - fw * 1.6)
        cv.capsule(Sh, El, 2.7 * K['limb'], 2.3 * K['limb'], Sh[2], El[2], 'outfit', ARM)
        cv.capsule(El, Wr, 2.3 * K['limb'], 2.0 * K['limb'], El[2], Wr[2], 'outfit', ARM)
        cu = cam(hn - fw * 2.6)
        cv.capsule(cu, Wr, 2.3 * K['limb'], 2.3 * K['limb'], cu[2] + 0.4, Wr[2] + 0.4, 'accent' if wear != 'armor' else 'trim', ARM)
        cv.ellipse(Hn, 2.2 * K['hand'], 2.2 * K['hand'], Hn[2], 2.0, 'skin', ARM)
        if wear == 'armor':
            cv.ellipse(Sh + np.array([0, -0.6, 0]), 4.0, 3.2, Sh[2] + 1.0, 2.5, 'fur' if 'fur' in pal else 'metal', ARM,
                       shiny='fur' not in pal)

    # --- 머리 ---
    draw_head(cv, h, hid, sk, cam, yaw, P)

    # --- 무기 ---
    draw_weapon(cv, h, P, sk, cam)
    draw_fx(cv, h, P, sk, cam)
    return cv.finish()


def collar(cv, h, secs, yaw, nk):
    c_ = math.cos(yaw)
    top = secs[0]
    if c_ > 0.2 and h['wear'] in ('tunic', 'dress'):
        cx = top[0] + math.sin(yaw) * top[2] * 0.35
        y0 = top[1] - 1.5
        col = 'accent' if h['wear'] == 'dress' else 'white'
        w = 3.2 * c_ + 1
        cv.poly([(cx - w, y0), (cx + w, y0), (cx, y0 + 4.2)], top[3] + top[4] + 1.2, col, BODY, tone=3)


def torso_details(cv, h, hid, secs, rows, at, yaw, sk, cam, P):
    wear = h['wear']
    s_, c_ = math.sin(yaw), math.cos(yaw)
    B = [BODY]

    def on_body(a, frac=0.0, y=None):
        """몸 둘레 각도 a(0=정면) → 줄 y에서의 화면 x, 보이는지"""
        cx, hw, zc, zr = at(y)
        vis = math.cos(a + yaw)
        return cx + hw * math.sin(a + yaw), vis

    top, hem = secs[0][1], secs[-1][1]
    # 허리띠
    if wear in ('tunic', 'armor'):
        wy = secs[2][1] + 1.5
        for y in (wy, wy + 1):
            if int(y) in rows:
                cx, hw = rows[int(y)]
                for x in range(int(cx - hw) - 1, int(cx + hw) + 2):
                    u = (x + 0.5 - cx) / max(hw, 0.5)
                    if abs(u) <= 1:
                        cv.px(x, y, 'wood' if wear == 'tunic' else 'trim', 3 if u < -0.45 else (1 if u > 0.42 else 2), B)
        bx, vis = on_body(0, y=wy)
        if vis > 0.3:
            cv.px(bx, wy, 'gold', 4, B); cv.px(bx + 1, wy, 'gold', 2, B)
            cv.px(bx, wy + 1, 'gold', 2, B); cv.px(bx + 1, wy + 1, 'gold', 1, B)
    # 치마·옷자락 주름 (밑단에서 위로) + 밑단 강조
    fold_top = secs[-2][1] if wear != 'armor' else secs[-1][1] - 3
    n_f = 9 if wear in ('robe', 'dress') else 7
    for k in range(n_f):
        a = -math.pi + (k + 0.5) * 2 * math.pi / n_f + 0.15
        ln = (hem - fold_top) * (0.45 + 0.35 * ((k * 7) % 3) / 2)
        y = hem
        x, vis = on_body(a, y=hem)
        if vis < 0.15:
            continue
        for i in range(int(ln)):
            yy = hem - i
            xx, _ = on_body(a, y=yy)
            cv.px(xx, yy, 'outfit', 1, B)
            if i < ln - 1:
                cv.px(xx - 1, yy, 'outfit', 3, B)
        # 밑단 물결: 주름 자리는 한 칸 올라감
        cv.px(x, hem + 1, 'outfit', 0, B)
    # 밑단 장식 띠
    hem_mat = {'tunic': 'trim', 'robe': 'trim', 'dress': 'accent', 'armor': 'trim'}[wear]
    yb = int(hem)
    for y in range(yb - 2, yb + 4):
        if y not in rows:
            continue
        cx, hw = rows[y]
        for x in range(int(cx - hw) - 1, int(cx + hw) + 2):
            if 0 <= x < N and cv.part[y, x] == BODY:
                # 밑단 테두리: 아래쪽 투명 또는 다리 위 2줄
                below = cv.part[min(y + 1, N - 1), x] != BODY
                below2 = cv.part[min(y + 2, N - 1), x] != BODY
                if below or below2:
                    u = (x + 0.5 - cx) / max(hw, 0.5)
                    t = 3 if u < -0.4 else (1 if u > 0.45 else 2)
                    if below and u < 0.1 and (x % 3 == 0):
                        t = 4
                    cv.px(x, y, hem_mat, t, B)
    # 옷별
    if wear == 'robe':
        fx_, vis = on_body(0, y=top + 6)
        if vis > 0.25:
            for yy in range(int(top + 3), int(hem) - 1):
                xx, _ = on_body(0, y=yy)
                cv.px(xx, yy, 'trim', 3, B)
                cv.px(xx + (1 if vis > 0.6 else 0), yy, 'trim', 2, B)
            y0 = top + 7
            for dx in range(-3, 5):
                xx, _ = on_body(0, y=y0)
                cv.px(xx + dx * max(c_, 0.3), y0, 'trim', 3 if dx < 0 else 2, B)
        else:
            # 등: 가운데 솔기 그늘
            xx, vis2 = on_body(math.pi, y=top + 6)
            if vis2 > 0.4:
                for yy in range(int(top + 4), int(hem) - 2, 1):
                    xs, _ = on_body(math.pi, y=yy)
                    cv.px(xs + 1, yy, 'outfit', 1, B)
    if wear == 'armor':
        # 가슴판: 밝은 판 + 반사 하이라이트
        mat = 'steel' if 'steel' in cv.pal else 'outfit'
        for yy in range(int(top + 1), int(secs[2][1])):
            if yy not in rows:
                continue
            cx, hw = rows[yy]
            for x in range(int(cx - hw * 0.8), int(cx + hw * 0.8) + 1):
                u = (x + 0.5 - cx) / max(hw, 0.5)
                t = 3 if u < -0.35 else (1 if u > 0.4 else 2)
                if -0.62 < u < -0.38 and yy < top + 5:
                    t = 4
                cv.px(x, yy, mat, t, B)
        if 'fur' in cv.pal:
            pass
    if wear == 'tunic':
        # 가슴 아래 주름 한 쌍, 겨드랑이 그늘
        for a in (-0.5, 0.5):
            x, vis = on_body(a, y=top + 8)
            if vis > 0.3:
                cv.px(x, top + 8, 'outfit', 1, B)
                cv.px(x + (1 if a > 0 else -1), top + 9, 'outfit', 1, B)


def draw_cape(cv, cam, sk, yaw, h):
    Rt = sk['Rt']
    ch = sk['chest']
    s_, c_ = math.sin(yaw), math.cos(yaw)
    # 어깨 뒤에서 종아리까지, 아래로 갈수록 넓게. 등 쪽 단면의 반원만
    secs = []
    for y, W, D in ((4.0, 8.6, 5.4), (-6, 10.0, 6.6), (-18, 11.4, 7.8), (-28, 12.2, 8.6)):
        p = cam(ch + Rt @ v3(0, y, -1.5 - (y < 0) * (-y) * 0.06))
        secs.append((p, W, D))
    back_vis = -c_   # >0 이면 등이 보임
    rows = []
    for p, W, D in secs:
        # 화면에서 망토가 차지하는 x 범위: 등 쪽 반원 (각도 90°~270°)
        xs = []
        for k in range(13):
            a = math.pi / 2 + k * math.pi / 12
            xs.append(p[0] + math.sin(a + yaw) * math.sqrt((W * 1.0) ** 2) * 1.0 if False else p[0] + W * math.sin(a) * math.cos(yaw) + D * math.cos(a) * math.sin(yaw))
        rows.append((p[1], min(xs), max(xs), p[2]))
    # 다각형
    left = [(r[1], r[0]) for r in rows]
    right = [(r[2], r[0]) for r in rows][::-1]
    zc = secs[0][0][2]
    z = zc + (8 if back_vis > 0.15 else -8)
    bottom = rows[-1]
    lag = getattr(cv, 'lag', 0.0)
    bottom = (bottom[0] + lag * 0.8, bottom[1] + lag * 0.6, bottom[2] + lag * 0.6, bottom[3])
    rows[-1] = bottom
    left[-1] = (bottom[1], bottom[0])
    right[0] = (bottom[2], bottom[0])
    pts = left[:-1]
    # 아래 밑단 물결
    n = 8
    for k in range(n + 1):
        x = bottom[1] + (bottom[2] - bottom[1]) * k / n
        pts.append((x, bottom[0] + (1.5 if k % 2 else 0)))
    pts += right[1:]
    cv.poly(pts, z, 'cape', CAPE, yref=rows[0][0])
    # 명암: 세로 주름(밝음·그늘 줄), 빛 쪽 가장자리 밝게
    ymin, ymax = rows[0][0], bottom[0] + 2
    for y in range(int(ymin), int(ymax) + 1):
        # 이 줄의 좌우
        t = (y - rows[0][0]) / max(bottom[0] - rows[0][0], 1)
        k = min(len(rows) - 2, max(0, int(t * (len(rows) - 1))))
        a, b = rows[k], rows[k + 1]
        tt = min(1, max(0, (y - a[0]) / max(b[0] - a[0], 1e-6)))
        xl = a[1] + (b[1] - a[1]) * tt
        xr = a[2] + (b[2] - a[2]) * tt
        w = xr - xl
        for x in range(int(xl), int(xr) + 1):
            if not (0 <= x < N and 0 <= y < N) or cv.part[y, x] != CAPE:
                continue
            u = (x + 0.5 - xl) / max(w, 1)
            ph = (u * (3 + 2 * t)) % 1.0
            tone = 2
            if u < 0.18:
                tone = 3
            elif u > 0.82:
                tone = 1
            if w > 7 and t > 0.15:
                if ph < 0.18:
                    tone = 1
                elif ph < 0.34:
                    tone = 3
            if y < ymin + 2:
                tone = 1  # 어깨 아래 그늘
            cv.tone[y, x] = tone
    # 안감(앞에서 보일 때 가장자리 안쪽 색)
    if back_vis < -0.2:
        pass


def face_window(hx, hy, rx, yaw):
    """얼굴이 보이는 화면 x 범위(머리 둘레 ±68°)"""
    xs = []
    for k in range(-82, 83, 3):
        a = math.radians(k) + yaw
        if math.cos(a) > 0.02:
            xs.append(hx + rx * math.sin(a))
    if not xs:
        return None
    return min(xs), max(xs)


def draw_head(cv, h, hid, sk, cam, yaw, P):
    hp = cam(sk['head'])
    hx, hy, hz = hp
    hy -= 2.5 + (K['head'] - 1) * 9   # 목이 보이게 머리를 살짝 위로 (큰 머리는 더)
    s_, c_ = math.sin(yaw), math.cos(yaw)
    rx, ry = 10.2 * K['head'], 10.4 * K['head']
    st = h['style']
    hat = h.get('hat')
    # 뒷머리 (몸·머리 뒤 또는 앞)
    back_z = hz + (-9 if c_ > -0.25 else 9)
    draw_back_hair(cv, h, hx, hy, hz, rx, yaw, back_z)
    # 머리(얼굴): 턱이 살짝 좁아지는 타원
    jaw = s_ * 1.2

    def head_fn(X, Y):
        u = (X - hx - np.where(Y > hy, jaw * (Y - hy) / ry, 0)) / rx
        v = (Y - hy) / ry
        w = np.where(v > 0, 1 - 0.2 * v, 1.0)
        uu = u / w
        rr = uu * uu + v * v
        m = rr <= 1
        z = hz + 9.6 * np.sqrt(np.clip(1 - rr, 0, 1))
        t = np.full(X.shape, 2)
        l = uu * L2[0] + v * L2[1]
        t[(l < -0.55)] = 1
        return m, z, t
    cv.fill(hx - rx - 2, hy - ry - 1, hx + rx + 2, hy + ry + 1, head_fn, 'skin', HEAD)
    # 귀 (옆에서)
    if 0.25 < abs(s_) and c_ > -0.85:
        ex = hx - s_ * rx * 0.25 * (1 if c_ > 0 else -1) - (s_ * 1.5)
        ex = hx + rx * math.sin(yaw - math.copysign(math.pi / 2, s_)) * 0.92
        ex = hx - math.copysign(1, s_) * rx * 0.15 * 0 + rx * math.sin(yaw + (-math.pi / 2 if s_ > 0 else math.pi / 2))
    # 얼굴
    draw_face(cv, h, hx, hy, hz, rx, ry, yaw, P)
    # 머리카락 덮개
    if hat != 'helm':
        draw_hair_cap(cv, h, hx, hy, hz, rx, ry, yaw)
    draw_hat(cv, h, hx, hy, hz, rx, ry, yaw)


def bang_line(hx, hy, rx, yaw, style):
    """앞머리 아래 끝(화면 y) 함수: V자 끝 여러 개"""
    angs = [-62, -40, -18, 4, 26, 48, 66]
    lens = {'bob': [2.0, 3.6, 2.8, 4.2, 3.0, 3.8, 2.0], 'pony': [1.6, 3.2, 2.0, 3.8, 2.4, 3.2, 1.6],
            'short': [1.2, 2.4, 1.8, 2.6, 1.8, 2.2, 1.2], 'side': [2.0, 3.0, 4.0, 2.6, 3.6, 2.6, 2.4],
            'long': [2.2, 3.6, 2.6, 4.2, 2.8, 3.8, 2.4], 'spiky': [2.4, 4.0, 2.2, 4.6, 2.4, 4.0, 2.2]}[style]
    base = hy - 2.2
    tips = []
    for a, l in zip(angs, lens):
        aa = math.radians(a) + yaw
        vis = math.cos(aa)
        if vis > 0.05:
            tips.append((hx + rx * 1.02 * math.sin(aa), l * (0.5 + 0.5 * vis), 2.6 * max(vis, 0.35) + 0.8))

    def f(X):
        y = np.full(np.shape(X), base, float)
        for xk, l, hw in tips:
            y = np.maximum(y, base + l * np.clip(1 - np.abs(X - xk) / hw, 0, 1))
        return y
    return f


def draw_hair_cap(cv, h, hx, hy, hz, rx, ry, yaw):
    st = h['style']
    s_, c_ = math.sin(yaw), math.cos(yaw)
    cx, cy = hx - s_ * 0.8, hy - 1.6
    Rx, Ry = rx + 1.7, ry + 1.5
    win = face_window(hx, hy, rx * 0.96, yaw)
    bl = bang_line(hx, hy, rx, yaw, st)
    short = st in ('spiky', 'short')
    side_len = {'bob': hy + 8.5, 'pony': hy + 5.5, 'side': hy + 6.5, 'long': hy + 9, 'short': hy + 2.5, 'spiky': hy + 3}[st]
    if short:
        side_len += 5.5 * max(0.0, -c_)   # 뒤통수는 목덜미까지 덮음
    # 정수리(가닥이 퍼지는 점): 뒤쪽 위
    crx, cry = hx - s_ * 4.0, hy - 8.5 - (0 if c_ > 0 else 1.5)

    def fn(X, Y):
        u = (X - cx) / Rx
        v = (Y - cy) / Ry
        rr = u * u + v * v
        m = rr <= 1
        # 얼굴 창: 앞머리 아래 · 얼굴 범위 안은 비움
        if win is not None:
            inwin = (X >= win[0]) & (X <= win[1]) & (Y > bl(X))
            m &= ~inwin
        # 옆·뒤 길이
        m &= Y <= side_len + np.abs(np.sin((X - hx) * 0.9)) * 1.2
        z = hz + 11.0 * np.sqrt(np.clip(1 - rr, 0, 1)) + 0.5
        # 명암: 정수리에서 퍼지는 가닥
        ang = np.arctan2(Y - cry, X - crx)
        dist = np.sqrt((X - crx) ** 2 + (Y - cry) ** 2)
        k = 7.0
        ph = (ang * k / math.pi + yaw * k / math.pi * 0.6) % 1.0
        l = u * L2[0] + v * L2[1]
        t = np.full(X.shape, 2)
        t[l > 0.18] = 3
        t[l < -0.42] = 1
        t[(ph < 0.16) & (dist > 3.5)] = np.maximum(t[(ph < 0.16) & (dist > 3.5)] - 1, 1)
        # 천사링: 머리 위쪽 띠, 빛 쪽
        ring = (rr > 0.38) & (rr < 0.62) & (v < -0.05) & (l > -0.25) & (ph > 0.3) & (ph < 0.8)
        t[ring] = 4
        # 아래 끝 가까이는 그늘
        low = Y > side_len - 1.5
        t[low] = np.minimum(t[low], 1)
        mid = (Y > hy + 2.5) & ~low
        t[mid] = np.minimum(t[mid], 2)
        return m, z, t
    cv.fill(cx - Rx - 1, cy - Ry - 1, cx + Rx + 1, side_len + 3, fn, 'hair', HAIR)
    # 앞머리 가닥 사이 그늘선 (끝 V 사이)
    # 옆머리(구레나룻/옆 가닥): 얼굴 양옆
    if not short:
        for side in (-1, 1):
            a = side * math.radians(84) + yaw
            vis = math.cos(a)
            if vis < -0.3:
                continue
            x0 = hx + rx * 1.0 * math.sin(a)
            tip_y = hy + (9.5 if st in ('bob', 'long') else 7.5)
            w = 2.6 if vis > 0 else 1.8
            z = hz + (6 if vis > 0 else -4)
            pts = [(x0 - w, hy - 3), (x0 + w, hy - 3), (x0 + w * 0.6, tip_y - 2), (x0 + side * 0.5, tip_y), (x0 - w * 0.6, tip_y - 2)]
            cv.poly(pts, z, 'hair', HAIR, tone=2)
            # 가닥 명암
            for y in range(int(hy - 2), int(tip_y)):
                cv.px(x0 - w * 0.5, y, 'hair', 3, [HAIR])
                cv.px(x0 + w * 0.5, y, 'hair', 1, [HAIR])
    if st == 'spiky':
        spikes = [(-80, 9), (-55, 11), (-28, 12), (0, 13), (28, 12), (55, 11), (80, 9), (125, 9), (160, 8), (-125, 9), (-160, 8)]
        for a_deg, ln in spikes:
            a = math.radians(a_deg)
            # 머리 둘레 위쪽에서 바깥으로 뻗는 가시: 화면 각도
            sx = math.sin(a + yaw)
            vis = math.cos(a + yaw)
            bx = cx + Rx * 0.78 * sx
            by = cy - Ry * 0.55 - (1 - abs(sx)) * 2.5
            dx = sx * 0.9
            dy = -0.75
            nrm = math.hypot(dx, dy)
            dx, dy = dx / nrm, dy / nrm
            tip = (bx + dx * ln * 0.6, by + dy * ln * 0.6)
            px_, py_ = -dy, dx
            w = 2.8
            z = hz + 6 * vis
            cv.poly([(bx + px_ * w, by + py_ * w), tip, (bx - px_ * w, by - py_ * w)], z, 'hair', HAIR, tone=2)
            # 가시 명암: 빛 쪽 절반 밝게
            for k in range(1, int(ln * 0.6)):
                x = bx + dx * k
                y = by + dy * k
                cv.px(x - 0.8, y, 'hair', 3, [HAIR])
                cv.px(x + 0.9, y, 'hair', 1, [HAIR])
    # 앞머리 가닥 사이 선: 가닥 경계에 짧은 그늘
    if win is not None:
        for a_deg in (-29, -7, 15, 37, 57, -51):
            a = math.radians(a_deg) + yaw
            if math.cos(a) < 0.25:
                continue
            x = hx + rx * 1.02 * math.sin(a)
            y1 = float(bl(np.array([x]))[0])
            for y in range(int(y1 - 4), int(y1)):
                cv.px(x, y, 'hair', 1, [HAIR])
    # 앞머리 아래 얼굴 그늘 (한 줄)
    if win is not None:
        for x in range(int(win[0]), int(win[1]) + 1):
            y = int(float(bl(np.array([x + 0.5]))[0])) + 1
            if 0 <= y < N and cv.part[y, x] == HEAD and cv.tone[y, x] >= 2:
                cv.tone[y, x] = 1


def draw_back_hair(cv, h, hx, hy, hz, rx, yaw, z):
    st = h['style']
    s_, c_ = math.sin(yaw), math.cos(yaw)
    bx = hx - s_ * 1.6
    if st in ('bob', 'long', 'side', 'pony'):
        bottom = {'bob': hy + 10, 'long': hy + 36, 'side': hy + 8, 'pony': hy + 6}[st] + cv.lag * (1.4 if st == 'long' else 0.8)
        W0 = rx + 1.8
        W1 = rx + (-1.0 if st == 'long' else 2.2)

        K = {'bob': 6, 'long': 6, 'side': 5, 'pony': 5}[st]
        tipL = {'bob': 2.5, 'long': 5.0, 'side': 2.0, 'pony': 2.0}[st]
        var = [0.0, 1.6, 0.4, 2.0, 0.8, 1.4, 0.2, 1.8]

        def fn(X, Y):
            t = np.clip((Y - (hy - 4)) / max(bottom - (hy - 4), 1), 0, 1)
            W = W0 + (W1 - W0) * t
            u = (X - bx) / W
            # 가닥(clump): 폭을 K칸으로 나눔, 몸 돌림에 따라 살짝 밀림
            g = (u + 1) / 2 * K + yaw * 0.6
            ci = np.floor(g).astype(int)
            q = g - ci
            vv = np.array(var)[ci % len(var)]
            tip = bottom - vv - np.abs(q - 0.5) * 2 * tipL
            m = (np.abs(u) <= 1) & (Y >= hy - 4) & (Y <= tip)
            zz = z - (Y - hy) * SLOPE + 2 * np.sqrt(np.clip(1 - u * u, 0, 1))
            tt = np.full(X.shape, 2)
            tt[q < 0.3] = 3
            tt[q > 0.78] = 1
            tt[u < -0.7] = np.maximum(tt[u < -0.7], 3)
            tt[u > 0.7] = np.minimum(tt[u > 0.7], 1)
            # 아래 끝은 한 단 어둡게, 긴 머리는 위쪽에 천사링
            tt[(Y > tip - 2) & (tt > 1)] -= 1
            if st == 'long':
                ring = (np.abs(Y - (hy + 2 + np.abs(u) * 1.5)) < 0.8) & (q > 0.2) & (q < 0.75) & (u < 0.5)
                tt[ring & (c_ < -0.2)] = 4
                ring2 = (np.abs(Y - (hy + 14)) < 0.6) & (q < 0.45) & (u < 0.2)
                tt[ring2 & (c_ < -0.2)] = 3
            return m, zz, tt
        cv.fill(bx - W1 - 3, hy - 5, bx + W1 + 3, bottom + 1, fn, 'hair', HAIR)
    if st == 'pony':
        # 뒤통수 위쪽에서 흘러내리는 묶은 머리
        ax = hx - s_ * rx * 0.95
        ay = hy - 5
        sway = -s_ * 2.5
        pts = [(ax, ay), (ax + sway * 0.6 + cv.lag * 0.4, ay + 8), (ax + sway + cv.lag, ay + 17 + cv.lag * 0.6)]
        zz = hz + (-8 if c_ > -0.3 else 10)
        z1, z2 = zz - 8 * SLOPE, zz - 17 * SLOPE
        cv.capsule(pts[0], pts[1], 3.4, 3.0, zz, z1, 'hair', HAIR)
        cv.capsule(pts[1], pts[2], 3.0, 0.8, z1, z2, 'hair', HAIR)
        for y in range(int(ay + 2), int(ay + 15), 3):
            t = (y - ay) / 17
            cv.px(ax + sway * t + 0.5, y, 'hair', 1, [HAIR])
        cv.ellipse((ax, ay, 0), 1.8, 1.6, zz + 3, 0.5, 'accent', HAIR)
    if st == 'side':
        a = -math.pi / 2 + yaw      # 캐릭터 오른쪽(화면에서 정면일 때 왼쪽)
        ax = hx + (rx + 1) * math.sin(a)
        ay = hy - 4
        vis = math.cos(a)
        zz = hz + 7 * vis
        out = math.copysign(1, math.sin(a)) if abs(math.sin(a)) > 0.2 else 0
        pts = [(ax, ay), (ax + out * 3.5, ay + 8), (ax + out * 3 + cv.lag * 0.8, ay + 18 + cv.lag * 0.6)]
        z1, z2 = zz - 8 * SLOPE, zz - 18 * SLOPE
        cv.capsule(pts[0], pts[1], 3.6, 3.2, zz, z1, 'hair', HAIR)
        cv.capsule(pts[1], pts[2], 3.2, 0.8, z1, z2, 'hair', HAIR)
        for y in range(int(ay + 3), int(ay + 16), 3):
            t = (y - ay) / 18
            cv.px(ax + out * 3.3 * min(1, t * 2) + 0.6, y, 'hair', 1, [HAIR])
        cv.ellipse((ax, ay, 0), 1.9, 1.7, zz + 3, 0.5, 'accent', HAIR)


def draw_face(cv, h, hx, hy, hz, rx, ry, yaw, P):
    s_, c_ = math.sin(yaw), math.cos(yaw)
    if c_ < -0.4:
        return
    F = [HEAD]
    eyes = P['eyes']
    mood = {'attack': 'fierce', 'skill': 'fierce', 'hit': 'hurt', 'walk': 'calm', 'idle': 'smile'}
    expr = P.get('_expr', 'calm')
    ex_y = int(round(hy - 0.2))
    for side in (-1, 1):
        a = side * math.radians(27) + yaw
        vis = math.cos(a)
        if vis < 0.2:
            continue
        w = 4 if vis > 0.78 else (3 if vis > 0.5 else 2)
        x = hx + rx * 0.9 * math.sin(a) - (math.copysign(1.2, s_) if w == 2 else 0)
        # 눈의 바깥쪽: 화면에서 얼굴 가장자리 쪽
        outer = -1 if math.sin(a) < math.sin(yaw) else 1
        x0 = int(round(x - (w - 1) / 2))
        draw_eye(cv, x0, ex_y, w, outer, eyes, F)
        # 볼터치
        if vis > 0.4 and eyes != 'hurt':
            bx = x0 + (w // 2) + outer * 1
            cv.px(bx, ex_y + 6, 'blush', 2, F)
            cv.px(bx + outer, ex_y + 6, 'blush', 2, F)
        # 눈썹 (앞머리 위로 살짝): 화날 때 안쪽이 내려감
        if eyes in ('fierce', 'hurt') or P.get('brow'):
            pass
    # 코 (옆에서는 실루엣 밖으로 한 칸)
    nx = hx + rx * 0.98 * math.sin(yaw)
    cv.px(nx + (1 if s_ > 0.3 else 0), ex_y + 5, 'skin', 1, F)
    if abs(s_) > 0.75:
        sg = 1 if s_ > 0 else -1
        edge = hx + sg * (rx + 0.2)
        cv.px(edge, ex_y + 4, 'skin', 2, None, z=hz + 12)
        cv.part[int(ex_y + 4), int(round(edge))] = HEAD
    # 입
    mx = hx + rx * 0.9 * math.sin(yaw) - s_ * 0.5
    my = ex_y + 7
    mouth = P.get('mouth', 'calm')
    if mouth == 'open':
        for dx, dy, t in ((-1, 0, 0), (0, 0, 0), (1, 0, 0), (-1, 1, 0), (0, 1, 2), (1, 1, 0), (0, -0, 0)):
            cv.px(mx + dx * (1 if c_ > 0.5 else 0.5), my + dy, 'mouth', t, F)
        cv.px(mx, my + 1, 'mouth', 2, F)
    elif mouth == 'smile':
        cv.px(mx - 1, my, 'mouth', 1, F); cv.px(mx, my + 1, 'mouth', 1, F); cv.px(mx + 1, my, 'mouth', 1, F)
    elif mouth == 'hurt':
        cv.px(mx - 1, my + 1, 'mouth', 0, F); cv.px(mx, my, 'mouth', 0, F); cv.px(mx + 1, my + 1, 'mouth', 0, F)
    elif mouth == 'shout':
        for dx in (-1, 0, 1):
            cv.px(mx + dx, my, 'mouth', 0, F)
            cv.px(mx + dx, my + 1, 'mouth', 2 if dx == 0 else 0, F)
    else:
        cv.px(mx, my, 'mouth', 1, F); cv.px(mx + (1 if s_ >= 0 else -1), my, 'mouth', 2, F)


def draw_eye(cv, x0, y0, w, outer, state, F):
    """눈 한 쪽. w=4(정면) 3(비스듬) 2(거의 옆). outer: 바깥쪽 방향(-1 왼쪽, 1 오른쪽)"""
    def put(i, j, mat, t):
        cv.px(x0 + i, y0 + j, mat, t, F)
    if state in ('blink', 'shut'):
        # 감은 눈: 아래로 휜 선 + 속눈썹
        for i in range(w):
            put(i, 2 + (1 if 0 < i < w - 1 else 0), 'ink', 0)
        put(-1 if outer < 0 else w, 1, 'ink', 0)
        return
    if state == 'hurt':
        # > < 모양
        pts = ((0, 0), (1, 1), (2, 2), (1, 3), (0, 4)) if outer < 0 else ((2, 0), (1, 1), (0, 2), (1, 3), (2, 4))
        for i, j in pts:
            if i < max(w, 3):
                put(i, j, 'ink', 0)
        return
    inner = -outer
    fierce = state == 'fierce'
    # 윗 속눈썹 (바깥쪽이 한 칸 위로 삐침)
    for i in range(w):
        put(i, 0, 'ink', 0)
    oi = w if outer > 0 else -1
    put(oi, 0, 'ink', 0)
    put(oi, -1, 'ink', 0)
    if fierce:
        # 안쪽이 내려온 눈썹 선
        ii = -1 if outer > 0 else w
        put(ii, 0, 'ink', 0)
        for i in range(w):
            put(i, -2 + (1 if (i >= w - 2 if inner > 0 else i <= 1) else 0), 'brow', 0)
    # 홍채: 위 어둡고 아래 밝게, 동공, 하이라이트 2px
    # 홍채 6줄: 위 어둡고 아래로 밝아짐, 동공, 하이라이트 2×2
    for j, t in ((1, 0), (2, 1), (3, 2), (4, 3), (5, 4)):
        for i in range(w):
            if j == 5 and w >= 3 and (i == 0 or i == w - 1):
                continue
            put(i, j, 'eye', t)
    if w >= 3:
        pc = w // 2
        put(pc, 2, 'ink', 0)
        put(pc, 3, 'eye', 0)
        if w == 4:
            put(pc - 1 if outer > 0 else pc + 1 - 1, 2, 'eye', 0)
    # 하이라이트: 빛 쪽(왼쪽) 위 2×2, 아래 오른쪽 작은 점
    put(0, 1, 'eyew', 0)
    put(0, 2, 'eyew', 0)
    if w >= 3:
        put(1, 1, 'eyew', 0)
        put(w - 1, 4, 'eyew', 0)
    # 흰자 한 칸 (바깥쪽 눈꼬리)
    if w >= 3:
        put(w - 1 if outer > 0 else 0, 2, 'eyew', 0)
    # 아래 속눈썹 (바깥쪽 짧게)
    put(w - 1 if outer > 0 else 0, 6, 'skin', 0)


def draw_hat(cv, h, hx, hy, hz, rx, ry, yaw):
    hat = h.get('hat')
    s_, c_ = math.sin(yaw), math.cos(yaw)
    if hat in ('wizard', 'witch'):
        by = hy - 7.5
        bw = 16.5 if hat == 'witch' else 15.0
        bh = 4.6
        # 챙: 뒤 절반은 머리 뒤, 앞 절반은 머리 앞
        cv.ellipse((hx, by, 0), bw, bh, hz - 12, 0, 'outfit', HAT, clip=lambda X, Y: Y < by)
        cv.ellipse((hx, by, 0), bw, bh, hz + 14, 0, 'outfit', HAT, clip=lambda X, Y: Y >= by - 0.01)
        # 챙 명암: 아래 테두리 그늘, 위 빛
        # 원뿔
        lean = -s_ * (5 if hat == 'witch' else 3)
        tip = (hx + lean, hy - 26 if hat == 'witch' else hy - 24)
        base_w = 9.2
        mid = (hx + lean * 0.35, by - 8)
        pts = [(hx - base_w, by - 0.5), (mid[0] - 6.2, mid[1]), (tip[0] - 0.8 + lean * 0.15, tip[1]),
               (tip[0] + lean * 0.25 + 1.5, tip[1] + 2.5), (mid[0] + 6.2, mid[1]), (hx + base_w, by - 0.5)]
        cv.poly(pts, hz + 13, 'outfit', HAT)
        # 원뿔 명암: 왼쪽 밝게, 오른쪽 그늘, 주름 한 줄
        for y in range(int(tip[1]), int(by) + 1):
            for x in range(int(hx - base_w - 2), int(hx + base_w + 3)):
                if 0 <= x < N and 0 <= y < N and cv.part[y, x] == HAT and cv.z[y, x] >= hz + 12.9:
                    t = (y - tip[1]) / max(by - tip[1], 1)
                    cxl = tip[0] + (hx - tip[0]) * t
                    wl = 0.8 + (base_w - 0.8) * t
                    u = (x + 0.5 - cxl) / max(wl, 0.8)
                    cv.tone[y, x] = 3 if u < -0.35 else (1 if u > 0.4 else 2)
                    if -0.62 < u < -0.4 and 0.3 < t < 0.8:
                        cv.tone[y, x] = 4
        # 띠
        for y in (int(by - 2.5), int(by - 1.5)):
            for x in range(int(hx - base_w), int(hx + base_w) + 1):
                u = (x + 0.5 - hx) / base_w
                if abs(u) < 1.02:
                    cv.px(x, y, 'accent', 3 if u < -0.4 else (1 if u > 0.45 else 2), [HAT])
        # 챙 테두리 명암
        for x in range(int(hx - bw), int(hx + bw) + 1):
            u = (x + 0.5 - hx) / bw
            if abs(u) >= 1:
                continue
            yb = by + bh * math.sqrt(1 - u * u)
            cv.px(x, yb - 0.5, 'outfit', 1, [HAT])
            cv.px(x, yb - 1.5, 'outfit', 1 if u > 0.3 else 2, [HAT])
            yt = by - bh * math.sqrt(1 - u * u)
            cv.px(x, yt + 0.5, 'outfit', 3 if u < 0.2 else 2, [HAT])
    elif hat == 'helm':
        draw_helm(cv, h, hx, hy, hz, rx, ry, yaw)
    elif hat == 'halo':
        cx, cy = hx - s_ * 1.0, hy - 16.5

        def fn(X, Y):
            u = (X - cx) / 7.2
            v = (Y - cy) / 2.6
            rr = u * u + v * v
            m = (rr <= 1) & (rr >= 0.42)
            t = np.where(v < 0, 4, 2)
            t = np.where(u < -0.3, 4, t)
            return m, np.full(X.shape, hz + 20), t
        cv.fill(cx - 8, cy - 3, cx + 8, cy + 3, fn, 'halo', HAT)


def draw_helm(cv, h, hx, hy, hz, rx, ry, yaw):
    s_, c_ = math.sin(yaw), math.cos(yaw)
    cx, cy = hx, hy - 1.2
    Rx, Ry = rx + 1.6, ry + 1.4
    win = face_window(hx, hy, rx * 0.9, yaw)
    rim_y = hy - 1.5          # 이마 선
    back_low = hy + 6.5       # 뒤·옆 목 가리개 끝
    # 옆·뒤 머리카락(검은 머리)이 투구 아래로 살짝
    for side in (-1, 1):
        a = side * math.radians(80) + yaw
        vis = math.cos(a)
        if vis < -0.2:
            continue
        x0 = hx + rx * math.sin(a)
        cv.poly([(x0 - 2.4, hy - 1), (x0 + 2.4, hy - 1), (x0 + 1.5, hy + 6.5), (x0 - 1.5, hy + 5.5)], hz + 5 * vis, 'hair', HAIR)

    def fn(X, Y):
        u = (X - cx) / Rx
        v = (Y - cy) / Ry
        rr = u * u + v * v
        m = rr <= 1
        if win is not None:
            inwin = (X >= win[0]) & (X <= win[1]) & (Y > rim_y)
            m &= ~inwin
        m &= Y <= back_low
        z = hz + 11.5 * np.sqrt(np.clip(1 - rr, 0, 1)) + 1
        l = u * L2[0] + v * L2[1]
        t = np.full(X.shape, 2)
        t[l > 0.1] = 3
        t[l < -0.35] = 1
        t[l < -0.75] = 0
        # 금속 반사: 빛 쪽 굵은 하이라이트 + 반대쪽 반사광
        t[(l > 0.42) & (l < 0.7) & (rr < 0.8)] = 4
        t[(l < -0.5) & (rr > 0.75)] = 2
        return m, z, t
    cv.fill(cx - Rx - 1, cy - Ry - 1, cx + Rx + 1, back_low + 1, fn, 'steel', HAT)
    # 아래 테 (금 띠): 투구 아래쪽 가장자리를 따라
    for x in range(int(cx - Rx) - 1, int(cx + Rx) + 2):
        col = [y for y in range(int(cy - Ry), int(back_low) + 2) if 0 <= y < N and 0 <= x < N and cv.part[y, x] == HAT]
        if not col:
            continue
        yb = max(col)
        u = (x + 0.5 - cx) / Rx
        t = 3 if u < -0.35 else (1 if u > 0.45 else 2)
        cv.px(x, yb, 'trim', t, [HAT])
        cv.px(x, yb - 1, 'trim', min(4, t + 1) if (x % 3 == 0) else t, [HAT])
    # 이마 테두리 (얼굴 창 위쪽)
    if win is not None:
        for x in range(int(win[0]), int(win[1]) + 1):
            cv.px(x, rim_y, 'trim', 2, [HAT])
            cv.px(x, rim_y - 1, 'trim', 3, [HAT])
    # 가운데 볏(앞→정수리→뒤): 머리 둘레 세로 큰 원
    for k in range(-40, 200, 3):
        t = math.radians(k)
        # 로컬: (0, cos t, sin t) → 화면 x: sin(yaw)*sin t, y: -cos t
        depth = math.sin(t) * c_
        x = cx + Rx * 0.98 * math.sin(t) * s_
        y = cy - Ry * 0.98 * math.cos(t)
        if depth < -0.25 and k > 5:
            continue
        if y > back_low - 1:
            continue
        for dx in (-1, 0, 1) if abs(s_) < 0.6 else (0, 1):
            tt = 3 if dx < 0 else (1 if dx > 0 else 2)
            cv.px(x + dx, y, 'trim', tt, [HAT])
    # 리벳 점
    for k in (-50, 50):
        a = math.radians(k) + yaw
        if math.cos(a) > 0.2:
            cv.px(cx + Rx * 0.92 * math.sin(a), hy + 0.5 if False else rim_y - 3, 'trim', 4, [HAT])
    # 코 가리개
    if c_ > 0.3:
        nx = hx + rx * math.sin(yaw)
        for y in range(int(rim_y), int(rim_y + 4)):
            cv.px(nx, y, 'trim', 2, [HEAD, HAT], z=hz + 14)
            if c_ > 0.7:
                cv.px(nx + 1, y, 'trim', 1, [HEAD, HAT], z=hz + 14)


def draw_weapon(cv, h, P, sk, cam):
    w = h['weapon']
    s, e, hand, f = sk['armL']
    dv = weapon_dir(h, P, sk)
    Hn = cam(hand)
    at = lambda t: cam(hand + dv * t)
    if w == 'sword':
        g0, g1 = at(-3), at(2)
        cv.capsule(g0, g1, 1.1, 1.1, g0[2], g1[2], 'wood', WPN)
        # 날: 빛 쪽 한 줄은 가장 밝게
        b0, b1 = at(2.5), at(21)
        cv.capsule(b0, b1, 1.5, 1.2, b0[2], b1[2], 'metal', WPN, shiny=True)
        tp = at(24)
        cv.capsule(b1, tp, 1.2, 0.3, b1[2], tp[2], 'metal', WPN, shiny=True)
        # 가드
        side = np.cross(dv, sk['Rt'] @ v3(0, 0, 1))
        if np.linalg.norm(side) < 0.2:
            side = np.cross(dv, sk['Rt'] @ v3(1, 0, 0))
        side /= np.linalg.norm(side)
        ga, gb = cam(hand + dv * 2.2 + side * 3.8), cam(hand + dv * 2.2 - side * 3.8)
        cv.capsule(ga, gb, 1.0, 1.0, max(ga[2], gb[2]) + 0.5, max(ga[2], gb[2]) + 0.5, 'gold', WPN, shiny=True)
    elif w == 'spear':
        a0, a1 = at(-14), at(24)
        cv.capsule(a0, a1, 1.0, 1.0, a0[2], a1[2], 'wood', WPN)
        t0, t1 = at(23), at(32)
        cv.capsule(t0, t1, 2.3, 0.3, t0[2] + 0.3, t1[2], 'metal', WPN, shiny=True)
        r0, r1 = at(22), at(23.5)
        cv.capsule(r0, r1, 1.6, 1.6, r0[2] + 0.6, r1[2] + 0.6, 'trim', WPN)
    elif w in ('staff', 'ice', 'star'):
        a0, a1 = at(-10), at(19)
        cv.capsule(a0, a1, 1.0, 1.0, a0[2], a1[2], 'gold' if w == 'star' else 'wood', WPN)
        c = at(22.5)
        if w == 'staff':
            r0, r1 = at(18.5), at(20)
            cv.capsule(r0, r1, 1.7, 1.7, r0[2] + 0.5, r1[2] + 0.5, 'gold', WPN)
            cv.ellipse(c, 3.0, 3.0, c[2], 2.5, 'accent', WPN, shiny=True)
        elif w == 'ice':
            pts = [(c[0], c[1] - 5), (c[0] + 2.6, c[1]), (c[0], c[1] + 4), (c[0] - 2.6, c[1])]
            cv.poly(pts, c[2] + 1, 'accent', WPN, tone=3)
            cv.px(c[0] - 1, c[1] - 2, 'accent', 4, [WPN]); cv.px(c[0] - 1, c[1] - 1, 'accent', 4, [WPN])
            cv.px(c[0] + 1, c[1] + 1, 'accent', 1, [WPN]); cv.px(c[0] + 1, c[1] + 2, 'accent', 1, [WPN])
        else:
            for dx, dy in ((0, -5), (5, 0), (0, 5), (-5, 0)):
                cv.capsule(c, (c[0] + dx, c[1] + dy), 1.4, 0.4, c[2] + 1, c[2] + 1, 'gold', WPN, shiny=True)
            cv.ellipse(c, 1.8, 1.8, c[2] + 2, 0.5, 'white', WPN, flat=True)
    elif w == 'fan':
        c = at(2)
        ang0 = math.atan2(at(6)[1] - Hn[1], at(6)[0] - Hn[0])

        def fn(X, Y):
            dx, dy = X - Hn[0], Y - Hn[1]
            r = np.sqrt(dx * dx + dy * dy)
            a = np.arctan2(dy, dx) - ang0
            a = (a + np.pi) % (2 * np.pi) - np.pi
            m = (r <= 8) & (r >= 1.5) & (np.abs(a) < 1.0)
            t = np.where(((a + 1) * 3.2).astype(int) % 2 == 0, 3, 2)
            t = np.where(r > 7, 1, t)
            return m, np.full(X.shape, Hn[2] + 3), t
        cv.fill(Hn[0] - 9, Hn[1] - 9, Hn[0] + 9, Hn[1] + 9, fn, 'accent', WPN)
    elif w == 'bow':
        Rt = sk['Rt']
        bd = dv if P['wpn'] in ('smear', 'strike', 'back') else Rt @ v3(0, 0, 1)
        axis = Rt @ v3(0, 1, 0)
        axis = axis - bd * (axis @ bd)
        axis /= np.linalg.norm(axis)
        pts = [cam(hand + axis * t + bd * (3.4 * (1 - (t / 13) ** 2))) for t in np.linspace(-13, 13, 9)]
        for a, b in zip(pts[:-1], pts[1:]):
            cv.capsule(a, b, 1.1, 1.1, a[2], b[2], 'wood', WPN)
        cv.px(pts[4][0], pts[4][1], 'gold', 3, [WPN])
        pull = 4.5 if P['wpn'] in ('back', 'smear') else 0
        mid = cam(hand - bd * pull)
        cv.capsule(pts[0], mid, 0.4, 0.4, pts[0][2] - 0.5, mid[2] - 0.5, 'string', WPN, band=False)
        cv.capsule(mid, pts[-1], 0.4, 0.4, mid[2] - 0.5, pts[-1][2] - 0.5, 'string', WPN, band=False)
        if pull:
            ar0, ar1 = mid, cam(hand + bd * 9)
            cv.capsule(ar0, ar1, 0.5, 0.5, ar0[2] + 1, ar1[2] + 1, 'wood', WPN, band=False)
            t0, t1 = ar1, cam(hand + bd * 12)
            cv.capsule(t0, t1, 1.2, 0.2, t0[2] + 1, t1[2] + 1, 'metal', WPN)
    elif w == 'shield':
        Rt = sk['Rt']
        fw = Rt @ v3(0, 0, 1)
        off = 3.5 if P['wpn'] in ('smear', 'strike') else 1.0
        c3 = e + (hand - e) * 0.4 + fw * off + Rt @ v3(2.0, 0, 0)
        c = cam(c3)
        # 방패 면이 보이는 정도(앞 방향과 카메라)
        fw_s = cam(c3 + fw * 3) - c
        nrm = (cv_yaw := math.atan2(fw_s[0], -fw_s[2] if abs(fw_s[2]) > 1e-6 else 1e-6))
        facing = max(0.28, abs(math.cos(math.atan2(fw_s[0], 3.0 * 0.9))))
        rx = 7.0 * facing + 1.2
        back = fw_s[2] < 0  # 방패 뒷면
        cv.ellipse(c, rx, 9.0, c[2] + 2, 1.5, 'gold', WPN, shiny=not back)
        if not back:
            cv.ellipse(c, max(1.2, rx * 0.36), 6.2, c[2] + 3.6, 0.5, 'metal', WPN, shiny=True)
            # 테두리 강조
            for k in range(0, 360, 30):
                a = math.radians(k)
                if -150 < k - 180 < -30 or True:
                    x = c[0] + (rx - 1.2) * math.cos(a)
                    y = c[1] + 7.8 * math.sin(a)
                    if math.cos(a) < 0 and math.sin(a) < 0.3:
                        cv.px(x, y, 'gold', 4, [WPN])
        else:
            cv.capsule((c[0], c[1] - 4), (c[0], c[1] + 4), 1.0, 1.0, c[2] + 3, c[2] + 3, 'wood', WPN)


def draw_fx(cv, h, P, sk, cam):
    w = h['weapon']
    s, e, hand, f = sk['armL']
    length = {'sword': 24, 'spear': 31, 'staff': 22, 'star': 22, 'ice': 22, 'fan': 9, 'bow': 0, 'shield': 10}[w]
    Hn = cam(hand)
    if P['wpn'] in ('smear', 'strike') and length:
        # 잔상: 뒤 → 앞으로 휘두른 궤적을 초승달 모양으로. 앞쪽 끝은 하얗고 뒤로 갈수록 색·점선
        da = weapon_dir(h, dict(P, wpn='back'), sk)
        db = weapon_dir(h, dict(P, wpn=P['wpn']), sk)
        steps = 22
        k_end = 1.0 if P['wpn'] == 'smear' else 1.0
        k_start = 0.0 if P['wpn'] == 'smear' else 0.55
        pts_o, pts_i = [], []
        for i in range(steps + 1):
            k = k_start + (k_end - k_start) * i / steps
            dvv = da * (1 - k) + db * k
            dvv /= np.linalg.norm(dvv)
            po = cam(hand + dvv * length * 1.02)
            thick = 0.18 + 0.32 * (i / steps)
            pi = cam(hand + dvv * length * (1.0 - thick))
            pts_o.append(po)
            pts_i.append(pi)
        zf = Hn[2] + 30
        for i in range(steps):
            a, b = pts_o[i], pts_o[i + 1]
            ai, bi = pts_i[i], pts_i[i + 1]
            lead = i / steps
            quad = [(a[0], a[1]), (b[0], b[1]), (bi[0], bi[1]), (ai[0], ai[1])]
            if lead < 0.35:
                # 꼬리: 점선처럼 듬성듬성
                if i % 2:
                    continue
                cv.poly(quad, zf, 'fxa', FX, tone=1)
            elif lead < 0.75:
                cv.poly(quad, zf, 'fxa', FX, tone=2)
            else:
                cv.poly(quad, zf, 'fxw', FX, tone=2)
        # 바깥 가장자리 흰 선
        for i in range(int(steps * 0.4), steps + 1):
            cv.px(pts_o[i][0], pts_o[i][1], 'fxw', 2, None, z=zf + 1)
        if P['wpn'] == 'strike':
            # 타격 지점 반짝
            tip = pts_o[-1]
            for dx, dy in ((0, -3), (0, 3), (-3, 0), (3, 0), (0, -2), (0, 2), (-2, 0), (2, 0)):
                cv.px(tip[0] + dx, tip[1] + dy, 'fxw', 2, None, z=zf + 2)
    tipd = hand + weapon_dir(h, P, sk) * (22 if w not in ('bow', 'shield', 'fan') else 6)
    T = cam(tipd)
    tx, ty = T[0], T[1]
    zf = T[2] + 30
    if P['fx'] == 'charge0':
        for dx, dy in ((-5, 0), (5, 0), (0, -5), (0, 5), (-4, -4), (4, 4)):
            cv.px(tx + dx, ty + dy, 'fxa', 2, None, z=zf)
    elif P['fx'] == 'charge1':
        for ang in range(0, 360, 45):
            a = math.radians(ang)
            for r in (3, 4, 5):
                cv.px(tx + math.cos(a) * r, ty + math.sin(a) * r, 'fxw' if r < 5 else 'fxa', 2, None, z=zf)
        cv.px(tx, ty, 'fxw', 2, None, z=zf)
    elif P['fx'] == 'burst':
        for ang in range(0, 360, 30):
            a = math.radians(ang)
            for r in (4, 5, 6, 8, 9):
                if (ang // 30 + r) % 2 == 0:
                    cv.px(tx + math.cos(a) * r, ty + math.sin(a) * r, 'fxw' if r < 7 else 'fxa', 2, None, z=zf)
        cv.ellipse((tx, ty, 0), 2.5, 2.5, zf, 0, 'fxw', FX, flat=True)
    elif P['fx'] == 'fade':
        for dx, dy in ((-6, -2), (4, -5), (6, 3), (-3, 5)):
            cv.px(tx + dx, ty + dy, 'fxa', 2, None, z=zf)


# ---------------- 표정 ----------------
def expression(anim, f, P):
    if anim == 'attack':
        P['eyes'] = 'fierce' if P['eyes'] == 'open' else P['eyes']
        P['mouth'] = 'shout' if f in (1, 2) else 'calm'
    elif anim == 'skill':
        if P['eyes'] == 'open':
            P['eyes'] = 'fierce'
        P['mouth'] = 'shout' if f == 2 else ('calm' if f != 1 else 'calm')
    elif anim == 'hit':
        P['eyes'] = 'hurt' if f == 0 else 'shut'
        P['mouth'] = 'hurt'
    elif anim == 'idle':
        # 숨쉬기: 골반·다리는 그대로, 가슴·어깨·머리가 오르내림(1~2px)
        # 머리카락 끝·망토·옷자락은 한 박자 늦게 따라옴(lag, px). 3번 칸은 숨 내쉬며 눈 깜빡임
        #  (게임에서는 0,1,2,1,0 …을 여러 번 돌고 가끔만 3번 칸을 넣어 깜빡임이 드물게 나옴)
        P['breathe'] = [0.0, 1.3, 2.2, 1.3][f]
        P['bob'] = 0.0
        P['lag'] = [0.8, -0.8, -0.7, 0.7][f]
        P['ap'] = (4 - P['breathe'] * 0.8, 6 - P['breathe'] * 0.8)
        P['aa'] = (10 + P['breathe'] * 0.6, 12 + P['breathe'] * 0.6)
        P['eyes'] = 'blink' if f == 3 else 'open'
        P['mouth'] = 'calm'
    return P


_pose = pose


def pose2(anim, f):
    return expression(anim, f, _pose(anim, f))


def frame(hid, d, anim, f):
    global pose
    img = None
    P = pose2(anim, f)
    # draw() 안에서 pose를 다시 부르므로 그대로 넘기기 위해 잠깐 바꿈
    import sd3d
    saved = globals()['pose']
    globals()['pose'] = lambda a, ff: P
    try:
        img = draw(hid, d, anim, f)
    finally:
        globals()['pose'] = saved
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
        q = im.quantize(colors=min(256, len(colors) if colors else 256), method=Image.FASTOCTREE, dither=Image.NONE)
        q.save(path, optimize=True)
        print(hid, os.path.getsize(path) // 1024, 'KB', len(colors) if colors else '>4096', 'colors')


if __name__ == '__main__':
    main()
