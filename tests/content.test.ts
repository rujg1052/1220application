// 콘텐츠 무결성: 지도, 스토리, 인연 이야기가 서로 맞는지
import { BLOCKING, MONSTER_STATS } from '../src/game/engine';
import { CHAPTERS, STAGES } from '../src/game/stages';
import { CHARACTER_BY_ID } from '../src/game/characters';
import { CHAPTER_END, STAGE_STORY, STORY_TITLE } from '../src/game/mainStory';
import { BOND_STORY } from '../src/game/bondStory';
import { STORY, STORY_BG } from '../src/game/story';

const MOODS = new Set(['neutral', 'smile', 'happy', 'angry', 'sad', 'surprised', 'damaged']);
const TILES = new Set(['#', 'T', 'R', 't', '.', '*', '=', '~', '^', 'P', ...Object.keys(MONSTER_STATS)]);

describe.each(STAGES.map((s) => [`${s.id} ${s.name}`, s] as const))('스테이지 %s', (_, st) => {
  test('지도 모양과 글자', () => {
    const w = st.map[0].length;
    for (const row of st.map) {
      expect(row.length).toBe(w);
      for (const ch of row) expect(TILES.has(ch)).toBe(true);
    }
    expect(st.map.join('').split('P').length - 1).toBe(1);
  });
  test('모든 몬스터에 걸어서 닿을 수 있음', () => {
    const m = st.map;
    let sx = 0, sy = 0;
    m.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'P') { sx = x; sy = y; } }));
    const seen = new Set([`${sx},${sy}`]);
    const q: [number, number][] = [[sx, sy]];
    while (q.length) {
      const [x, y] = q.shift()!;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = m[y + dy]?.[x + dx];
        const k = `${x + dx},${y + dy}`;
        if (!c || BLOCKING.has(c) || seen.has(k)) continue;
        seen.add(k);
        q.push([x + dx, y + dy]);
      }
    }
    const stuck: string[] = [];
    m.forEach((r, y) => [...r].forEach((c, x) => { if (c in MONSTER_STATS && !seen.has(`${x},${y}`)) stuck.push(`${c}@${x},${y}`); }));
    expect(stuck).toEqual([]);
  });
});

test('스테이지 번호가 1부터 빈틈없이 이어지고, 장마다 5개', () => {
  expect(STAGES.map((s) => s.id)).toEqual(STAGES.map((_, i) => i + 1));
  for (const ch of CHAPTERS) expect(STAGES.filter((s) => s.chapter === ch.id)).toHaveLength(5);
});

test('장 마지막 스테이지에는 보스가 있고 마무리 이야기가 있음', () => {
  for (const ch of CHAPTERS) {
    const last = STAGES.filter((s) => s.chapter === ch.id).pop()!;
    const bosses = last.map.join('').split('').filter((c) => c in MONSTER_STATS && MONSTER_STATS[c as keyof typeof MONSTER_STATS].boss);
    expect(bosses.length).toBeGreaterThan(0);
    expect(CHAPTER_END[last.id]?.length).toBeGreaterThan(0);
  }
});

test('모든 스테이지에 출격 전 이야기와 다시 보기 제목이 있음', () => {
  for (const s of STAGES) {
    expect(STAGE_STORY[s.id]?.length).toBeGreaterThan(0);
    expect(STORY_TITLE[`s${s.id}`]).toBeTruthy();
  }
  for (const id of Object.keys(CHAPTER_END)) expect(STORY_TITLE[`e${id}`]).toBeTruthy();
});

const allLines = [
  ...Object.values(STAGE_STORY).flat(),
  ...Object.values(CHAPTER_END).flat(),
  ...Object.values(STORY).flat(),
  ...Object.values(BOND_STORY).flatMap((eps) => eps.flatMap((e) => e.lines)),
];

test('대사의 화자·표정·배경이 모두 있는 값', () => {
  for (const l of allLines) {
    if (l.who && l.who !== '$ssr') expect(CHARACTER_BY_ID[l.who]).toBeDefined();
    if (l.mood) expect(MOODS.has(l.mood)).toBe(true);
    if (l.bg) expect(STORY_BG[l.bg]).toBeDefined();
  }
});

test('인연 이야기: 8명 모두 ♥2·♥4 두 편', () => {
  for (const id of Object.keys(CHARACTER_BY_ID)) {
    expect(BOND_STORY[id]?.map((e) => e.lv)).toEqual([2, 4]);
  }
});
