// 호감도·피로도와 캐릭터끼리의 눈치 (규칙 기반 시제품)
//
// - 성격(고정): 눈치력(남의 피로를 알아채는 정도), 표정 드러내기(자기 피로가 겉으로 보이는 정도)
// - 상태(변함): 호감도, 피로도. 전투에 나가면 피로가 쌓이고 시간이 지나면 풀림
// - 로비에서 대표 캐릭터를 누르면: 자기가 지쳤으면 티를 내거나 숨기고(표정),
//   다른 캐릭터가 지쳐 보이면 걱정하고(눈치 × 상대의 표정), 아니면 호감도 단계에 맞는 말을 함
//
// 서버에 supabase/v3.sql이 있으면 서버 값(호감도 보상 보석·피로 공격력 감소 포함)을 쓰고,
// 없으면 이 휴대폰에만 저장합니다(보상 없음).
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { CHARACTER_BY_ID } from './characters';
import { LOBBY_LINES, DEFAULT_GREETING } from './story';

export type Traits = { perceptive: number; expressive: number };

/** 성격 0~100 */
export const TRAITS: Record<string, Traits> = {
  c01: { perceptive: 40, expressive: 90 }, // 루: 솔직, 얼굴에 다 드러남
  c02: { perceptive: 75, expressive: 50 }, // 미아: 사냥꾼의 눈
  c03: { perceptive: 30, expressive: 85 }, // 토토: 둔하지만 감정 풍부
  c04: { perceptive: 60, expressive: 15 }, // 단: 무뚝뚝, 힘들어도 안 드러냄
  c05: { perceptive: 55, expressive: 70 }, // 세라: 바람처럼 가벼움
  c06: { perceptive: 80, expressive: 10 }, // 리나: 다 알지만 티 안 냄
  c07: { perceptive: 70, expressive: 30 }, // 카이: 노련함
  c08: { perceptive: 95, expressive: 40 }, // 아리: 치유사, 누구보다 먼저 알아챔
};

export type BondState = { aff: number; fatigue: number; at: number };
type Store = { chars: Record<string, BondState>; tapDay: string; taps: Record<string, number> };

const KEY = 'bond:v1';
const RECOVER_PER_HOUR = 12;
export const TIRED = 55; // 이 이상이면 지친 상태
const AFF_STEPS = [0, 10, 30, 60, 100]; // ♥1~♥5

let store: Store = { chars: {}, tapDay: '', taps: {} };
let loaded = false;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());
const save = () => AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => {});

export async function loadBond() {
  if (loaded) return;
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) store = { ...store, ...JSON.parse(raw) };
  } catch {
    // 못 읽으면 처음부터
  }
  loaded = true;
  emit();
}

// 서버 값 (GameContext가 상태를 받을 때마다 넣어 줌)
let server: Record<string, BondState> | null = null;
export function setServerBonds(bonds: Record<string, { aff: number; fatigue: number }> | undefined, at: number) {
  if (!bonds) return;
  server = {};
  for (const [id, b] of Object.entries(bonds)) server[id] = { aff: b.aff, fatigue: b.fatigue, at };
  emit();
}
export const bondOnServer = () => server !== null;

/** 지금 시각 기준(피로 회복 반영)의 상태 */
export function bondOf(id: string, now = Date.now()): BondState {
  const b = (server ? server[id] : store.chars[id]) ?? { aff: 0, fatigue: 0, at: now };
  const hours = Math.max(0, now - b.at) / 3_600_000;
  return { aff: b.aff, fatigue: Math.max(0, b.fatigue - hours * RECOVER_PER_HOUR), at: now };
}

function update(id: string, f: (b: BondState) => BondState) {
  store.chars[id] = f(bondOf(id));
  save();
  emit();
}

export function affLevel(aff: number): number {
  let lv = 1;
  AFF_STEPS.forEach((t, i) => {
    if (aff >= t) lv = i + 1;
  });
  return lv;
}
/** 다음 ♥까지 [현재, 필요] (최대면 null) */
export function affProgress(aff: number): [number, number] | null {
  const lv = affLevel(aff);
  if (lv >= AFF_STEPS.length) return null;
  return [aff - AFF_STEPS[lv - 1], AFF_STEPS[lv] - AFF_STEPS[lv - 1]];
}

/** 전투가 끝났을 때(서버가 없을 때만): 나간 캐릭터 피로 증가, 호감도 조금 */
export function afterBattle(id: string, won: boolean) {
  if (server) return;
  update(id, (b) => ({ ...b, fatigue: Math.min(100, b.fatigue + (won ? 18 : 26)), aff: b.aff + (won ? 3 : 1) }));
}

