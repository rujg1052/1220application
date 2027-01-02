#!/usr/bin/env python3
"""전투 맵 꾸미기 그림 (바닥 변화·나무·덤불·소품·횃불 등)

- art/deco64.png : 64×64 칸 (게임에서는 타일 1칸=32로 줄여 그림) 바닥·작은 소품
- art/deco128.png: 128×160 칸 큰 나무·기둥
명암은 왼쪽 위 빛 · 4~5단 + 색 외곽선(바깥만). 나뭇잎은 동그란 덩어리를 겹쳐 가장자리에 잎 모양 요철
사용: python3 scripts/make-battle-deco.py  (numpy, Pillow 필요) → 다시 npm run art
"""
import math
import os

import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
rng = np.random.default_rng(7)
LX, LY = -0.62, -0.78


def hexc(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) for i in (0, 2, 4)], float)


def ramp(*hs):
    return [hexc(h) for h in hs]


def noise2(w, h, scale, seed, wrap=False):
    """값 노이즈. wrap=True면 가로·세로로 이어 붙여도 이음매가 없음(타일용)"""
    r = np.random.default_rng(seed)
    gw, gh = int(round(w / scale)), int(round(h / scale))
    if not wrap:
        gw, gh = gw + 3, gh + 3
    g = r.random((gh, gw))
    ys, xs = np.mgrid[0:h, 0:w]
    xs = xs * (gw / w if wrap else 1 / scale)
    ys = ys * (gh / h if wrap else 1 / scale)
    x0, y0 = xs.astype(int), ys.astype(int)
    fx, fy = xs - x0, ys - y0
    fx = fx * fx * (3 - 2 * fx)
    fy = fy * fy * (3 - 2 * fy)
    x1, y1 = x0 + 1, y0 + 1
    if wrap:
        x0, x1, y0, y1 = x0 % gw, x1 % gw, y0 % gh, y1 % gh
    a = g[y0, x0] * (1 - fx) + g[y0, x1] * fx
    b = g[y1, x0] * (1 - fx) + g[y1, x1] * fx
    return a * (1 - fy) + b * fy


class Img:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.c = np.zeros((h, w, 3))
        self.a = np.zeros((h, w), bool)
        self.out = np.zeros((h, w), bool)   # 외곽선 넣을 곳
        self.oc = np.zeros((h, w, 3))

    def put(self, mask, col, outline=None):
        self.c[mask] = col[mask] if col.ndim == 3 else col
        self.a |= mask
        if outline is not None:
            self.out[mask] = True
            self.oc[mask] = outline[mask] if np.ndim(outline) == 3 else outline

    def finish(self, outline=True):
        img = np.zeros((self.h, self.w, 4), np.uint8)
        c = self.c.copy()
        if outline:
            tr = ~self.a
            pad = np.pad(tr, 1, constant_values=True)
            edge = self.a & (pad[:-2, 1:-1] | pad[2:, 1:-1] | pad[1:-1, :-2] | pad[1:-1, 2:]) & self.out
            c[edge] = self.oc[edge]
        img[..., :3] = np.clip(c, 0, 255).astype(np.uint8)
        img[..., 3] = self.a * 255
        return img


