// art/ 폴더의 PNG를 게임 화면(웹 엔진)이 읽을 수 있게 src/game/web/artData.ts로 묶습니다.
// 그림을 바꾼 뒤 `npm run art` (push하면 GitHub Actions도 자동으로 실행).
import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const art = join(root, 'art');

function dataUri(file) {
  return 'data:image/png;base64,' + readFileSync(file).toString('base64');
}
function folder(name) {
  const dir = join(art, name);
  if (!existsSync(dir)) return {};
  const out = {};
  for (const f of readdirSync(dir).filter((f) => f.toLowerCase().endsWith('.png')).sort()) {
    out[basename(f, '.png')] = dataUri(join(dir, f));
  }
  return out;
}

const data = {
  heroes: folder('heroes'),
  monsters: folder('monsters'),
  tiles: dataUri(join(art, 'tiles.png')),
};

const body =
  '// 자동 생성 파일: 직접 고치지 말고 art/ 폴더의 PNG를 바꾼 뒤 `npm run art`\n' +
  `export const ART = ${JSON.stringify(data, null, 1)} as const;\n`;
mkdirSync(join(root, 'src/game/web'), { recursive: true });
writeFileSync(join(root, 'src/game/web/artData.ts'), body);
console.log(
  `artData.ts: heroes ${Object.keys(data.heroes).length}, monsters ${Object.keys(data.monsters).length}, ${Math.round(body.length / 1024)} KB`
);