/** 파티 전투 뒤(서버가 없을 때): 리더는 afterBattle, 동료는 조금 덜, 쉰 캐릭터는 피로 -8 (supabase/v6.sql과 같음) */
export function afterPartyBattle(party: string[], won: boolean, all: string[]) {
  if (server) return;
  if (party[0]) afterBattle(party[0], won);
  for (const id of party.slice(1)) update(id, (b) => ({ ...b, fatigue: Math.min(100, b.fatigue + (won ? 12 : 18)), aff: b.aff + (won ? 2 : 1) }));
  for (const id of all) if (!party.includes(id)) update(id, (b) => ({ ...b, fatigue: Math.max(0, b.fatigue - 8) }));
}

/** 로비에서 눌렀을 때(서버가 없을 때): 하루 5번까지 호감도 +1 */
export function tapAffLocal(id: string) {
  const day = new Date().toDateString();
  if (store.tapDay !== day) {
    store.tapDay = day;
    store.taps = {};
  }
  if ((store.taps[id] ?? 0) >= 5) return;
  store.taps[id] = (store.taps[id] ?? 0) + 1;
  update(id, (b) => ({ ...b, aff: b.aff + 1 }));
}

/** 겉으로 보이는 피로 = 실제 피로 × 표정 드러내기 */
const shownFatigue = (id: string) => bondOf(id).fatigue * (0.3 + 0.7 * ((TRAITS[id]?.expressive ?? 50) / 100));
/** observer가 target의 피로를 알아채나: 보이는 피로 × 눈치력 */
function notices(observer: string, target: string): boolean {
  if (bondOf(target).fatigue < TIRED) return false;
  const eye = 0.35 + 0.65 * ((TRAITS[observer]?.perceptive ?? 50) / 100);
  return shownFatigue(target) * eye >= 28;
}

const short = (id: string) => CHARACTER_BY_ID[id]?.name.split(' ').pop() ?? '';

