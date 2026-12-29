// 메인 스토리: 스테이지마다 처음 출격할 때 짧은 장면, 장이 끝나면 마무리 장면.
// 문구만 고치려면 이 파일만 바꾸면 돼요. 형식은 story.ts와 같고 mood(표정)를 더 쓸 수 있어요.
//
// 세계관 (요약)
// - 아르투아: 밤길을 밝히던 별등(星燈)이 지켜 온 땅. 별등은 하늘의 별빛을 땅에 묶어 두는 등불이다.
// - 어느 밤, 모든 별등이 한꺼번에 꺼지고 잿빛 안개가 밀려왔다. 안개 속에서 슬라임·박쥐·해골기사가 생겨난다.
// - 길잡이(플레이어): 마지막 별등 아래에서 깨어난, 기억이 없는 사람. '부름의 종'으로 별빛이 닿은 곳의 영웅을 부를 수 있다.
// - 별등을 끈 것은 '재의 왕관'. 왕관을 쓴 자는 별빛을 삼켜 안개로 바꾼다. 1장 해골 왕은 왕관의 조각을 쓴 꼭두각시였다.
// - 목표: 꺼진 별등을 하나씩 다시 켜서 길을 되찾고, 왕관을 만든 '별을 삼킨 자'를 찾아내는 것.
import type { StoryLine } from './story';

export type MainLine = StoryLine;

