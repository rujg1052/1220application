// 앱 아이콘 만들기: `npm run icon`
// art/icon.png(정사각형, 1024x1024 권장)가 있으면 그 그림으로, 없으면 캐릭터 도트로 임시 아이콘을 만듭니다.
// 결과: assets/icon.png, assets/android-icon-*.png, assets/favicon.png
// 주의: 아이콘은 앱 설치 파일(APK)에 들어가므로, 바꾼 뒤에는 새 빌드를 해야 휴대폰에 보입니다.
import { PNG } from 'pngjs';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const BG = [0x1b, 0x1d, 0x2b];
const BG2 = [0x3a, 0x2a, 0x6a];

function blank(size) {
  const p = new PNG({ width: size, height: size });
  p.data.fill(0);
  return p;
}
function get(p, x, y) {
  const i = (y * p.width + x) * 4;
  return [p.data[i], p.data[i + 1], p.data[i + 2], p.data[i + 3]];
}
function set(p, x, y, c) {
  const i = (y * p.width + x) * 4;
  for (let k = 0; k < 4; k++) p.data[i + k] = c[k];
}
/** src(부분)을 dst의 사각형 안에 그대로 확대/축소해서 얹기 (알파 합성) */
function draw(dst, src, sx, sy, sw, sh, dx, dy, dw, dh, smooth) {
  [dx, dy, dw, dh] = [dx, dy, dw, dh].map(Math.round);
  for (let y = 0; y < dh; y++)
    for (let x = 0; x < dw; x++) {
      const tx = dx + x;
      const ty = dy + y;
      if (tx < 0 || ty < 0 || tx >= dst.width || ty >= dst.height) continue;
      let c;
      if (smooth) {
        // 큰 그림 축소용: 영역 평균
        const x0 = sx + Math.floor((x * sw) / dw), x1 = Math.max(x0 + 1, sx + Math.floor(((x + 1) * sw) / dw));
        const y0 = sy + Math.floor((y * sh) / dh), y1 = Math.max(y0 + 1, sy + Math.floor(((y + 1) * sh) / dh));
        const acc = [0, 0, 0, 0];
        let n = 0;
        for (let yy = y0; yy < y1; yy++)
          for (let xx = x0; xx < x1; xx++) {
            const s = get(src, xx, yy);
            acc[0] += s[0] * s[3]; acc[1] += s[1] * s[3]; acc[2] += s[2] * s[3]; acc[3] += s[3];
            n++;
          }
        c = acc[3] ? [acc[0] / acc[3], acc[1] / acc[3], acc[2] / acc[3], acc[3] / n] : [0, 0, 0, 0];
      } else {
        c = get(src, sx + Math.floor((x * sw) / dw), sy + Math.floor((y * sh) / dh));
      }
      const a = c[3] / 255;
      if (a === 0) continue;
      const d = get(dst, tx, ty);
      const da = d[3] / 255;
      const oa = a + da * (1 - a);
      set(dst, tx, ty, [
        Math.round((c[0] * a + d[0] * da * (1 - a)) / oa),
        Math.round((c[1] * a + d[1] * da * (1 - a)) / oa),
        Math.round((c[2] * a + d[2] * da * (1 - a)) / oa),
        Math.round(oa * 255),
      ]);
    }
}
function background(size) {
  const p = blank(size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const t = Math.min(1, Math.hypot(x - size / 2, y - size * 0.4) / (size * 0.75));
      set(p, x, y, [0, 1, 2].map((k) => Math.round(BG2[k] * (1 - t) + BG[k] * t)).concat(255));
    }
  // 별 조각
  const stars = [[0.18, 0.2, 0.018], [0.8, 0.16, 0.024], [0.86, 0.7, 0.014], [0.12, 0.78, 0.02], [0.5, 0.1, 0.012]];
  for (const [fx, fy, fr] of stars) {
    const cx = fx * size, cy = fy * size, r = fr * size;
    for (let y = Math.floor(cy - r * 3); y < cy + r * 3; y++)
      for (let x = Math.floor(cx - r * 3); x < cx + r * 3; x++) {
        const dx = Math.abs(x - cx), dy = Math.abs(y - cy);
        if (dx * dy < r * r * 0.35 && dx + dy < r * 3) set(p, x, y, [255, 230, 140, 255]);
      }
  }
  return p;
}

// 그림 준비: art/icon.png 또는 c07 정면 도트
const custom = join(root, 'art/icon.png');
let art, ax, ay, aw, ah, smooth;
if (existsSync(custom)) {
  art = PNG.sync.read(readFileSync(custom));
  [ax, ay, aw, ah, smooth] = [0, 0, art.width, art.height, true];
  console.log('art/icon.png 사용');
} else {
  art = PNG.sync.read(readFileSync(join(root, 'art/heroes/c07.png')));
  [ax, ay, aw, ah, smooth] = [0, 0, 32, 32, false]; // 아래를 보는 첫 프레임
  console.log('art/icon.png가 없어 임시 아이콘(캐릭터 도트) 사용');
}

const write = (rel, png) => {
  writeFileSync(join(root, rel), PNG.sync.write(png));
  console.log('write', rel);
};

// 1) 일반 아이콘 1024: 배경 + 그림
const S = 1024;
const icon = background(S);
if (smooth) draw(icon, art, ax, ay, aw, ah, 0, 0, S, S, true);
else draw(icon, art, ax, ay, aw, ah, S * 0.1, S * 0.08, S * 0.8, S * 0.8, false);
write('assets/icon.png', icon);

// 2) 안드로이드 적응형 아이콘: 가운데 약 60%만 항상 보임
const fg = blank(S);
if (smooth) draw(fg, art, ax, ay, aw, ah, S * 0.2, S * 0.2, S * 0.6, S * 0.6, true);
else draw(fg, art, ax, ay, aw, ah, S * 0.19, S * 0.17, S * 0.62, S * 0.62, false);
write('assets/android-icon-foreground.png', fg);
write('assets/android-icon-background.png', background(S));

// 3) 단색(테마 아이콘): 그림 모양만 흰색
const mono = blank(S);
for (let y = 0; y < S; y++)
  for (let x = 0; x < S; x++) {
    const a = get(fg, x, y)[3];
    if (a > 0) set(mono, x, y, [255, 255, 255, a]);
  }
write('assets/android-icon-monochrome.png', mono);

// 4) favicon 48
const fav = blank(48);
draw(fav, icon, 0, 0, S, S, 0, 0, 48, 48, true);
write('assets/favicon.png', fav);