// ---------------- 대사 ----------------
// 지쳤을 때, 티를 내는 말
const TIRED_OPEN: Record<string, string[]> = {
  c01: ['헥헥… 길잡이님, 저 잠깐만 앉아도 돼요?', '팔이… 목검이 오늘따라 무거워요…'],
  c02: ['시위를 너무 당겼나 봐요. 손끝이 저려요.', '오늘은… 화살 대신 낮잠을 쏘고 싶어요.'],
  c03: ['으아, 마력이 바닥이에요. 불씨도 졸려 보여요…', '책 펴 놓고 졸았어요. 눈썹은 무사해요!'],
  c04: ['…솔직히, 방패가 조금 무겁습니다.'],
  c05: ['바람도 쉬는 날이 있어야지. 오늘은 나도 좀…', '부채질할 힘도 없어. 대신 부쳐 줄래?'],
  c06: ['…졸려. 말 걸지 마.'],
  c07: ['창끝이 무뎌졌군. 나도, 창도 쉬어야겠어.'],
  c08: ['별빛이 조금 흐려졌어요. 저도 쉬어야 할까 봐요.'],
};
// 지쳤지만 숨기는 말 (표정을 잘 안 드러내는 캐릭터)
const TIRED_HIDE: Record<string, string[]> = {
  c01: ['괜찮아요! 진짜로요! …진짜로요.'],
  c02: ['저요? 멀쩡해요. 바람 방향이나 봐요.'],
  c03: ['아직 할 수 있어요! …아마도요!'],
  c04: ['이상 없습니다. 다음 임무를.', '…괜찮습니다. 신경 쓰지 마십시오.'],
  c05: ['나? 쌩쌩하지! 하하… 하.'],
  c06: ['…아무렇지 않아. 쳐다보지 마.', '별일 없어. 왜.'],
  c07: ['이 정도로 지칠 몸이었으면 용은 못 탔지.'],
  c08: ['저는 괜찮아요. 다른 분들부터 살펴 주세요.'],
};
// 호감도가 높으면 숨기던 걸 털어놓음
const TIRED_CONFESS: Record<string, string> = {
  c01: '길잡이님한테만 말하는 건데요… 사실 좀 힘들어요.',
  c02: '당신한테는 못 숨기겠네요. 조금 지쳤어요.',
  c03: '사실… 지팡이 드는 것도 힘들어요. 비밀이에요!',
  c04: '…당신에게는 말씀드리죠. 오늘은 조금 지쳤습니다.',
  c05: '너한테만 하는 말인데, 오늘은 바람이 안 불어.',
  c06: '…너니까 말하는 거야. 조금 피곤해. 그게 다야.',
  c07: '길잡이, 너한테까지 허세 부릴 필요는 없겠지. 쉬고 싶군.',
  c08: '길잡이님 앞에서는… 조금만 기대도 될까요.',
};
// 다른 캐릭터가 지쳐 보일 때 (n = 상대 이름)
const WORRY: Record<string, ((n: string) => string)[]> = {
  c01: [(n) => `${n} 요즘 엄청 지쳐 보여요. 제가 대신 나갈까요?`, (n) => `${n}, 아까 한숨 쉬던데… 괜찮은 걸까요?`],
  c02: [(n) => `${n} 발걸음이 무거워졌어요. 오늘은 쉬게 해 주세요.`, (n) => `${n} 쪽 바람이 축 처졌어요. 눈치채셨어요?`],
  c03: [(n) => `어? ${n} 표정이 좀 이상해요. 배고픈 걸까요?`, (n) => `${n}한테 불씨 하나 줄까요? 따뜻하면 힘이 날지도!`],
  c04: [(n) => `${n}의 상태가 좋지 않습니다. 교대를 건의합니다.`, (n) => `${n}, 숨이 거칩니다. 오늘 경계는 제가 서겠습니다.`],
  c05: [(n) => `${n}, 바람에 날아갈 것처럼 휘청거리던데?`, (n) => `${n} 좀 쉬게 해 줘. 재미없는 얼굴이 됐어.`],
  c06: [(n) => `…${n}, 많이 지쳤어. 너 몰랐어?`, (n) => `${n} 무리시키지 마. …그냥 그렇다고.`],
  c07: [(n) => `${n} 녀석, 한계야. 길잡이라면 그쯤은 봐야지.`, (n) => `${n}, 창을 쥔 손이 떨리더군. 하루 쉬게 해.`],
  c08: [(n) => `${n}님 많이 지쳐 보여요. 오늘은 쉬게 해 주시겠어요?`, (n) => `${n}님 상처보다 마음이 더 지친 것 같아요.`],
};
// 상대가 숨기고 있는데도 알아챘을 때 (눈치가 아주 좋은 캐릭터)
const WORRY_HIDDEN: Record<string, (n: string) => string> = {
  c02: (n) => `${n}, 괜찮다고는 하는데요… 활시위처럼 팽팽해요.`,
  c06: (n) => `${n}, 괜찮은 척하는 거 다 보여. 바보같이.`,
  c07: (n) => `${n}, 괜찮다고 하겠지. 그런 놈일수록 먼저 쓰러져.`,
  c08: (n) => `${n}님은 괜찮다고 하시지만… 저는 알 수 있어요.`,
  c04: (n) => `${n}, 말은 안 하지만 지쳐 있습니다. 저도 그래 봐서 압니다.`,
};
// 호감도 ♥3 이상에서 더해지는 말
const BOND_LINES: Record<string, string[][]> = {
  // [♥3, ♥4, ♥5]
  c01: [['길잡이님이랑 다니니까 견습 딱지가 덜 창피해요.'], ['언젠가 제가 길잡이님을 지켜 드릴게요!'], ['길잡이님은 제 첫 번째 스승이에요. 진짜로요.']],
  c02: [['당신 발소리는 이제 멀리서도 알아요.'], ['숲에 가면 제일 좋은 자리를 알려 줄게요.'], ['제 화살이 빗나가지 않는 건, 당신이 옆에 있어서예요.']],
  c03: [['길잡이님 앞에서는 주문이 덜 꼬여요!'], ['새 마법 생기면 길잡이님한테 제일 먼저 보여 줄래요.'], ['불씨처럼, 길잡이님 옆은 따뜻해요.']],
  c04: [['당신의 등은 제가 맡겠습니다.'], ['…당신과 있으면 방패가 가볍게 느껴집니다.'], ['이 성문이 무너져도, 당신 앞은 무너지지 않습니다.']],
  c05: [['너랑 있으면 바람이 재밌게 불어.'], ['다음엔 바람 타고 같이 날아 보자!'], ['어디로 불든, 난 네 쪽으로 불 거야.']],
  c06: [['…너는 시끄럽지 않아서 괜찮아.'], ['서리꽃, 너한테만 하나 줄게. 녹이지 마.'], ['…곁에 있어도 돼. 너라면.']],
  c07: [['너, 생각보다 배짱이 있군.'], ['등을 맡길 만한 녀석은 오랜만이야.'], ['내 창은 이제 네 길을 위해 휘두른다.']],
  c08: [['길잡이님의 별등은 제 기도보다 밝아요.'], ['길잡이님이 다치면… 제가 제일 먼저 달려갈게요.'], ['꺼진 별이 다 켜져도, 곁에 있어 주세요.']],
};

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

/**
 * 로비에서 speaker를 눌렀을 때 할 말. others = 가진 다른 캐릭터들.
 * 순서: ① 자기가 지침(티 내기 / 숨기기 / 호감도 ♥3↑이면 털어놓기) ② 지친 동료 걱정 ③ 호감도 대사
 */
export function lobbyLine(speaker: string, others: string[]): string {
  return lobbyTalk(speaker, others).text;
}