/** 스테이지 id → 처음 출격하기 전 장면 */
export const STAGE_STORY: Record<number, MainLine[]> = {
  // ───────── 1장 · 초원의 끝 ─────────
  1: [
    { bg: 'field', text: '성채 문을 나서자, 무릎까지 차오른 안개가 초원을 덮고 있었다.' },
    { who: 'c01', mood: 'smile', text: '길잡이님, 여기가 초원 입구예요. 예전엔 소 떼가 풀을 뜯던 곳이에요.' },
    { who: 'c01', mood: 'surprised', text: '저 말랑한 덩어리들 보이세요? 안개가 뭉쳐서 생긴 슬라임이에요!' },
    { who: 'c01', mood: 'angry', text: '견습이라도 수비대예요. 이 길, 제가 뚫을게요!' },
  ],
  2: [
    { bg: 'field', text: '초원 끝, 나무들이 빛을 삼킨 듯 검게 서 있었다.' },
    { who: 'c01', mood: 'sad', text: '어두운 숲… 여기서 길을 잃은 사람이 한둘이 아니래요.' },
    { text: '바람이 휘어지는 소리와 함께, 화살 한 대가 두 사람 발치에 꽂혔다.' },
    { who: 'c02', mood: 'angry', text: '거기서 멈춰요. 안개 냄새가 나는 사람은 이 숲에 못 들어와요.' },
    { who: 'c01', mood: 'surprised', text: '우, 우린 안개가 아니에요! 이분은 부름의 종을 가진 길잡이님이라고요!' },
    { who: 'c02', mood: 'surprised', text: '…종이 정말로 울리네요. 미안해요. 저는 미아, 이 숲의 사냥꾼이에요.' },
    { who: 'c02', mood: 'smile', text: '숲 안쪽 길은 제가 알아요. 따라와요, 박쥐들이 깨기 전에.' },
  ],
  3: [
    { bg: 'fog', text: '숲 안쪽 동굴에서, 누군가의 비명과 작은 폭발음이 번갈아 울렸다.' },
    { who: 'c03', mood: 'surprised', text: '으아아! 오지 마! 불꽃 고리… 아니 이게 아니라… 펑!' },
    { who: 'c02', mood: 'neutral', text: '박쥐 동굴에 사람이? 저 애, 마법사 모자를 썼네요.' },
    { who: 'c03', mood: 'sad', text: '별조각을 주우러 왔다가 갇혔어요… 이 조각, 별등 안에 들어 있던 거래요!' },
    { who: 'c03', mood: 'happy', text: '길잡이님이에요? 진짜요? 그럼 저도 데려가 주세요! 견습이지만 불은 잘 붙여요!' },
  ],
  4: [
    { bg: 'fort', text: '동굴을 빠져나오자, 옛 왕국의 성벽이 반쯤 무너진 채 길을 막고 있었다.' },
    { who: 'c04', mood: 'neutral', text: '…멈추십시오. 이 너머는 해골기사의 땅입니다.' },
    { who: 'c01', mood: 'surprised', text: '혼자서 이 성벽을 지키고 있었어요? 수비대에도 연락이 끊겼던 분이…!' },
    { who: 'c04', mood: 'sad', text: '성문이 무너진 날부터 쭉. 교대할 사람은 오지 않았습니다.' },
    { who: 'c04', mood: 'smile', text: '…길잡이라면 이야기가 다르죠. 제 방패, 당신 앞에 세우겠습니다.' },
  ],
  5: [
    { bg: 'night', text: '성벽 안쪽, 왕좌의 방. 꺼진 별등 하나가 해골 왕의 머리 위에 매달려 있었다.' },
    { who: 'c03', mood: 'surprised', text: '저 왕관! 별조각이 박혀 있어요! 별빛을 빨아들이고 있어요!' },
    { who: 'c02', mood: 'angry', text: '그래서 이 근처 별등이 제일 먼저 꺼졌던 거군요.' },
    { who: 'c04', mood: 'neutral', text: '왕은 오래전에 죽었습니다. 저건… 누군가 움직이는 꼭두각시입니다.' },
    { who: 'c01', mood: 'angry', text: '길잡이님, 저 왕관을 떼어 내요! 그러면 별등이 다시 켜질 거예요!' },
  ],

  // ───────── 2장 · 밤이 오는 땅 ─────────
  6: [
    { bg: 'night', text: '첫 별등을 켠 다음 날 밤. 초원에는 더 짙은 어둠이 내려앉았다.' },
    { who: 'c05', mood: 'smile', text: '별등을 켠 게 너희야? 덕분에 안개가 화가 단단히 났어.' },
    { who: 'c01', mood: 'surprised', text: '누, 누구세요? 발소리가 하나도 안 들렸는데…!' },
    { who: 'c05', mood: 'happy', text: '바람 따라 다니는 정찰꾼, 세라. 그림자 사이로 걷는 게 특기야.' },
    { who: 'c05', mood: 'neutral', text: '경고하러 왔어. 별등이 켜질 때마다, 왕관의 주인이 그걸 느낀대.' },
  ],
  7: [
    { bg: 'fog', text: '안개 숲. 나뭇가지마다 서리가 꽃처럼 피어 있었다.' },
    { who: 'c02', mood: 'surprised', text: '이상해요. 제 숲인데… 이렇게 추웠던 적은 없어요.' },
    { who: 'c06', mood: 'angry', text: '…돌아가. 여긴 내 서리꽃 정원이야. 안개도, 너희도 들어오지 마.' },
    { who: 'c03', mood: 'surprised', text: '얼음 마녀 리나…! 책에서 봤어요. 혼자서 안개를 얼려 막고 있었던 거예요!' },
    { who: 'c06', mood: 'sad', text: '…막는 것도 이제 한계야. 얼음이 자꾸 잿빛으로 변해.' },
    { who: 'c06', mood: 'neutral', text: '도와주겠다면… 말리진 않을게. 그냥 그렇다고.' },
  ],
  8: [
    { bg: 'fog', text: '울림 동굴. 말 한마디가 열 번씩 되돌아오는 곳.' },
    { text: '"…별등지기는… 마지막 종을… 길잡이에게…"' },
    { who: 'c01', mood: 'surprised', text: '방금 그 목소리, 성채의 별등지기 어르신이에요!' },
    { who: 'c05', mood: 'neutral', text: '메아리는 오래된 말을 기억해. 어르신이 언젠가 여기서 한 말이야.' },
    { who: 'c08', mood: 'smile', text: '…들리나요, 길잡이님. 저는 아리. 별빛 너머에서 당신을 부르고 있어요.' },
    { who: 'c08', mood: 'sad', text: '불타는 성벽으로 가 주세요. 그곳에서 한 사람이 혼자 불길을 막고 있어요.' },
  ],
  9: [
    { bg: 'fort', text: '성벽이 붉게 타오르고 있었다. 불꽃 사이로 용의 비늘처럼 빛나는 갑옷이 보였다.' },
    { who: 'c07', mood: 'angry', text: '물러서라! 이 불은 안개를 태우는 불이다. 휘말리면 너희도 재가 된다.' },
    { who: 'c04', mood: 'surprised', text: '용기사…! 왕국이 무너진 뒤로 사라졌다던…' },
    { who: 'c07', mood: 'neutral', text: '사라진 게 아니라 쫓고 있었지. 왕관을 만든 놈의 흔적을.' },
    { who: 'c07', mood: 'smile', text: '…부름의 종이라. 좋아, 길잡이. 네 길이 그놈한테 닿는다면 창을 빌려주지.' },
  ],
  10: [
    { bg: 'night', text: '부서졌던 왕좌의 방. 해골 왕이 다시 일어서 있었다. 이번엔 왕관이 온전했다.' },
    { who: 'c03', mood: 'sad', text: '저번에 떼어 낸 조각이… 다시 붙어 있어요. 누가 고쳐 놓은 거예요?' },
    { who: 'c07', mood: 'angry', text: '왕관의 주인이 직접 손을 댔군. 놈이 가까이 있다.' },
    { who: 'c06', mood: 'angry', text: '…이번엔 조각째로 얼려서 부숴 버릴 거야.' },
    { who: 'c01', mood: 'angry', text: '길잡이님, 이번엔 끝까지 가요. 두 번째 별등을 켜는 거예요!' },
  ],
  // ───────── 3장 · 가라앉은 성 ─────────
  11: [
    { bg: 'sunken', text: '안개 너머, 호수 한가운데 성 하나가 허리까지 물에 잠겨 있었다.' },
    { who: 'c08', mood: 'neutral', text: '저기가 가라앉은 성이에요. 별등지기들이 살던 곳… 제가 자란 곳이기도 해요.' },
    { who: 'c02', mood: 'surprised', text: '물속에서 뭔가 움직여요. 슬라임이… 물을 먹고 더 커졌어요.' },
    { who: 'c04', mood: 'neutral', text: '성문은 제가 열겠습니다. 길잡이, 물가로 붙지 마십시오. 발이 묶입니다.' },
  ],
  12: [
    { bg: 'sunken', text: '물빛이 일렁이는 회랑. 벽마다 꺼진 등잔이 줄지어 걸려 있었다.' },
    { who: 'c03', mood: 'surprised', text: '이 등잔들, 다 별조각이 빠져 있어요! 누가 하나하나 뽑아 간 거예요.' },
    { who: 'c05', mood: 'neutral', text: '발자국이 하나야. 맨발. 아주 천천히, 아무 망설임 없이 걸었어.' },
    { who: 'c08', mood: 'sad', text: '…그분은 늘 맨발로 기도하셨어요. 바닥의 찬 기운이 별빛을 맑게 한다고.' },
    { who: 'c01', mood: 'angry', text: '아리 씨, 괜찮아요. 무슨 일이 있어도 우리가 옆에 있을게요.' },
  ],
  13: [
    { bg: 'sunken', text: '천장이 무너진 예배당. 그 틈으로 별 하나 없는 하늘이 보였다.' },
    { who: 'c06', mood: 'angry', text: '…여기 얼음에도 재가 섞여 있어. 내 서리꽃을 잿빛으로 만든 게 여기서 온 거야.' },
    { who: 'c07', mood: 'neutral', text: '제단 위를 봐라. 재로 그린 왕관 문양이다. 해골 왕이 쓰던 것과 같군.' },
    { who: 'c08', mood: 'sad', text: '이 제단에서 매일 아침 별에게 감사를 드렸어요. 그분은… 무엇에 절망하셨던 걸까요.' },
    { who: 'c04', mood: 'angry', text: '사제복을 입은 해골들이 옵니다. 모두 제 뒤로!' },
  ],
  14: [
    { bg: 'sunken', text: '물에 젖지 않은 유일한 방, 별등지기의 서고. 책장 사이로 희미한 빛이 새어 나왔다.' },
    { who: 'c03', mood: 'happy', text: '책이에요! 별등 만드는 법, 별빛 묶는 주문… 스승님이 찾던 책이 다 여기 있어요!' },
    { who: 'c02', mood: 'neutral', text: '펼쳐진 일지가 있어요. "별이 하나씩 떨어진다. 하늘이 비어 간다. 내가 붙잡아야 한다."' },
    { who: 'c08', mood: 'surprised', text: '별이… 떨어지고 있었다고요? 그래서 별을 삼켜서라도 붙잡으려고…?' },
    { who: 'c07', mood: 'angry', text: '이유가 어떻든 땅의 별등을 다 꺼뜨렸다. 왕좌로 가자. 직접 물으면 된다.' },
  ],
  15: [
    { bg: 'sunken', text: '물에 잠긴 왕좌. 그 위에 잿빛 사제복을 입은 그림자가 무릎을 꿇고 있었다.' },
    { who: 'c08', mood: 'surprised', text: '스승님…? 아니, 스승님의 모습을 한… 재?' },
    { text: '"아리. 별은 지킬 수 없는 것이었다. 그러니 삼켜서 내 안에 두는 수밖에."' },
    { who: 'c08', mood: 'angry', text: '아니에요! 별은 모두의 밤을 밝히라고 있는 거라고, 당신이 가르쳐 줬잖아요!' },
    { who: 'c01', mood: 'angry', text: '길잡이님, 저건 재의 사제예요. 저 그림자를 걷어 내면 진짜 그분한테 닿을 수 있어요!' },
  ],
};


