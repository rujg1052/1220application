// 새 APK 빌드가 끝난 뒤 실행: `npm run release -- <빌드ID> ["업데이트 설명"]`
// release.json을 그 빌드로 갱신합니다. 커밋·push하면 설치된 앱에 "새 버전 설치" 배너가 뜹니다.
import { execSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const [buildId, notes] = process.argv.slice(2);
if (!buildId) {
  console.error('사용법: npm run release -- <빌드ID> ["설명"]');
  process.exit(1);
}
const b = JSON.parse(execSync(`npx eas-cli build:view ${buildId} --json`, { cwd: root, encoding: 'utf8' }));
if (b.status !== 'FINISHED' || !b.artifacts?.buildUrl) {
  console.error(`빌드가 아직 끝나지 않았어요 (상태: ${b.status})`);
  process.exit(1);
}
const release = {
  runtimeVersion: b.runtimeVersion,
  apkUrl: b.artifacts.buildUrl,
  notes: notes ?? '',
  buildId,
  builtAt: b.completedAt,
};
writeFileSync(join(root, 'release.json'), JSON.stringify(release, null, 2) + '\n');
console.log('release.json 갱신:', release.runtimeVersion, release.apkUrl);