// 시간대 인사: 로비에 들어와 처음 말을 걸 때, 그 뒤로는 가끔
type Slot = 'dawn' | 'morning' | 'day' | 'night';
const slotNow = (h = new Date().getHours()): Slot => (h < 5 ? 'dawn' : h < 11 ? 'morning' : h < 18 ? 'day' : 'night');
const TIME_LINES: Record<string, Record<Slot, [string, Mood]>> = {
  c01: {
    dawn: ['길잡이님, 아직 안 주무셨어요? …저도 사실 경계 서느라 못 잤어요.', 'surprised'],
    morning: ['좋은 아침이에요! 새벽 수련 끝내고 왔어요. 오늘도 힘내요!', 'happy'],
    day: ['점심은 드셨어요? 수비대 식당 수프, 생각보다 맛있어요!', 'smile'],
    night: ['밤이 깊었어요. 별등 불빛 아래면 안심이 돼요.', 'smile'],
  },
  c02: {
    dawn: ['새벽 숲은 조용해서 좋아요. …당신도 잠이 안 와요?', 'neutral'],
    morning: ['아침 이슬 냄새가 나요. 사냥하기 딱 좋은 날씨예요.', 'smile'],
    day: ['한낮엔 짐승들도 쉬어요. 우리도 조금 쉬어요.', 'smile'],
    night: ['밤눈은 제가 제일 밝아요. 경계는 맡겨 줘요.', 'neutral'],
  },
  c03: {
    dawn: ['으아, 벌써 새벽이에요? 주문서 읽다가 날이 샜어요…', 'surprised'],
    morning: ['좋은 아침이에요! 오늘은 눈썹 안 태우고 하루를 보내 볼게요!', 'happy'],
    day: ['낮에는 별이 안 보여서 별자리 마법 연습을 못 해요. 아쉬워라.', 'sad'],
    night: ['밤이다! 별이 잘 보여요. 같이 별자리 이어 볼래요?', 'happy'],
  },
  c04: {
    dawn: ['새벽 경계 교대 시간입니다. …길잡이께서 일찍 나오셨군요.', 'neutral'],
    morning: ['좋은 아침입니다. 성문 상태는 이상 없습니다.', 'smile'],
    day: ['햇볕이 좋군요. 방패를 말리기 좋은 날입니다.', 'smile'],
    night: ['밤에는 제가 문 앞을 지키겠습니다. 편히 쉬십시오.', 'neutral'],
  },
  c05: {
    dawn: ['쉿, 이 시간엔 그림자가 제일 길어. 내 시간이지.', 'smile'],
    morning: ['아침부터 날 찾았어? 바람이 알려 줬구나.', 'happy'],
    day: ['낮잠 자기 좋은 지붕을 찾았어. 비밀이야.', 'smile'],
    night: ['밤바람 좋다. 이럴 땐 멀리까지 정찰 나가고 싶어져.', 'neutral'],
  },
  c06: {
    dawn: ['…새벽 서리가 제일 예뻐. 그것 때문에 일어난 거야. 너 때문 아니고.', 'neutral'],
    morning: ['…아침이네. 차가운 물 한 잔 마셔. 정신 들 거야.', 'neutral'],
    day: ['더워. 얼음 하나 만들어 줄까? …특별히야.', 'smile'],
    night: ['밤엔 조용해서 좋아. …옆에 있어도 돼. 조용히 있으면.', 'smile'],
  },
  c07: {
    dawn: ['새벽 하늘은 용이 날던 시간이다. …괜히 올려다보게 되는군.', 'sad'],
    morning: ['일어났나. 창 휘두를 준비는 끝났다.', 'neutral'],
    day: ['한낮의 해는 용의 숨결 같군. 나쁘지 않아.', 'smile'],
    night: ['밤길은 위험하다. 나가려면 날 데려가라.', 'neutral'],
  },
  c08: {
    dawn: ['새벽 기도를 드리는 중이었어요. 오늘 하루도 모두 무사하기를.', 'smile'],
    morning: ['좋은 아침이에요, 길잡이님. 오늘도 함께라서 기뻐요.', 'happy'],
    day: ['햇살이 따뜻하네요. 별빛과는 또 다른 축복이에요.', 'smile'],
    night: ['별이 보이는 밤이에요. 꺼진 별등 대신 저 별들이 우리를 지켜 줄 거예요.', 'smile'],
  },
};
const greeted = new Set<string>();

