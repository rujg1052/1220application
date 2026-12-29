// 인연 이야기: 캐릭터마다 호감도 ♥2, ♥4에 열리는 짧은 장면 (캐릭터 정보 → 마음)
// 형식은 story.ts와 같아요 (who 비우면 내레이션, mood = 표정)
import type { StoryLine } from './story';

export type BondEpisode = { lv: number; title: string; lines: StoryLine[] };

export const BOND_STORY: Record<string, BondEpisode[]> = {
  c01: [
    {
      lv: 2,
      title: '새벽 수련',
      lines: [
        { bg: 'dawn', text: '해가 뜨기 전, 성채 마당에서 규칙적인 쇳소리가 들렸다.' },
        { who: 'c01', mood: 'surprised', text: '앗, 길잡이님! 벌써 일어나셨어요? 저… 아침마다 이렇게 연습해요.' },
        { who: 'c01', mood: 'sad', text: '수비대 사람들은 다 안개 속으로 나갔다가 안 돌아왔거든요. 저만 견습이라 남았고요.' },
        { who: 'c01', mood: 'angry', text: '그래서 더 세져야 해요. 다음엔 제가 지키는 쪽이 될 거니까요.' },
        { who: 'c01', mood: 'smile', text: '…같이 봐 주실래요? 누가 봐 주면, 칼끝이 덜 떨려요.' },
      ],
    },
    {
      lv: 4,
      title: '견습 딱지',
      lines: [
        { bg: 'fort', text: '루가 낡은 천 조각을 꼭 쥐고 있었다. 수비대 견습생의 완장이었다.' },
        { who: 'c01', mood: 'neutral', text: '대장님이 그러셨어요. 지킬 사람이 생기면 그때 완장을 떼라고.' },
        { who: 'c01', mood: 'smile', text: '요즘 생각해 봤는데요… 저, 지킬 사람 생긴 것 같아요.' },
        { who: 'c01', mood: 'happy', text: '헤헤, 그래도 아직은 안 뗄래요! 길잡이님 옆에서 진짜로 한 사람 몫을 할 때까지요!' },
      ],
    },
  ],
  c02: [
    {
      lv: 2,
      title: '숲의 지도',
      lines: [
        { bg: 'field', text: '미아가 나무껍질에 무언가를 열심히 새기고 있었다.' },
        { who: 'c02', mood: 'neutral', text: '숲 지도예요. 안개가 길을 바꿔 놔서, 매일 새로 그려야 해요.' },
        { who: 'c02', mood: 'sad', text: '예전엔 눈 감고도 다녔는데. 지금은 제 숲이 낯설어요.' },
        { who: 'c02', mood: 'smile', text: '…이 표시는 당신이에요. 당신이 지나간 길은 안개가 걷히거든요.' },
      ],
    },
    {
      lv: 4,
      title: '빗나가지 않는 화살',
      lines: [
        { bg: 'night', text: '밤 경계를 서던 미아가 활시위를 천천히 놓았다.' },
        { who: 'c02', mood: 'neutral', text: '사실 저, 딱 한 번 빗나간 적 있어요. 별등이 꺼지던 밤에요.' },
        { who: 'c02', mood: 'sad', text: '손이 떨려서… 그 뒤로는 혼자 쏘는 게 무서웠어요.' },
        { who: 'c02', mood: 'smile', text: '근데 이상하죠. 당신이 뒤에 있으면 바람 방향이 다 보여요.' },
        { who: 'c02', mood: 'happy', text: '그러니까 앞으로도 뒤에 있어 줘요. 제 화살, 이제 안 빗나갈 테니까.' },
      ],
    },
  ],
  c03: [
    {
      lv: 2,
      title: '그을린 눈썹',
      lines: [
        { bg: 'fort', text: '펑! 소리와 함께 토토의 방에서 연기가 피어올랐다.' },
        { who: 'c03', mood: 'surprised', text: '콜록! 괜찮아요, 괜찮아요! 이번엔 눈썹 반만 탔어요!' },
        { who: 'c03', mood: 'sad', text: '스승님이 남긴 주문서인데, 아무리 해도 불이 너무 세게 붙어요…' },
        { who: 'c03', mood: 'happy', text: '어? 길잡이님이 옆에서 숫자를 세 주니까… 됐다! 작고 예쁜 불꽃이에요!' },
      ],
    },
    {
      lv: 4,
      title: '별자리 마법',
      lines: [
        { bg: 'night', text: '토토가 성벽 위에서 별자리를 손가락으로 이어 그리고 있었다.' },
        { who: 'c03', mood: 'neutral', text: '별자리 마법은요, 별을 잇는 사람이 둘이어야 써진대요.' },
        { who: 'c03', mood: 'smile', text: '혼자서는 절대 못 써서 포기했었는데… 길잡이님, 여기 이 별 짚어 주세요.' },
        { text: '두 손가락이 닿은 자리에서, 아주 작은 빛이 하늘로 올라갔다.' },
        { who: 'c03', mood: 'happy', text: '됐어요! 봤죠? 언젠가 이걸로 꺼진 별등 하나쯤은 제가 켜 볼래요!' },
      ],
    },
  ],
  c04: [
    {
      lv: 2,
      title: '교대',
      lines: [
        { bg: 'fort', text: '단은 오늘도 성문 앞에 서 있었다. 아무도 시키지 않았는데.' },
        { who: 'c04', mood: 'neutral', text: '버릇입니다. 성벽을 혼자 지킨 날이 너무 길었으니까요.' },
        { who: 'c04', mood: 'surprised', text: '…교대해 주시겠다고요? 길잡이께서 직접?' },
        { who: 'c04', mood: 'smile', text: '그럼 한 시간만. …앉아서 하늘을 보는 건, 정말 오랜만입니다.' },
      ],
    },
    {
      lv: 4,
      title: '성문 방패',
      lines: [
        { bg: 'night', text: '단이 커다란 방패의 흠집을 하나하나 손으로 쓸고 있었다.' },
        { who: 'c04', mood: 'neutral', text: '이 방패는 무너진 성문 조각입니다. 흠집마다 막아 낸 밤이 있죠.' },
        { who: 'c04', mood: 'sad', text: '못 막은 밤도 있었습니다. 그 흠집은… 아직 쳐다보기 어렵습니다.' },
        { who: 'c04', mood: 'smile', text: '그래도 요즘 생긴 흠집은 다릅니다. 당신을 지킨 자국이니까요. 자랑스럽습니다.' },
      ],
    },
  ],
  c05: [
    {
      lv: 2,
      title: '그림자 걸음',
      lines: [
        { bg: 'night', text: '지붕 위에서 바람 소리와 함께 세라가 내려섰다. 발소리는 역시 없었다.' },
        { who: 'c05', mood: 'smile', text: '깜짝 놀랐지? 정찰꾼은 이래야 해. 안개 속에서도 들키지 않게.' },
        { who: 'c05', mood: 'neutral', text: '…근데 가끔은, 아무도 내가 있는 줄 모르는 게 좀 쓸쓸해.' },
        { who: 'c05', mood: 'happy', text: '너는 매번 알아채더라? 신기하네. 앞으로도 찾아 줘.' },
      ],
    },
    {
      lv: 4,
      title: '바람이 부는 쪽',
      lines: [
        { bg: 'field', text: '세라가 언덕 위에서 눈을 감고 바람을 맞고 있었다.' },
        { who: 'c05', mood: 'neutral', text: '난 원래 정해진 곳 없이 바람 따라 다녔어. 머무는 게 답답해서.' },
        { who: 'c05', mood: 'smile', text: '근데 요즘은 바람이 자꾸 성채 쪽으로 불어. 이상하지?' },
        { who: 'c05', mood: 'happy', text: '하하, 거짓말이야. 바람 말고, 내가 이쪽으로 오고 싶어서 오는 거야.' },
      ],
    },
  ],
  c06: [
    {
      lv: 2,
      title: '서리꽃',
      lines: [
        { bg: 'fog', text: '리나의 손바닥 위에서 작은 서리꽃이 피었다 사라지기를 반복했다.' },
        { who: 'c06', mood: 'angry', text: '…뭘 봐. 연습하는 거야. 꽃잎이 자꾸 잿빛이 돼서.' },
        { who: 'c06', mood: 'neutral', text: '안개를 너무 오래 얼렸나 봐. 내 얼음에도 재가 섞였어.' },
        { who: 'c06', mood: 'smile', text: '…어, 방금 건 하얗네. 네가 옆에 있어서인가. …그냥 우연이야. 아마.' },
      ],
    },
    {
      lv: 4,
      title: '녹지 않는 것',
      lines: [
        { bg: 'night', text: '리나가 투명한 얼음 조각 하나를 내밀었다. 안에 작은 별빛이 갇혀 있었다.' },
        { who: 'c06', mood: 'neutral', text: '별등이 꺼지던 밤에 얼려 둔 별빛이야. 이것만은 지키고 싶었어.' },
        { who: 'c06', mood: 'sad', text: '혼자 들고 있으니까 너무 무거웠어. 차갑고.' },
        { who: 'c06', mood: 'smile', text: '…네가 가지고 있어. 너라면 안 녹일 것 같으니까. 대신 잃어버리면 얼려 버린다.' },
      ],
    },
  ],
  c07: [
    {
      lv: 2,
      title: '용의 비늘',
      lines: [
        { bg: 'fort', text: '카이가 창에 감긴 비늘을 숫돌로 갈고 있었다.' },
        { who: 'c07', mood: 'neutral', text: '이 비늘은 내 용의 것이다. 안개가 오던 밤, 나를 태우고 끝까지 날았지.' },
        { who: 'c07', mood: 'sad', text: '…그 뒤로는 하늘을 안 본다. 볼 이유가 없어서.' },
        { who: 'c07', mood: 'smile', text: '흥, 같이 별을 보자고? 별등이 다 켜지면 생각해 보지.' },
      ],
    },
    {
      lv: 4,
      title: '등을 맡기다',
      lines: [
        { bg: 'night', text: '전투가 끝난 밤, 카이는 처음으로 투구를 벗고 앉았다.' },
        { who: 'c07', mood: 'neutral', text: '나는 늘 혼자 앞에 섰다. 뒤에 누가 있으면 신경 쓰여서.' },
        { who: 'c07', mood: 'surprised', text: '그런데 요즘은 뒤를 안 돌아보게 되더군. …네가 있으니까.' },
        { who: 'c07', mood: 'happy', text: '하, 이상한 얼굴 하지 마라. 칭찬이다. 용기사의 칭찬은 귀하다고.' },
      ],
    },
  ],
  c08: [
    {
      lv: 2,
      title: '기도',
      lines: [
        { bg: 'dawn', text: '아리는 매일 새벽, 켜진 별등 앞에서 조용히 손을 모았다.' },
        { who: 'c08', mood: 'smile', text: '무엇을 비느냐고요? 오늘도 모두 무사히 돌아오기를요.' },
        { who: 'c08', mood: 'neutral', text: '별빛 너머에 있을 때는, 기도밖에 할 수 있는 게 없었거든요.' },
        { who: 'c08', mood: 'happy', text: '지금은 달라요. 직접 상처를 감싸 줄 수 있으니까. 그게 얼마나 기쁜지 몰라요.' },
      ],
    },
    {
      lv: 4,
      title: '별을 삼킨 자',
      lines: [
        { bg: 'night', text: '아리가 꺼진 별등 하나를 오래 바라보고 있었다.' },
        { who: 'c08', mood: 'sad', text: '별을 삼킨 자는… 제가 아는 사람이에요. 저에게 기도를 가르쳐 준 분이었어요.' },
        { who: 'c08', mood: 'neutral', text: '왜 그랬는지 아직 몰라요. 그래서 꼭 직접 묻고 싶어요.' },
        { who: 'c08', mood: 'smile', text: '그날이 오면, 길잡이님이 옆에 있어 주세요. 그러면 저, 무섭지 않을 거예요.' },
      ],
    },
  ],
};