/** 장 마지막 스테이지(5, 10)를 처음 깼을 때 */
export const CHAPTER_END: Record<number, MainLine[]> = {
  5: [
    { bg: 'night', text: '왕관이 깨지자, 별조각이 하늘로 솟아 별등 안에 내려앉았다.' },
    { bg: 'dawn', text: '희미한 빛이 번지더니, 첫 번째 별등이 다시 타올랐다.' },
    { who: 'c01', mood: 'happy', text: '켜졌다… 켜졌어요, 길잡이님! 우리가 별등을 켰어요!' },
    { who: 'c04', mood: 'smile', text: '성벽 너머로 길이 보입니다. 몇 년 만인지 모르겠군요.' },
    { who: 'c02', mood: 'neutral', text: '그런데 왕관을 움직인 누군가는 아직 남아 있어요.' },
    { who: 'c03', mood: 'surprised', text: '깨진 왕관 안쪽에 글씨가… "별을 삼킨 자에게 바친다"?' },
    { text: '1장 · 초원의 끝 — 끝. 별등 하나가 켜졌고, 밤은 조금 더 길어졌다.' },
  ],
  10: [
    { bg: 'night', text: '얼음과 불꽃이 함께 왕관을 덮쳤다. 이번에는 조각까지 산산이 부서졌다.' },
    { bg: 'dawn', text: '두 번째 별등이 켜지자, 동쪽 하늘이 처음으로 옅게 밝아왔다.' },
    { who: 'c08', mood: 'smile', text: '길잡이님. 드디어 이렇게 직접 만나네요. 별빛을 타고 왔어요.' },
    { who: 'c08', mood: 'sad', text: '별을 삼킨 자는 안개 너머, 가라앉은 성에 있어요. 그는… 원래 별등지기였어요.' },
    { who: 'c07', mood: 'angry', text: '별등을 지키던 자가 별을 삼켰다라. 갚아 줄 게 많겠군.' },
    { who: 'c01', mood: 'smile', text: '괜찮아요. 우리 원정대, 이제 이렇게 많잖아요!' },
    { text: '2장 · 밤이 오는 땅 — 끝. 다음 이야기는 가라앉은 성에서 이어집니다.' },
  ],
  15: [
    { bg: 'sunken', text: '재의 사제가 무너지자, 사제복 안에서 별빛 수백 개가 한꺼번에 흘러나왔다.' },
    { bg: 'dawn', text: '별빛은 물 위로 떠올라 하늘로 돌아갔다. 호수 위로 세 번째 별등이 켜졌다.' },
    { who: 'c08', mood: 'sad', text: '스승님은… 여기 없었어요. 저건 스승님이 남긴 재와 미련이었을 뿐이에요.' },
    { who: 'c06', mood: 'neutral', text: '…그럼 진짜는 어디 있는데.' },
    { who: 'c03', mood: 'surprised', text: '일지 마지막 장이에요. "남은 별을 모두 품고, 하늘의 끝으로 간다."' },
    { who: 'c07', mood: 'smile', text: '하늘의 끝이라. 용이 없는 용기사한테는 꽤 먼 길이군. 그래도 가 보지.' },
    { who: 'c01', mood: 'happy', text: '별등이 세 개나 켜졌어요. 우리, 정말로 길을 되찾고 있어요!' },
    { text: '3장 · 가라앉은 성 — 끝. 다음 이야기는 하늘의 끝을 향해 이어집니다.' },
  ],
};

export const STORY_TITLE: Record<string, string> = Object.fromEntries([
  ...Object.keys(STAGE_STORY).map((id) => [`s${id}`, `${Math.ceil(Number(id) / 5)}-${((Number(id) - 1) % 5) + 1} 출격 전`]),
  ['e5', '1장 마무리 · 첫 번째 별등'],
  ['e10', '2장 마무리 · 별빛을 타고'],
  ['e15', '3장 마무리 · 호수 위의 별등'],
]);

// ---------------- 본 장면 기억 (휴대폰에) ----------------
import AsyncStorage from '@react-native-async-storage/async-storage';
const KEY = 'story:seen:v1';
let seen: Set<string> | null = null;
export async function loadSeen(): Promise<Set<string>> {
  if (seen) return seen;
  try {
    seen = new Set(JSON.parse((await AsyncStorage.getItem(KEY)) ?? '[]'));
  } catch {
    seen = new Set();
  }
  return seen;
}
export async function markSeen(key: string) {
  const s = await loadSeen();
  if (s.has(key)) return;
  s.add(key);
  AsyncStorage.setItem(KEY, JSON.stringify([...s])).catch(() => {});
}
export const seenNow = () => seen ?? new Set<string>();