// 스토리 진행에 맞춘 대사: 마지막으로 깬 장(5·10·15 클리어)에 따라 가끔 나옴
let chaptersDone = 0;
export function setStoryProgress(stages: Record<string, number> | undefined) {
  chaptersDone = [5, 10, 15, 20].filter((id) => (stages?.[String(id)] ?? 0) > 0).length;
}
const PROGRESS_LINES: Record<string, [string, Mood][]> = {
  c01: [
    ['첫 별등이 켜진 뒤로 성채 사람들이 웃기 시작했어요. 길잡이님 덕분이에요!', 'happy'],
    ['별등이 두 개! 수비대 대장님이 보셨으면 깜짝 놀라셨을 거예요.', 'happy'],
    ['하늘의 끝… 어디인지 몰라도 따라갈게요. 견습 완장 차고서라도요!', 'smile'],
    ['모든 별등이 켜졌어요! …그래도 종이 아직 떨려요. 다음엔 어디로 갈까요?', 'happy'],
  ],
  c02: [
    ['숲 안쪽 길이 다시 보여요. 별등 빛이 거기까지 닿나 봐요.', 'smile'],
    ['리나 씨가 서리꽃을 하나 줬어요. 하얀색이요. 좋은 징조래요.', 'smile'],
    ['가라앉은 성에서 본 일지가 자꾸 생각나요. 별이 떨어진다니…', 'sad'],
    ['숲이 원래대로 돌아왔어요. 이제 지도를 매일 새로 안 그려도 돼요.', 'smile'],
  ],
  c03: [
    ['깨진 왕관 조각, 제가 연구용으로 하나 챙겼어요! …위험한가요?', 'surprised'],
    ['별등 두 개 사이를 이으면 별자리가 돼요! 하나만 더 켜면 삼각형!', 'happy'],
    ['서고에서 가져온 책, 밤새 읽었어요. 별등 만드는 법이 있었어요!', 'happy'],
    ['하늘에 새 별이 생겼어요! 별자리 책에 제가 이름을 적어도 될까요?', 'happy'],
  ],
  c04: [
    ['성벽 너머로 길이 보입니다. 몇 년 만에 교대 없이 잠을 잤습니다.', 'smile'],
    ['용기사가 돌아왔습니다. 옛 왕국의 기사가 둘이 되었군요.', 'smile'],
    ['가라앉은 성의 성문… 제 방패만큼 오래 버틴 문이었습니다.', 'neutral'],
    ['모든 성문이 열렸습니다. …이제야 방패를 내려놓고 쉬어도 되겠군요.', 'smile'],
  ],
  c05: [
    ['별등이 켜지니까 그림자가 짧아졌어. 숨기는 어려워졌는데… 나쁘지 않아.', 'smile'],
    ['왕관 주인이 별등 켜지는 걸 느낀다고 했지? 지금쯤 꽤 초조할걸.', 'happy'],
    ['하늘의 끝까지 가는 길은 내가 먼저 살펴볼게. 정찰꾼이니까.', 'neutral'],
    ['다 끝났는데 바람이 아직 이상한 쪽으로 불어. 종이랑 같은 방향이야.', 'neutral'],
  ],
  c06: [
    ['…별등 덕에 정원 얼음이 조금 하얘졌어. 고맙다는 말은 안 할 거야.', 'neutral'],
    ['왕관을 같이 얼려 부순 거, 꽤 괜찮았어. …또 해도 돼.', 'smile'],
    ['호수 위 별등, 얼음에 비치면 두 개처럼 보여. …보러 갈래?', 'smile'],
    ['…서리꽃이 전부 하얗게 폈어. 보여 주고 싶었어. 그냥, 너한테.', 'smile'],
  ],
  c07: [
    ['첫 별등이라. 왕국이 무너진 밤 이후 처음 보는 불빛이군.', 'neutral'],
    ['해골 왕을 두 번 쓰러뜨렸다. 이번엔 다시 일어나지 못할 거다.', 'smile'],
    ['하늘의 끝… 용이 있었다면 단숨에 날아갔을 텐데.', 'sad'],
    ['하늘을 걸어 봤다. 용과 날던 때가 떠오르더군. …고맙다, 길잡이.', 'smile'],
  ],
  c08: [
    ['별빛 너머에서 첫 별등이 켜지는 걸 봤어요. 정말 아름다웠어요.', 'smile'],
    ['이제 별빛 너머가 아니라 이 땅에서 함께 걸을 수 있어요.', 'happy'],
    ['스승님은 별을 지키고 싶으셨던 거예요. 방법이 틀렸을 뿐… 꼭 만나서 말할래요.', 'sad'],
    ['밤마다 스승님 별에 인사해요. 오늘은 길잡이님 이야기를 했어요.', 'happy'],
  ],
};