def blob(im, circles, rp, seed, leafy=True, outline_k=0.55, ink=(38, 30, 40), zshift=0):
    """동그라미 여러 개를 합친 덩어리(나뭇잎·덤불·바위). rp: 어두움→밝음 5색"""
    h, w = im.h, im.w
    ys, xs = np.mgrid[0:h, 0:w] + 0.5
    best = np.full((h, w), -9.0)
    nx = np.zeros((h, w))
    ny = np.zeros((h, w))
    nz = np.zeros((h, w))
    nse = noise2(w, h, 3.0, seed)
    for (cx, cy, r) in circles:
        dx, dy = (xs - cx) / r, (ys - cy) / r
        rr = dx * dx + dy * dy
        if leafy:
            ang = np.arctan2(dy, dx)
            rr = rr * (1 + 0.12 * np.sin(ang * 7 + cx) + 0.18 * (nse - 0.5))
        z = np.sqrt(np.clip(1 - rr, 0, 1)) * r + cy * -0.02 * 0
        inside = rr <= 1
        upd = inside & (z - (ys - cy) * 0.0 > best - 0.0) & (cy * 0 + z + (-cy) * 0.15 > best)
        best = np.where(upd, z + (-cy) * 0.15, best)
        nx = np.where(upd, dx, nx)
        ny = np.where(upd, dy, ny)
        nz = np.where(upd, np.sqrt(np.clip(1 - dx * dx - dy * dy, 0, 1)), nz)
    m = best > -9
    l = -(nx * LX + ny * LY) * -1
    l = (nx * LX + ny * LY) * 0.9 + nz * 0.35
    if leafy:
        l = l + (nse - 0.5) * 0.55
    t = np.digitize(l, [-0.25, 0.12, 0.42, 0.7])
    col = np.zeros((h, w, 3))
    for k in range(5):
        col[t == k] = rp[k]
    # 안쪽 덩어리 경계 그늘 (위 동그라미 아래쪽)
    oc = rp[0] * (1 - outline_k) + np.array(ink, float) * outline_k
    im.put(m, col, outline=np.broadcast_to(oc, (h, w, 3)).copy())
    return m


def shade_rect(im, x0, y0, x1, y1, rp, light_left=True, outline=True, ink=(38, 30, 40)):
    h, w = im.h, im.w
    ys, xs = np.mgrid[0:h, 0:w]
    m = (xs >= x0) & (xs <= x1) & (ys >= y0) & (ys <= y1)
    u = (xs - x0) / max(1, x1 - x0)
    t = np.where(u < 0.25, 3, np.where(u > 0.75, 1, 2))
    col = np.zeros((h, w, 3))
    for k in range(5):
        col[t == k] = rp[k]
    oc = rp[0] * 0.5 + np.array(ink, float) * 0.5
    im.put(m, col, outline=np.broadcast_to(oc, (h, w, 3)).copy() if outline else None)
    return m


def px(im, x, y, col):
    if 0 <= x < im.w and 0 <= y < im.h:
        im.c[y, x] = col
        im.a[y, x] = True


# ---------------- 색 ----------------
LEAF = ramp('#1f4a2c', '#2f6b36', '#44913f', '#6cb84a', '#a7dc6a')
LEAF_A = ramp('#5a2418', '#8e3a1e', '#c4612a', '#e89a3c', '#f7d06a')
PINE = ramp('#143a2e', '#1f5a3e', '#2f7a4a', '#4e9c58', '#86c272')
BARK = ramp('#2e1c14', '#4a2e1e', '#6b4328', '#8f6238', '#b48a56')
ROCK = ramp('#3a3a4a', '#5a5c6c', '#7e8090', '#a3a6b2', '#cfd1d8')
WOOD = ramp('#3a2416', '#5e3a22', '#845430', '#a8743f', '#cf9c5c')
STONE = ramp('#2e2f3a', '#474856', '#636575', '#858898', '#aeb0bc')
GRASS = ramp('#2f6a34', '#3f843c', '#52a046', '#6fba52', '#9ad46a')
GRASS_A = ramp('#44582a', '#5a7032', '#72883c', '#8ea04a', '#b4bc62')
DIRT = ramp('#5e4028', '#7a5434', '#9a6e44', '#b88a58', '#d4aa76')


