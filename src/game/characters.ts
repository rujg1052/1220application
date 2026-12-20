// 캐릭터 정의. id와 등급은 supabase/schema.sql의 characters 표와 같아야 합니다.
// 등급(뽑기 확률)은 서버가 정하고, 능력치와 그림은 앱이 가집니다.

export type Rarity = 'R' | 'SR' | 'SSR';

export type SkillKind = 'spin' | 'volley' | 'nova' | 'shield' | 'dash' | 'freeze' | 'breath' | 'heal';

export type CharacterDef = {
  id: string;
  name: string;
  rarity: Rarity;
  hp: number;
  atk: number;
  speed: number; // 초당 타일
  range: number; // 기본 공격 사거리(타일)
  skill: SkillKind;
  skillName: string;
  skillDesc: string;
  skillCd: number; // 초
  colors: { hair: string; skin: string; outfit: string; accent: string };
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'c01', name: '견습 검사 루', rarity: 'R',
    hp: 140, atk: 14, speed: 3.2, range: 1.3,
    skill: 'spin', skillName: '회전베기', skillDesc: '주변 적에게 공격력 2배 피해', skillCd: 5,
    colors: { hair: '#8a5a2b', skin: '#f6d2b0', outfit: '#3b6fd8', accent: '#d9d9d9' },
  },
  {
    id: 'c02', name: '숲의 궁수 미아', rarity: 'R',
    hp: 100, atk: 11, speed: 3.4, range: 4.5,
    skill: 'volley', skillName: '연사', skillDesc: '가까운 적 3명에게 화살', skillCd: 5,
    colors: { hair: '#e0b040', skin: '#f6d2b0', outfit: '#3f9a4a', accent: '#7a4e22' },
  },
  {
    id: 'c03', name: '견습 마법사 토토', rarity: 'R',
    hp: 90, atk: 10, speed: 3.0, range: 3.5,
    skill: 'nova', skillName: '불꽃 고리', skillDesc: '넓은 범위에 공격력 2.5배 피해', skillCd: 7,
    colors: { hair: '#5b3fa8', skin: '#f6d2b0', outfit: '#7b4fd6', accent: '#ffcc33' },
  },
  {
    id: 'c04', name: '방패병 단', rarity: 'R',
    hp: 220, atk: 9, speed: 2.6, range: 1.2,
    skill: 'shield', skillName: '철벽', skillDesc: '3초 동안 피해 무시', skillCd: 8,
    colors: { hair: '#3a3a3a', skin: '#e8b996', outfit: '#8a8f99', accent: '#c9a23a' },
  },
  {
    id: 'c05', name: '바람술사 세라', rarity: 'SR',
    hp: 130, atk: 16, speed: 4.2, range: 3.5,
    skill: 'dash', skillName: '질풍', skillDesc: '바라보는 방향으로 돌진하며 피해', skillCd: 4,
    colors: { hair: '#7fd6c2', skin: '#f6d2b0', outfit: '#2a9d8f', accent: '#ffffff' },
  },
  {
    id: 'c06', name: '얼음 마녀 리나', rarity: 'SR',
    hp: 120, atk: 15, speed: 3.2, range: 4,
    skill: 'freeze', skillName: '빙결', skillDesc: '모든 적을 3초 동안 얼림', skillCd: 9,
    colors: { hair: '#cfe8ff', skin: '#f6d2b0', outfit: '#3d7bd8', accent: '#9fe3ff' },
  },
  {
    id: 'c07', name: '용기사 카이', rarity: 'SSR',
    hp: 240, atk: 24, speed: 3.4, range: 1.6,
    skill: 'breath', skillName: '용의 숨결', skillDesc: '화면의 모든 적에게 공격력 3배 피해', skillCd: 9,
    colors: { hair: '#c0392b', skin: '#f2c7a0', outfit: '#2c2c3a', accent: '#e67e22' },
  },
  {
    id: 'c08', name: '별빛 성녀 아리', rarity: 'SSR',
    hp: 180, atk: 20, speed: 3.4, range: 4,
    skill: 'heal', skillName: '별의 축복', skillDesc: '체력을 모두 회복하고 주변 적에게 피해', skillCd: 10,
    colors: { hair: '#f7e08a', skin: '#f9dcc0', outfit: '#ffffff', accent: '#f1c40f' },
  },
];

export const CHARACTER_BY_ID: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c])
);

export const RARITY_COLOR: Record<Rarity, string> = {
  R: '#8aa0b8',
  SR: '#b06ad9',
  SSR: '#f0b429',
};

// 서버의 pull_gacha와 같은 값 (앱에 확률을 공개하기 위한 표시용)
export const GACHA_RATES: { rarity: Rarity; percent: number }[] = [
  { rarity: 'SSR', percent: 3 },
  { rarity: 'SR', percent: 17 },
  { rarity: 'R', percent: 80 },
];
export const GACHA_COST = { 1: 100, 10: 900 } as const;

// 8x8 도트 그림. H 머리 S 피부 E 눈 O 옷 A 장식 L 다리
export const HERO_PIXELS = [
  '..HHHH..',
  '.HHHHHH.',
  '.HSSSSH.',
  '.SESSES.',
  '..SSSS..',
  '.OOAAOO.',
  '.OOOOOO.',
  '..L..L..',
];

const paletteCache = new Map<string, Record<string, string>>();

/** 같은 캐릭터에는 항상 같은 객체를 돌려줌 (Sprite가 다시 그려지지 않게) */
export function heroPalette(c: CharacterDef): Record<string, string> {
  let p = paletteCache.get(c.id);
  if (!p) {
    p = {
      H: c.colors.hair,
      S: c.colors.skin,
      E: '#222222',
      O: c.colors.outfit,
      A: c.colors.accent,
      L: '#3a2a1a',
    };
    paletteCache.set(c.id, p);
  }
  return p;
}
