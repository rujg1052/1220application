// 스토리 대사 모음. 문구만 고치려면 이 파일만 바꾸면 돼요.
//
// 한 줄 = { who, text, bg? }
//   who: 말하는 캐릭터 id('c01' 등). 비우면 내레이션(초상화 없음).
//        '$ssr' 은 첫 모집에서 나온 SSR 캐릭터로 바뀌어요.
//   text: 대사. {ssr} 은 그 SSR 캐릭터 이름으로 바뀌어요.
//   bg:  배경 분위기. 한 번 바꾸면 다음 줄들도 그대로 유지돼요.

export type StoryBg = 'night' | 'fog' | 'field' | 'fort' | 'dawn';

export type StoryLine = { who?: string; text: string; bg?: StoryBg };

export const STORY_BG: Record<StoryBg, { base: string; glow: string }> = {
  night: { base: '#0d0f1c', glow: '#2a2f5a' },
  fog: { base: '#1a1d26', glow: '#4a5064' },
  field: { base: '#15231c', glow: '#3f7a4f' },
  fort: { base: '#221a14', glow: '#8a5a2b' },
  dawn: { base: '#2a1c2c', glow: '#f0a35e' },
};

export const STORY: Record<'prologue' | 'afterBattle' | 'beforeGacha' | 'afterGacha', StoryLine[]> = {
  // 0단계: 처음 켰을 때
  prologue: [
    { bg: 'night', text: '아르투아의 밤길을 지키던 별등(星燈)이, 하룻밤 사이에 모두 꺼졌다.' },
    { text: '불빛이 사라진 자리로 잿빛 안개가 밀려왔고, 안개 속에서는 이름 모를 것들이 기어 나왔다.' },
    { text: '사람들은 성채 안으로 숨었다. 길은 하나둘 지워져 갔다.' },
    { bg: 'fog', text: '…그리고 마지막으로 남은 별등 아래에서, 당신은 눈을 떴다.' },
    { who: 'c01', bg: 'field', text: '저기요! 정신이 들어요? 이런 데 쓰러져 있으면 큰일 나요!' },
    { who: 'c01', text: '저는 루. 성채 수비대 견습 검사예요. …아직 견습이지만요.' },
    { who: 'c01', text: '그 손에 쥔 거… 설마 "부름의 종"이에요? 길잡이만 울릴 수 있다는 그 종?' },
    { text: '손바닥만 한 은빛 종이 희미하게 떨렸다. 마치 대답이라도 하듯이.' },
    { who: 'c01', text: '잠깐, 안개 쪽에서 뭔가 와요! 길잡이님, 제 뒤에서 지휘해 주세요!' },
    { who: 'c01', text: '화면 왼쪽을 끌면 제가 움직이고, 오른쪽 아래 버튼으로 공격해요. 스킬이 차오르면 꼭 쓰고요!' },
  ],

  // 2단계: 튜토리얼 전투가 끝난 뒤
  afterBattle: [
    { who: 'c01', bg: 'field', text: '해, 해냈다…! 길잡이님이 지휘해 주니까 몸이 저절로 움직였어요.' },
    { who: 'c01', text: '그런데 안개가 점점 짙어져요. 우리 둘만으로는 오래 못 버텨요.' },
    { who: 'c01', bg: 'fort', text: '여기가 성채예요. 별등지기 어르신이 길잡이님 앞으로 보급품을 맡겨 두셨대요.' },
    { who: 'c01', text: '우편함부터 열어 봐요!' },
  ],

  // 3단계: 첫 모집 직전
  beforeGacha: [
    { who: 'c01', bg: 'fort', text: '보석이 이렇게나…! 이거면 종을 울릴 수 있어요.' },
    { who: 'c01', text: '부름의 종은 별빛이 닿은 곳 어딘가에 있는 영웅을 불러온대요.' },
    { who: 'c01', text: '처음 한 번은 어르신이 축복을 걸어 두셨으니까, 분명 든든한 분이 올 거예요. 울려 주세요!' },
  ],

  // 4단계: 첫 모집 직후 → 끝나면 로비로
  afterGacha: [
    { who: '$ssr', bg: 'fort', text: '' }, // SSR 캐릭터 첫인사(아래 GREETING)로 채워짐
    { who: 'c01', text: '와… {ssr}님이 정말로 와 주셨어요! 이제 우리, 진짜 원정대네요!' },
    { who: 'c01', text: '꺼진 별등을 다시 켜려면 먼저 안개에 잠긴 초원부터 되찾아야 해요.' },
    { who: 'c01', text: '동료를 키우고, 매일 임무랑 출석도 챙겨요. 준비되면 "모험"에서 출발이에요!' },
    { bg: 'dawn', text: '꺼진 별등을 하나씩 다시 밝히는 여정이, 지금 시작된다.' },
  ],
};

// 첫 모집에서 처음 만난 캐릭터의 인사 (SSR 위주, 없으면 기본 문구)
export const GREETING: Record<string, string> = {
  c07: '종소리가 들려서 와 봤더니, 꼬마 검사 하나랑 길잡이 하나라. …좋아. 이 창, 당신에게 맡기지.',
  c08: '별빛이 당신을 가리켰어요. 길잡이님, 다친 사람이 있다면 제가 돌볼게요.',
  c05: '바람이 이쪽으로 불길래 따라왔어. 재밌는 일이 생길 것 같거든.',
  c06: '…시끄러운 종소리네. 뭐, 불러 줬으니 얼려 줄 건 얼려 줄게.',
};
export const DEFAULT_GREETING = '부름을 듣고 왔어요. 함께 가요, 길잡이님.';
