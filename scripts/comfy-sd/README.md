# 전투 SD 도트 만들기 (로컬 ComfyUI, 무료)

순서: 스탠딩 → SD 원화(정면) → 다섯 방향 → 동작 영상 → 프레임 고르기 → 96px 도트 시트

| 단계 | 모델 (모두 Apache 2.0) |
|---|---|
| 원화·방향 (`directions.py`) | Qwen-Image-Edit-2509 Q4_K_S + 4스텝 Lightning LoRA (루는 2509로 만듦. `comfy.py` 기본값은 2511이라 루를 다시 만들 땐 `QWEN`을 2509로, 참조 방식을 `index`로) |
| 동작 (`anim.py`) | Wan 2.2 I2V 14B fp8 high/low + lightx2v 4스텝 LoRA |
| 도트화 (`build.py`) | 코드 (numpy·Pillow·scipy) |

- 작업 폴더에서 실행: `chars/<id>/{front,fl,left,bl,back}.png`, `pick.json`, `cfg.json`이 필요 (루 것은 `art/sd_src/c01/`에 보관)
- `python anim.py c01 [방향_동작] [seed]` → `chars/c01/clips/`, `python build.py c01` → `chars/c01/sheet.png`
- `pick.json`: 동작마다 쓸 영상 프레임 번호. `[동작, 번호, dx, dy]`면 다른 동작의 프레임을 빌려 옮겨 씀
- `cfg.json`: 숨쉬기 경계(허리·목), 깜빡일 눈 위치, 칼 궤적
- 오른쪽 세 방향은 왼쪽을 좌우로 뒤집은 것 (칼 쥔 손·견갑도 같이 뒤집힘)
- Wan은 GGUF 말고 fp8로. GGUF는 모델을 바꿔 올릴 때 ComfyUI가 강제 종료됐음. 다른 프로그램과 같이 쓸 땐 `--disable-pinned-memory --reserve-vram 2`
