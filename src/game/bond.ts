// 호감도·피로도와 캐릭터끼리의 눈치 (규칙 기반 시제품)
//
// - 성격(고정): 눈치력(남의 피로를 알아채는 정도), 표정 드러내기(자기 피로가 겉으로 보이는 정도)
// - 상태(변함): 호감도, 피로도. 전투에 나가면 피로가 쌓이고 시간이 지나면 풀림
// - 로비에서 대표 캐릭터를 누르면: 자기가 지쳤으면 티를 내거나 숨기고(표정),
//   다른 캐릭터가 지쳐 보이면 걱정하고(눈치 × 상대의 표정), 아니면 호감도 단계에 맞는 말을 함
//
// 지금은 이 휴대폰에만 저장됩니다(재화·능력치에 영향 없음). 보상을 붙이게 되면 서버로 옮겨야 해요.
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

/** 지금 시각 기준(피로 회복 반영)의 상태 */
export function bondOf(id: string, now = Date.now()): BondState {
  const b = store.chars[id] ?? { aff: 0, fatigue: 0, at: now };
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

/** 전투가 끝났을 때: 나간 캐릭터 피로 증가, 호감도 조금 */
export function afterBattle(id: string, won: boolean) {
  update(id, (b) => ({ ...b, fatigue: Math.min(100, b.fatigue + (won ? 18 : 26)), aff: b.aff + (won ? 3 : 1) }));
}

/** 로비에서 눌렀을 때: 하루 5번까지 호감도 +1 */
function tapAff(id: string) {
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
  tapAff(speaker);
  const me = bondOf(speaker);
  const tr = TRAITS[speaker] ?? { perceptive: 50, expressive: 50 };
  const lv = affLevel(me.aff);

  if (me.fatigue >= TIRED) {
    if (tr.expressive >= 50) return pick(TIRED_OPEN[speaker] ?? ['조금 지쳤어요…']);
    if (lv >= 3) return TIRED_CONFESS[speaker] ?? '사실 조금 지쳤어요.';
    return pick(TIRED_HIDE[speaker] ?? ['괜찮아요.']);
  }

  // 알아챈 동료 중 가장 지친 사람
  const tired = others
    .filter((o) => o !== speaker && notices(speaker, o))
    .sort((a, b) => bondOf(b).fatigue - bondOf(a).fatigue)[0];
  if (tired && Math.random() < 0.55) {
    const hiding = (TRAITS[tired]?.expressive ?? 50) < 40;
    const hid = WORRY_HIDDEN[speaker];
    if (hiding && hid) return hid(short(tired));
    return pick(WORRY[speaker] ?? [(n: string) => `${n}, 좀 지쳐 보여요.`])(short(tired));
  }

  const base = LOBBY_LINES[speaker] ?? [DEFAULT_GREETING];
  const extra = lv >= 3 ? (BOND_LINES[speaker] ?? []).slice(0, lv - 2).flat() : [];
  // 높은 단계일수록 새 대사가 자주 나옴
  return extra.length && Math.random() < 0.6 ? pick(extra) : pick(base);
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