function lobbyTalk(speaker: string, others: string[]): Talk {
  const me = bondOf(speaker);
  const tr = TRAITS[speaker] ?? { perceptive: 50, expressive: 50 };
  const lv = affLevel(me.aff);
  const say = (text: string, mood: Mood): Talk => ({ who: speaker, text, mood });

  // 지쳤어도 매번 그 얘기만 하진 않음 (절반쯤은 평소 대사·표정)
  if (me.fatigue >= TIRED && Math.random() < 0.5) {
    if (tr.expressive >= 50) return say(pick(TIRED_OPEN[speaker] ?? ['조금 지쳤어요…']), me.fatigue >= 80 ? 'damaged' : 'sad');
    if (lv >= 3) return say(TIRED_CONFESS[speaker] ?? '사실 조금 지쳤어요.', 'sad');
    return say(pick(TIRED_HIDE[speaker] ?? ['괜찮아요.']), FORCED_SMILE.has(speaker) ? 'smile' : 'neutral');
  }

  // 방금 다녀온 전투 이야기 (한 번만)
  const r = recent[speaker];
  if (r && !r.told && Date.now() - r.t < RECENT_MS) {
    r.told = true;
    const hurt = !r.won || r.hp < 0.5;
    return say(pick((r.won ? AFTER_WIN : AFTER_LOSS)[speaker] ?? [r.won ? '이겼어요!' : '다음엔 꼭 이길게요…']), hurt ? 'damaged' : 'happy');
  }

  // 알아챈 동료 중 가장 지친 사람
  const tired = others
    .filter((o) => o !== speaker && notices(speaker, o))
    .sort((a, b) => bondOf(b).fatigue - bondOf(a).fatigue)[0];
  if (tired && Math.random() < 0.55) {
    const hiding = (TRAITS[tired]?.expressive ?? 50) < 40;
    const hid = WORRY_HIDDEN[speaker];
    const mood: Mood = GRUFF.has(speaker) ? 'angry' : 'sad';
    if (hiding && hid) return say(hid(short(tired)), mood);
    return say(pick(WORRY[speaker] ?? [(n: string) => `${n}, 좀 지쳐 보여요.`])(short(tired)), mood);
  }

  // 시간대 인사: 처음 한 번은 꼭, 그 뒤로는 가끔
  const tl = TIME_LINES[speaker]?.[slotNow()];
  if (tl && (!greeted.has(speaker) || Math.random() < 0.15)) {
    greeted.add(speaker);
    return say(tl[0], tl[1]);
  }

  const prog = chaptersDone > 0 ? PROGRESS_LINES[speaker]?.[chaptersDone - 1] : undefined;
  if (prog && Math.random() < 0.2) return say(prog[0], prog[1]);

  const base = LOBBY_LINES[speaker] ?? [DEFAULT_GREETING];
  const extra = lv >= 3 ? (BOND_LINES[speaker] ?? []).slice(0, lv - 2).flat() : [];
  // 높은 단계일수록 새 대사가 자주 나옴
  if (extra.length && Math.random() < 0.6) return say(pick(extra), 'happy');
  const i = Math.floor(Math.random() * base.length);
  return say(base[i], LINE_MOOD[speaker]?.[i] ?? 'smile');
}

/** 화면이 호감도·피로 변화를 따라 다시 그려지게 */
export function useBond(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    const f = () => setV((x) => x + 1);
    listeners.add(f);
    loadBond();
    const t = setInterval(f, 60_000); // 피로 회복 반영
    return () => {
      listeners.delete(f);
      clearInterval(t);
    };
  }, []);
  return v;
}

// ---------------- 로비 두 사람 대화 ----------------
// 걱정을 받았을 때 대답: 표정을 드러내는 캐릭터는 인정, 아니면 부정
const REPLY_ADMIT: Record<string, string> = {
  c01: '헤헤… 들켰네요. 사실 좀 힘들어요.',
  c02: '…네, 솔직히 좀 지쳤어요.',
  c03: '으앙, 맞아요! 마력이 바닥났어요!',
  c04: '…부정하지 않겠습니다.',
  c05: '에이, 들켰다. 바람 빠진 풍선이야, 지금.',
  c06: '…시끄러. 그래, 좀 피곤해.',
  c07: '흥, 눈이 좋군. 좀 쉬지.',
  c08: '…들켜 버렸네요. 조금만 쉴게요.',
};
const REPLY_DENY: Record<string, string> = {
  c01: '아, 아니에요! 쌩쌩해요!',
  c02: '괜찮아요. 신경 쓰지 마세요.',
  c03: '저 멀쩡해요! …하품은 그냥 하품이에요!',
  c04: '이상 없습니다.',
  c05: '무슨 소리야, 나 완전 쌩쌩해!',
  c06: '…괜찮다니까. 쳐다보지 마.',
  c07: '이 정도로 쓰러질 몸이 아니다.',
  c08: '저는 괜찮아요. 걱정해 줘서 고마워요.',
};
// 평소 대꾸
const REPLY_OK: Record<string, string[]> = {
  c01: ['저도요! 저도 같이 갈래요!', '와, 멋있다…!'],
  c02: ['후훗, 그렇네요.', '바람이 맞장구치네요.'],
  c03: ['오오, 그거 책에서 봤어요!', '저도 해 볼래요! …앗 뜨거.'],
  c04: ['동의합니다.', '…그렇군요.'],
  c05: ['하하, 재밌겠다!', '그럼 내가 바람 좀 불어 줄게.'],
  c06: ['…흥. 나쁘지 않네.', '시끄러워. …근데 맞는 말이야.'],
  c07: ['제법이군.', '하, 마음에 드는 소리야.'],
  c08: ['후후, 다들 든든하네요.', '별빛도 기뻐하는 것 같아요.'],
};

