// 캐릭터 정의. id와 등급은 supabase/schema.sql의 characters 표와 같아야 합니다.
// 등급(뽑기 확률)은 서버가 정하고, 능력치와 그림은 앱이 가집니다.

export type Rarity = 'R' | 'SR' | 'SSR';

export type Role = '공격' | '방어' | '회복' | '지원';

export const ROLE_COLOR: Record<Role, string> = { 공격: '#ff8a7a', 방어: '#f1c40f', 회복: '#7dffa8', 지원: '#9fd8ff' };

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
  /** 파티 역할 */
  role: Role;
  /** 연계: 다른 캐릭터와 이어지는 효과 설명 */
  link: string;
  colors: { hair: string; skin: string; outfit: string; accent: string };
  /** 전용 무기 (5돌파에 해금, 그림: art/weapons/<id>.png) */
  weapon: { name: string; desc: string };
};

export const CHARACTERS: CharacterDef[] = [
  {
    id: 'c01', name: '견습 검사 루', rarity: 'R',
    hp: 140, atk: 14, speed: 3.2, range: 1.3,
    skill: 'spin', skillName: '회전베기', skillDesc: '주변 적에게 공격력 2배 피해', skillCd: 5,
    role: '공격', link: '얼어붙은 적에게 회전베기 2배',
    colors: { hair: '#8a5a2b', skin: '#f6d2b0', outfit: '#3b6fd8', accent: '#d9d9d9' },
    weapon: { name: '수련생의 목검', desc: '오래 휘둘러 손에 꼭 맞는 목검' },
  },
  {
    id: 'c02', name: '숲의 궁수 미아', rarity: 'R',
    hp: 100, atk: 11, speed: 3.4, range: 4.5,
    skill: 'volley', skillName: '연사', skillDesc: '가까운 적 3명에게 화살 + 표식(받는 피해 +25%)', skillCd: 5,
    role: '지원', link: '표식 남기기: 모든 동료의 공격이 25% 더 아픔',
    colors: { hair: '#e0b040', skin: '#f6d2b0', outfit: '#3f9a4a', accent: '#7a4e22' },
    weapon: { name: '바람결 장궁', desc: '숲의 바람을 실어 멀리 날아가는 활' },
  },
  {
    id: 'c03', name: '견습 마법사 토토', rarity: 'R',
    hp: 90, atk: 10, speed: 3.0, range: 3.5,
    skill: 'nova', skillName: '불꽃 고리', skillDesc: '넓은 범위에 공격력 2.5배 피해 + 화상', skillCd: 7,
    role: '공격', link: '표식 난 적에게 불꽃 고리 1.5배, 화상을 남김',
    colors: { hair: '#5b3fa8', skin: '#f6d2b0', outfit: '#7b4fd6', accent: '#ffcc33' },
    weapon: { name: '불씨 지팡이', desc: '끝에서 꺼지지 않는 불씨가 타오르는 지팡이' },
  },
  {
    id: 'c04', name: '방패병 단', rarity: 'R',
    hp: 220, atk: 9, speed: 2.6, range: 1.2,
    skill: 'shield', skillName: '철벽', skillDesc: '가까운 동료까지 3초 동안 피해 무시, 적을 끌어당김(도발)', skillCd: 8,
    role: '방어', link: '도발: 3초 동안 적이 단만 노림',
    colors: { hair: '#3a3a3a', skin: '#e8b996', outfit: '#8a8f99', accent: '#c9a23a' },
    weapon: { name: '성문 방패', desc: '무너진 성문 조각으로 만든 커다란 방패' },
  },
  {
    id: 'c05', name: '바람술사 세라', rarity: 'SR',
    hp: 130, atk: 16, speed: 4.2, range: 3.5,
    skill: 'dash', skillName: '질풍', skillDesc: '바라보는 방향으로 돌진하며 피해', skillCd: 4,
    role: '공격', link: '화상 입은 적에게 질풍 2배',
    colors: { hair: '#7fd6c2', skin: '#f6d2b0', outfit: '#2a9d8f', accent: '#ffffff' },
    weapon: { name: '질풍 부채', desc: '한 번 휘두르면 돌풍이 이는 부채' },
  },
  {
    id: 'c06', name: '얼음 마녀 리나', rarity: 'SR',
    hp: 120, atk: 15, speed: 3.2, range: 4,
    skill: 'freeze', skillName: '빙결', skillDesc: '모든 적을 3초 동안 얼림', skillCd: 9,
    role: '지원', link: '얼리기: 회전베기·용의 숨결이 강해짐',
    colors: { hair: '#cfe8ff', skin: '#f6d2b0', outfit: '#3d7bd8', accent: '#9fe3ff' },
    weapon: { name: '서리꽃 홀', desc: '얼음 꽃이 피어 있는 홀' },
  },
  {
    id: 'c07', name: '용기사 카이', rarity: 'SSR',
    hp: 240, atk: 24, speed: 3.4, range: 1.6,
    skill: 'breath', skillName: '용의 숨결', skillDesc: '넓은 범위(8칸)의 적에게 공격력 3배 피해', skillCd: 9,
    role: '공격', link: '얼어붙은 적에게 용의 숨결 1.5배',
    colors: { hair: '#c0392b', skin: '#f2c7a0', outfit: '#2c2c3a', accent: '#e67e22' },
    weapon: { name: '용린 창', desc: '용의 비늘로 감싼 창. 숨결을 담는다' },
  },
  {
    id: 'c08', name: '별빛 성녀 아리', rarity: 'SSR',
    hp: 180, atk: 20, speed: 3.4, range: 4,
    skill: 'heal', skillName: '별의 축복', skillDesc: '파티 전원 체력 40% 회복 + 주변 적에게 피해', skillCd: 14,
    role: '회복', link: '파티 전원 회복',
    colors: { hair: '#f7e08a', skin: '#f9dcc0', outfit: '#ffffff', accent: '#f1c40f' },
    weapon: { name: '별자리 성배', desc: '별빛을 모아 상처를 낫게 하는 성배' },
  },
];

export const CHARACTER_BY_ID: Record<string, CharacterDef> = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c])
);

export const RARITY_COLOR: Record<Rarity, string> = {
  R: '#a9bdd6',
  SR: '#c79bff',
  SSR: '#ffc95e',
};

// 서버의 gacha_pull과 같은 값 (확률 공개용)
export const GACHA_RATES: { rarity: Rarity; percent: number }[] = [
  { rarity: 'SSR', percent: 3 },
  { rarity: 'SR', percent: 17 },
  { rarity: 'R', percent: 80 },
];
export const GACHA_COST = { 1: 100, 10: 900 } as const;
