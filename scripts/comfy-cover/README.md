# 엄폐 사격전(시안) 그림 만들기 (로컬 ComfyUI, 0원)

루의 뒷모습 세 장(조준·엄폐·장전), 석궁, 적 다섯, 바리케이드, 배경을 뽑아 `art/cover/*.webp`로 굽습니다.
모델은 모두 Apache 2.0: Qwen-Image-Edit 2509(루, 스탠딩 일러스트가 기준), Z-Image Turbo(나머지).

1. 작업 폴더에 `scripts/comfy-map/`의 `comfy.py gen.py mapkit.py`와 이 폴더의 `jobs.py bake.py`를 복사하고, 옆에 저장소를 `repo`라는 이름으로 둠
2. `mkdir raw` → `python gen.py '<이름>' <시드>` (이름·시드는 `jobs.py`. 루는 앞 그림을 다음 그림의 기준으로 쓰니 적힌 순서대로)
3. `python bake.py` → `art/cover/` (분홍 배경 지우기, 좌우 뒤집기, 크기) → `npm run art`

- 석궁은 조준선을 따라 돌아야 해서 몸과 따로 그림. 견갑이 스탠딩처럼 왼쪽 어깨에 오도록 조준·장전은 좌우로 뒤집음
- 다른 캐릭터를 넣으려면: `<id>_aim · _cover · _reload · _face.webp`를 만들고 `src/game/cover.ts`의 `COVER_BURSTS`에 버스트를 적은 뒤 `CoverScreen.tsx`의 `SLOTS`에 넣음
- 규칙은 `src/game/cover.ts`, 화면은 `src/game/web/CoverView.tsx`