export type Talk = { who: string; text: string; mood: Mood };

/**
 * 로비에 둘이 서 있을 때: a(대표)를 누르면 a가 말하고, 가끔 b가 대꾸함.
 * 지친 쪽이 있으면 다른 쪽이 눈치로 알아채고 걱정 → 지친 쪽은 표정 성격대로 인정하거나 부정.
 */
export function lobbyDuo(a: string, b: string, others: string[]): Talk[] {
  const name = (id: string) => short(id);
  const worry = (who: string, about: string): Talk => {
    const hiding = (TRAITS[about]?.expressive ?? 50) < 40;
    const hid = WORRY_HIDDEN[who];
    const text = hiding && hid ? hid(name(about)) : pick(WORRY[who] ?? [(n: string) => `${n}, 좀 지쳐 보여요.`])(name(about));
    return { who, text, mood: GRUFF.has(who) ? 'angry' : 'sad' };
  };
  const answer = (who: string): Talk => {
    const open = (TRAITS[who]?.expressive ?? 50) >= 50;
    // 호감도가 높으면 길잡이 앞이라 솔직해짐
    const trust = affLevel(bondOf(who).aff) >= 3;
    if (open || trust) return { who, text: REPLY_ADMIT[who] ?? '…응.', mood: bondOf(who).fatigue >= 80 ? 'damaged' : 'sad' };
    // 부정할 때: 무뚝뚝한 쪽은 버럭, 밝은 쪽은 억지 웃음
    return { who, text: REPLY_DENY[who] ?? '괜찮아.', mood: GRUFF.has(who) ? 'angry' : FORCED_SMILE.has(who) ? 'smile' : 'neutral' };
  };
  if (notices(a, b) && Math.random() < 0.4) return [worry(a, b), answer(b)];
  if (notices(b, a) && Math.random() < 0.35) return [worry(b, a), answer(a)];
  const first = lobbyTalk(a, others);
  if (Math.random() < 0.45) return [first, { who: b, text: pick(REPLY_OK[b] ?? ['응.']), mood: b === 'c06' ? 'angry' : b === 'c04' ? 'neutral' : 'smile' }];
  return [first];
}

/** 로비에 같이 세울 동료: 가장 지친 동료(아무도 안 지쳤으면 호감도 높은 순) */
export function pickCompanion(rep: string, owned: string[]): string | null {
  const others = owned.filter((o) => o !== rep);
  if (!others.length) return null;
  return others.sort((x, y) => {
    const fx = bondOf(x).fatigue >= TIRED ? 1 : 0;
    const fy = bondOf(y).fatigue >= TIRED ? 1 : 0;
    return fy - fx || bondOf(y).aff - bondOf(x).aff || x.localeCompare(y);
  })[0];
}

// ---------------- 표정 ----------------
// 평소 대사(story.ts LOBBY_LINES)마다 표정. 같은 순서
const LINE_MOOD: Record<string, Mood[]> = {
  c01: ['surprised', 'angry', 'happy'], // 오셨어요? / 견습 딱지 꼭 뗄 거예요(다짐) / 길도 밝아질 거예요!
  c02: ['smile', 'sad', 'happy'],
  c03: ['happy', 'smile', 'surprised'],
  c04: ['neutral', 'smile', 'sad'],
  c05: ['smile', 'happy', 'smile'],
  c06: ['angry', 'neutral', 'smile'],
  c07: ['happy', 'neutral', 'smile'],
  c08: ['sad', 'smile', 'happy'],
};
// 서 있는 그림의 표정 (art/expressions/<캐릭터>/<표정>.png, 없으면 지금 그림 + 감정 표시)
export type Mood = 'neutral' | 'smile' | 'happy' | 'angry' | 'sad' | 'surprised' | 'damaged';
/** 걱정·부정할 때 버럭하는 무뚝뚝한 캐릭터 */
const GRUFF = new Set(['c06', 'c07']);
/** 지친 걸 숨길 때 억지로 웃는 캐릭터 */
const FORCED_SMILE = new Set(['c01', 'c03', 'c05']);
/** 쓰다듬으면 화내기보다 깜짝 놀라는 캐릭터 */
const STARTLED = new Set(['c01', 'c03', 'c08']);