def grass_tile(rp, seed, flowers=False):
    """풀밭 타일(이음매 없음): 큰 얼룩은 같은 노이즈(모든 타일 공통)라 이어져 보이고, 풀잎만 타일마다 다름"""
    im = Img(64, 64)
    n = noise2(64, 64, 16, seed, wrap=True) * 0.5 + noise2(64, 64, 8, seed + 50, wrap=True) * 0.5
    t = np.digitize(n, [0.3, 0.7])
    for k, c in enumerate((rp[1] * 0.2 + rp[2] * 0.8, rp[2], rp[2] * 0.75 + rp[3] * 0.25)):
        im.c[t == k] = c
    im.a[:] = True
    r = np.random.default_rng(seed)
    # 풀잎 포기: 밝은 끝 + 어두운 뿌리 (가장자리 넘어가면 반대편으로)
    def p(x, y, c):
        im.c[y % 64, x % 64] = c
    for _ in range(22):
        x, y = int(r.integers(0, 64)), int(r.integers(0, 64))
        hgt = int(r.integers(2, 4))
        for k in range(hgt):
            p(x, y - k, rp[3] if k < hgt - 1 else rp[4] * 0.5 + rp[3] * 0.5)
        p(x + 1, y, rp[1] * 0.5 + rp[2] * 0.5)
        if r.random() < 0.5:
            p(x - 1, y - 1, rp[3])
    for _ in range(10):
        p(int(r.integers(0, 64)), int(r.integers(0, 64)), rp[1])
    return im.finish(outline=False)


def dirt_tile(seed):
    im = Img(64, 64)
    n = noise2(64, 64, 7, seed) * 0.6 + noise2(64, 64, 2.5, seed + 3) * 0.4
    t = np.digitize(n, [0.32, 0.52, 0.7])
    for k in range(4):
        im.c[t == k] = DIRT[k + 1] if k < 3 else DIRT[3] * 0.5 + DIRT[4] * 0.5
    im.a[:] = True
    r = np.random.default_rng(seed)
    for _ in range(18):  # 자갈
        x, y = r.integers(1, 63), r.integers(1, 63)
        px(im, x, y, DIRT[4])
        px(im, x + 1, y + 1, DIRT[0])
    return im.finish(outline=False)


