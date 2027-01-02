# 전투 맵·UI·배경 그림 만들기 (로컬 ComfyUI, 0원)

PC의 ComfyUI(포트 8000)에 한 장씩 차례로 시켜 원화를 뽑고, 파이썬으로 영웅 도트와 같은 굵기의 도트로 바꿔 `art/`에 넣습니다.
모델은 모두 Apache 2.0: Z-Image Turbo(나무·소품·바닥·UI), Qwen-Image-Edit 2509(배경 구도 유지).

작업 폴더에 이 폴더의 `.py`를 복사하고, 옆에 저장소를 `repo`라는 이름으로 둔 뒤:

1. `python gen.py 'f_*,a_*,r_*,s_*,g_*,p_*,w_*,t_*' 1` → `raw/` (봄 숲·가을 숲·폐허·하늘의 소품과 바닥)
2. `python partsheet.py …` 로 번호를 보고 `bake.py`에서 쓸 조각을 고름
3. `python bake.py [테마]` → `art/map/<테마>/`
4. `python gen.py 'u_*,i_*' 1` → `python bake_ui.py` → `art/frames`(늘어나는 틀), `art/hud`(전투 조작부), `art/ui`(아이콘)
5. 원래 배경을 `../bgsrc/`에 두고 `python gen.py 'bg_*' 1` → `python detail.py all 0.55`(세부 더하기) → `python bake_bg.py bg2` → `art/backgrounds`
   (우편 배경은 촛불 책상으로 따로 다시 뽑음: 강도 0.7, 시드 2)
6. `npm run art`

맵 규칙(못 지나가는 칸)은 `src/game/stages.ts`, 그리는 방법(오솔길·숲·그림자)은 `src/game/web/battleMap.ts`,
앱 화면의 늘어나는 틀은 `src/frames.tsx`에 있어요.