// 방금 다녀온 전투 (앱을 켜 둔 동안만 기억)
const RECENT_MS = 10 * 60 * 1000;
const recent: Record<string, { t: number; won: boolean; hp: number; told: boolean }> = {};
export function noteBattle(id: string, won: boolean, hpPct: number) {
  recent[id] = { t: Date.now(), won, hp: hpPct, told: false };
  emit();
}

const AFTER_WIN: Record<string, string[]> = {
  c01: ['방금 봤어요? 저 목검으로 해냈어요!'],
  c02: ['한 발도 안 빗나갔어요. 칭찬해 주세요.'],
  c03: ['불씨가 펑! 하고 터졌어요! 제가 했어요!'],
  c04: ['임무 완수. 방패에 흠집 하나 없습니다.'],
  c05: ['바람이 우리 편이었어. 신난다!'],
  c06: ['…당연한 결과야. 놀라지 마.'],
  c07: ['몸 풀기로는 나쁘지 않았군.'],
  c08: ['모두 무사해서 다행이에요.'],
};
const AFTER_LOSS: Record<string, string[]> = {
  c01: ['으… 다음엔 꼭 이길게요. 진짜로요.'],
  c02: ['바람을 잘못 읽었어요. 다시 가요.'],
  c03: ['콜록… 그을음만 잔뜩 먹었어요…'],
  c04: ['…방패가 밀렸습니다. 면목 없습니다.'],
  c05: ['쳇, 바람이 역풍이었어.'],
  c06: ['…아파. 보지 마.'],
  c07: ['흥, 이걸로 끝이 아니다.'],
  c08: ['상처는 금방 나을 거예요. 걱정 마세요.'],
};

/** 아무 말 안 할 때의 표정 */
export function idleMood(id: string): Mood {
  const b = bondOf(id);
  const expressive = TRAITS[id]?.expressive ?? 50;
  const r = recent[id];
  if (r && Date.now() - r.t < RECENT_MS && (!r.won || r.hp < 0.5)) return 'damaged';
  if (b.fatigue >= TIRED) {
    // 표정을 숨기는 캐릭터는 아주 지쳐야 티가 남
    if (expressive < 40) return b.fatigue >= 90 ? 'sad' : 'neutral';
    return b.fatigue >= 80 ? 'damaged' : 'sad';
  }
  if (r && Date.now() - r.t < RECENT_MS && r.won) return 'happy';
  return 'neutral';
}

// 머리 쓰다듬기: 호감도에 따라 반응 [♥1, ♥2, ♥3 이상]
const PAT: Record<string, [string, string, string]> = {
  c01: ['우왓?! 가, 갑자기 왜요!', '헤헤… 쓰다듬어 주시는 거예요?', '길잡이님 손은 따뜻해요. 조금만 더요!'],
  c02: ['머리는 만지지 마세요. 시위 당길 때 방해돼요.', '…바람인 줄 알았네요.', '후훗, 오늘은 특별히 허락해 줄게요.'],
  c03: ['모자 구겨져요! 으아악!', '헤헤, 칭찬이에요? 칭찬이죠?', '마력이 충전되는 기분이에요!'],
  c04: ['…무엇을 하시는 겁니까.', '…투구 위로는 아무 느낌도 없습니다.', '…나쁘지 않군요. 계속하셔도 됩니다.'],
  c05: ['어허, 머리 바람 다 흩어진다!', '간지러워! 하하!', '너라면 머리카락 다 흐트러져도 괜찮아.'],
  c06: ['손 치워. 얼려 버리기 전에.', '…뭐 하는 거야. 하지 말라고는 안 했어.', '…조금만이야. 딱 조금만.'],
  c07: ['내가 애냐.', '…흥, 용 말고 사람한테 쓰다듬어지는 건 처음이군.', '…마음대로 해. 너한테만 허락한다.'],
  c08: ['어머, 깜짝이야.', '후후, 기도받는 기분이에요.', '길잡이님 손길은 별빛보다 포근해요.'],
};
export function patReaction(id: string): Talk {
  const lv = affLevel(bondOf(id).aff);
  const lines = PAT[id] ?? ['앗!', '헤헤.', '고마워요.'];
  // ♥1: 깜짝 놀라거나(밝은 쪽) 화냄, ♥2: 살짝 웃음, ♥3 이상: 활짝
  if (lv <= 1) return { who: id, text: lines[0], mood: STARTLED.has(id) ? 'surprised' : 'angry' };
  if (lv === 2) return { who: id, text: lines[1], mood: 'smile' };
  return { who: id, text: lines[2], mood: 'happy' };
}