def tuft(rp, seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    for k in range(9):
        bx = 22 + k * 2.6 + r.random()
        hgt = 10 + r.integers(0, 9) - abs(k - 4) * 1.5
        lean = (k - 4) * 0.5
        for j in range(int(hgt)):
            x = int(round(bx + lean * j / 4))
            y = 52 - j
            c = rp[1] if j < 3 else (rp[2] if j < hgt * 0.6 else rp[3] if j < hgt - 1 else rp[4])
            px(im, x, y, c)
            if j < hgt * 0.5:
                px(im, x + 1, y, rp[1] if j < 4 else rp[2])
    for x in range(22, 46):
        px(im, x, 53, rp[0])
    return im.finish(outline=False)


def flowers(colors, seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    for k in range(7):
        x, y = 14 + r.integers(0, 36), 18 + r.integers(0, 34)
        # 줄기
        for j in range(1, 5):
            px(im, x, y + j, GRASS[1] if j > 2 else GRASS[2])
        c = hexc(colors[k % len(colors)])
        for dx, dy in ((0, -1), (-1, 0), (1, 0), (0, 1)):
            px(im, x + dx, y + dy, c)
        px(im, x - 1, y - 1, np.clip(c * 1.15 + 20, 0, 255))
        px(im, x, y, hexc('#ffe27a'))
        px(im, x + 1, y + 1, c * 0.7)
    return im.finish(outline=False)


def pebbles(seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    for k in range(5):
        x, y, rr = 16 + r.integers(0, 32), 20 + r.integers(0, 30), 2 + r.random() * 2.5
        blob(im, [(x, y, rr)], ROCK, seed + k, leafy=False)
    return im.finish()


def leaves_fallen(seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    for k in range(14):
        x, y = r.integers(6, 58), r.integers(6, 58)
        c = LEAF_A[r.integers(2, 5)]
        px(im, x, y, c)
        px(im, x + 1, y, c * 0.8)
        if r.random() < 0.5:
            px(im, x, y + 1, c * 0.7)
    return im.finish(outline=False)


def bush(rp, seed, berries=None):
    im = Img(64, 64)
    # 그림자
    circles = [(22, 40, 11), (42, 40, 11), (32, 32, 13), (18, 46, 8), (46, 46, 8), (32, 46, 10)]
    blob(im, circles, rp, seed)
    if berries:
        r = np.random.default_rng(seed)
        for _ in range(7):
            x, y = 16 + r.integers(0, 32), 26 + r.integers(0, 22)
            if im.a[y, x]:
                px(im, x, y, hexc(berries))
                px(im, x - 1, y - 1, np.array([255, 235, 235.]))
    return im.finish()


def rock(seed):
    im = Img(64, 64)
    blob(im, [(30, 38, 14), (42, 42, 10), (22, 44, 9)], ROCK, seed, leafy=False)
    # 이끼
    r = np.random.default_rng(seed)
    for _ in range(10):
        x, y = 20 + r.integers(0, 24), 26 + r.integers(0, 8)
        if im.a[y, x]:
            px(im, x, y, LEAF[3])
    # 금
    for k in range(6):
        px(im, 34 + k // 2, 34 + k, ROCK[0])
    return im.finish()


def stump(seed):
    im = Img(64, 64)
    shade_rect(im, 22, 30, 42, 50, BARK)
    ys, xs = np.mgrid[0:64, 0:64]
    top = ((xs - 32) / 10.5) ** 2 + ((ys - 30) / 4.2) ** 2 <= 1
    im.put(top, np.broadcast_to(WOOD[3], (64, 64, 3)).copy(), outline=np.broadcast_to(BARK[0], (64, 64, 3)).copy())
    ring = top & ((((xs - 32) / 6.5) ** 2 + ((ys - 30) / 2.6) ** 2) <= 1) & ((((xs - 32) / 5.0) ** 2 + ((ys - 30) / 1.8) ** 2) > 1)
    im.c[ring] = WOOD[1]
    for x in (20, 21, 43, 44):
        px(im, x, 50, BARK[1])
    return im.finish()


def mushrooms(seed):
    im = Img(64, 64)
    for (x, y, s, c) in ((26, 44, 1.0, '#d9483b'), (38, 48, 0.75, '#e0793b'), (32, 50, 0.6, '#d9483b')):
        shade_rect(im, int(x - 2 * s), int(y - 2 * s), int(x + 2 * s), int(y + 6 * s), ramp('#a89c88', '#cfc4ae', '#eee6d2', '#fff8ea', '#ffffff'))
        blob(im, [(x, y - 3 * s, 7 * s)], ramp('#5a1a16', '#8e2a22', c, '#f08060', '#ffb0a0'), seed, leafy=False)
        ys, xs = np.mgrid[0:64, 0:64]
        cut = (ys > y - 1 * s) & (np.abs(xs - x) < 8 * s) & (ys < y + 1 * s + 6)
        # 점
        for dx, dy in ((-3, -5), (2, -6), (4, -3)):
            px(im, int(x + dx * s), int(y + dy * s), np.array([255, 245, 235.]))
    return im.finish()


def fence(seed):
    im = Img(64, 64)
    for x0 in (8, 28, 48):
        shade_rect(im, x0, 26, x0 + 6, 54, WOOD)
        for k in range(3):
            px(im, x0 + 2 + k, 25 - (1 if k == 1 else 0), WOOD[3])
    shade_rect(im, 4, 32, 60, 36, WOOD)
    shade_rect(im, 4, 44, 60, 48, WOOD)
    return im.finish()


def sign(seed):
    im = Img(64, 64)
    shade_rect(im, 30, 34, 34, 58, WOOD)
    shade_rect(im, 16, 20, 48, 36, WOOD)
    for x in range(20, 44, 3):
        px(im, x, 26, WOOD[0])
        px(im, x + 1, 30, WOOD[0])
    return im.finish()


def crate(seed):
    im = Img(64, 64)
    shade_rect(im, 18, 26, 46, 54, WOOD)
    for k in range(28):
        px(im, 19 + k, 27 + k, WOOD[1])
        px(im, 46 - k, 27 + k, WOOD[1])
    for x in range(18, 47):
        px(im, x, 27, WOOD[4])
    return im.finish()


def barrel(seed):
    im = Img(64, 64)
    ys, xs = np.mgrid[0:64, 0:64]
    wide = 11 + 2.5 * np.sin((ys - 24) / 30 * math.pi)
    m = (np.abs(xs - 32) <= wide) & (ys >= 24) & (ys <= 54)
    u = (xs - 32) / np.maximum(wide, 1)
    t = np.where(u < -0.45, 3, np.where(u > 0.45, 1, 2))
    col = np.zeros((64, 64, 3))
    for k in range(5):
        col[t == k] = WOOD[k]
    im.put(m, col, outline=np.broadcast_to(WOOD[0] * 0.5 + 20, (64, 64, 3)).copy())
    for y in (30, 47):
        im.c[(ys == y) & m] = ROCK[1]
        im.c[(ys == y + 1) & m] = ROCK[2]
    top = ((xs - 32) / 11) ** 2 + ((ys - 24) / 3) ** 2 <= 1
    im.put(top, np.broadcast_to(WOOD[1], (64, 64, 3)).copy())
    return im.finish()


def torch(frame):
    im = Img(64, 64)
    shade_rect(im, 30, 30, 34, 56, WOOD)
    shade_rect(im, 27, 26, 37, 31, ROCK)
    fl = ramp('#a8281a', '#e0501e', '#ff9a2e', '#ffd44a', '#fff6c0')
    wob = 1 if frame else -1
    blob(im, [(32 + wob * 0.6, 19, 5.5), (32 - wob * 0.8, 13, 3.6), (32 + wob, 9, 2.0)], fl, 30 + frame, leafy=False, outline_k=0.0, ink=(255, 120, 40))
    return im.finish(outline=False)


def lantern_post(seed):
    im = Img(64, 64)
    shade_rect(im, 30, 18, 34, 60, ROCK)
    shade_rect(im, 26, 8, 38, 20, ramp('#2a2a30', '#3e3e48', '#585866', '#737384', '#9a9aaa'))
    glow = ramp('#c88a2a', '#f0b040', '#ffd870', '#fff0b0', '#ffffff')
    shade_rect(im, 28, 10, 36, 18, glow, outline=False)
    return im.finish()


def moss(seed):
    im = Img(64, 64)
    n = noise2(64, 64, 5, seed)
    ys, xs = np.mgrid[0:64, 0:64]
    d = np.sqrt((xs - 32) ** 2 + (ys - 32) ** 2) / 26
    m = (n - d * 0.6) > 0.25
    t = np.digitize(n, [0.45, 0.6])
    col = np.zeros((64, 64, 3))
    for k, c in enumerate((LEAF[1], LEAF[2], LEAF[3])):
        col[t == k] = c
    im.put(m, col)
    return im.finish(outline=False)


def puddle(seed):
    im = Img(64, 64)
    ys, xs = np.mgrid[0:64, 0:64]
    n = noise2(64, 64, 6, seed)
    m = (((xs - 32) / 20) ** 2 + ((ys - 34) / 9) ** 2 + (n - 0.5) * 0.6) <= 1
    im.put(m, np.broadcast_to(hexc('#2e4a6a'), (64, 64, 3)).copy())
    hl = m & (np.abs(ys - 31) < 1) & (np.abs(xs - 26) < 5)
    im.c[hl] = hexc('#9ec8f0')
    edge = m & ~((((xs - 32) / 18) ** 2 + ((ys - 34) / 7.5) ** 2 + (n - 0.5) * 0.6) <= 1)
    im.c[edge] = hexc('#4e6e90')
    return im.finish(outline=False)


def crack(seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    x, y = 20, 20
    for k in range(40):
        px(im, int(x), int(y), STONE[0])
        px(im, int(x) + 1, int(y), STONE[3])
        x += r.choice([0, 1, 1])
        y += r.choice([0, 1])
    return im.finish(outline=False)


def crystal(rp, seed):
    im = Img(64, 64)
    for (cx, hgt, w) in ((32, 30, 6), (24, 18, 4), (40, 20, 4)):
        base = 54
        ys, xs = np.mgrid[0:64, 0:64]
        m = (ys <= base) & (ys >= base - hgt) & (np.abs(xs - cx) <= w * np.clip((ys - (base - hgt)) / 6, 0, 1))
        u = (xs - cx) / w
        t = np.where(u < -0.2, 4, np.where(u < 0.3, 3, 1))
        col = np.zeros((64, 64, 3))
        for k in range(5):
            col[t == k] = rp[k]
        im.put(m, col, outline=np.broadcast_to(rp[0], (64, 64, 3)).copy())
    return im.finish()


def tall_grass(rp, seed):
    im = Img(64, 64)
    r = np.random.default_rng(seed)
    for k in range(22):
        bx = 8 + k * 2.2 + r.random() * 2
        hgt = 18 + r.integers(0, 16)
        lean = (r.random() - 0.5) * 3
        for j in range(int(hgt)):
            x = int(round(bx + lean * (j / hgt) ** 2 * 4))
            y = 58 - j
            c = rp[0] if j < 3 else rp[1] if j < hgt * 0.4 else rp[2] if j < hgt * 0.75 else rp[3] if j < hgt - 2 else rp[4]
            px(im, x, y, c)
    return im.finish(outline=False)


def big_tree(rp, seed):
    im = Img(128, 160)
    # 줄기·뿌리
    ys, xs = np.mgrid[0:160, 0:128]
    wide = 7 + np.clip((ys - 120) / 6, 0, 6) ** 1.3
    m = (np.abs(xs - 64 - np.sin(ys / 20) * 2) <= wide) & (ys >= 80) & (ys <= 150)
    u = (xs - 64) / np.maximum(wide, 1)
    t = np.where(u < -0.45, 3, np.where(u > 0.35, 1, 2))
    n = noise2(128, 160, 2.5, seed)
    t = np.where((n > 0.72) & (t > 0), t - 1, t)
    col = np.zeros((160, 128, 3))
    for k in range(5):
        col[t == k] = BARK[k]
    im.put(m, col, outline=np.broadcast_to(BARK[0] * 0.5 + 15, (160, 128, 3)).copy())
    # 가지
    for (x0, y0, x1, y1) in ((64, 100, 40, 78), (64, 96, 90, 74)):
        for k in range(30):
            tt = k / 29
            x = int(x0 + (x1 - x0) * tt)
            y = int(y0 + (y1 - y0) * tt)
            for d in range(-2, 3):
                px(im, x, y + d, BARK[2] if d < 1 else BARK[1])
    r = np.random.default_rng(seed)
    circles = [(64, 52, 30), (36, 66, 22), (92, 66, 22), (50, 32, 20), (80, 34, 20), (64, 78, 20), (26, 80, 14), (102, 80, 14), (64, 22, 16)]
    circles = [(x + r.normal(0, 1.5), y + r.normal(0, 1.5), rr) for x, y, rr in circles]
    blob(im, circles, rp, seed)
    # 잎 반짝 점
    for _ in range(30):
        x, y = r.integers(20, 108), r.integers(14, 90)
        if im.a[y, x] and (im.c[y, x] == rp[3]).all():
            px(im, x, y, rp[4])
    return im.finish()


def pine(seed):
    im = Img(128, 160)
    shade_rect(im, 60, 118, 68, 152, BARK)
    for k, (y, w) in enumerate(((118, 40), (96, 34), (74, 28), (52, 21), (32, 13))):
        ys, xs = np.mgrid[0:160, 0:128]
        top = y - 30
        m = (ys <= y) & (ys >= top) & (np.abs(xs - 64) <= w * (ys - top) / 30 * (1 + 0.08 * np.sin(xs * 1.3)))
        u = (xs - 64) / w
        t = np.where(u < -0.35, 3, np.where(u > 0.3, 1, 2))
        t = np.where(ys > y - 3, 0, t)
        t = np.where((ys < top + 8) & (u < 0.1), 4, t)
        col = np.zeros((160, 128, 3))
        for j in range(5):
            col[t == j] = PINE[j]
        im.put(m, col, outline=np.broadcast_to(PINE[0] * 0.6 + 10, (160, 128, 3)).copy())
    return im.finish()


def pillar(seed, broken=True):
    im = Img(128, 160)
    shade_rect(im, 44, 40 if not broken else 62, 84, 146, STONE)
    shade_rect(im, 36, 140, 92, 152, STONE)
    shade_rect(im, 38 if not broken else 40, 34 if not broken else 56, 90 if not broken else 86, 42 if not broken else 64, STONE)
    for y in range(70, 140, 14):
        for x in range(46, 82):
            if (x + y) % 9 == 0:
                px(im, x, y, STONE[1])
    # 덩굴
    r = np.random.default_rng(seed)
    x = 52
    for y in range(64, 140):
        x += r.choice([-1, 0, 1])
        x = min(80, max(46, x))
        px(im, x, y, LEAF[2])
        if y % 5 == 0:
            px(im, x + 1, y, LEAF[3])
            px(im, x - 1, y + 1, LEAF[1])
    return im.finish()


def main():
    tiles64 = [
        grass_tile(GRASS, 1), grass_tile(GRASS, 2), grass_tile(GRASS, 3), grass_tile(GRASS, 4),          # 0-3
        grass_tile(GRASS_A, 5), grass_tile(GRASS_A, 6), grass_tile(GRASS_A, 7), grass_tile(GRASS_A, 8),  # 4-7
        dirt_tile(9), dirt_tile(10),                                                                     # 8-9
        tuft(GRASS, 11), tuft(GRASS_A, 12),                                                              # 10-11
        flowers(['#ffffff', '#ffe066', '#ffffff'], 13), flowers(['#ff9ac2', '#c9a0ff', '#ff9ac2'], 14),   # 12-13
        pebbles(15), leaves_fallen(16),                                                                  # 14-15
        bush(LEAF, 17, berries='#e0404a'), bush(LEAF_A, 18),                                             # 16-17
        rock(19), stump(20), mushrooms(21), fence(22), sign(23), crate(24), barrel(25),                  # 18-24
        torch(0), torch(1),                                                                              # 25-26
        moss(27), puddle(28), crack(29),                                                                 # 27-29
        crystal(ramp('#1e3a78', '#2e5ab8', '#5a9af0', '#9ad0ff', '#e6f6ff'), 30),                         # 30
        crystal(ramp('#7a5a10', '#b88a20', '#eec24a', '#ffe48a', '#fffbe0'), 31),                         # 31
        tall_grass(GRASS, 32), lantern_post(33),                                                         # 32-33
    ]
    W = 64
    out = Image.new('RGBA', (W * len(tiles64), W))
    for i, t in enumerate(tiles64):
        out.paste(Image.fromarray(t, 'RGBA'), (i * W, 0))
    out.save(os.path.join(ROOT, 'art', 'deco64.png'), optimize=True)
    big = [big_tree(LEAF, 40), big_tree(LEAF_A, 41), pine(42), pillar(43)]
    out2 = Image.new('RGBA', (128 * len(big), 160))
    for i, t in enumerate(big):
        out2.paste(Image.fromarray(t, 'RGBA'), (i * 128, 0))
    out2.save(os.path.join(ROOT, 'art', 'deco128.png'), optimize=True)
    print('deco64', len(tiles64), 'deco128', len(big))


if __name__ == '__main__':
    main()
