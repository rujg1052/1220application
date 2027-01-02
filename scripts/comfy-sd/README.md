# 전투 SD 도트 만들기 (로컬 ComfyUI, 무료)

순서: 스탠딩 → SD 원화(정면) → 다섯 방향 → 동작 영상 → 프레임 고르기 → 96px 도트 시트

| 단계 | 모델 (모두 Apache 2.0) |
|---|---|
| 원화·방향 (루 `directions.py`, 나머지 `front.py`·`dirs.py`) | Qwen-Image-Edit-2509 Q4_K_S + 4스텝 Lightning LoRA (루는 2509로 만듦. `comfy.py` 기본값은 2511이라 루를 다시 만들 땐 `QWEN`을 2509로, 참조 방식을 `index`로) |
| 동작 (`anim.py`) | Wan 2.2 I2V 14B fp8 high/low + lightx2v 4스텝 LoRA |
| 도트화 (`build.py`) | 코드 (numpy·Pillow·scipy) |

- 작업 폴더에서 실행: `chars/<id>/{front,fl,left,bl,back}.png`, `pick.json`, `cfg.json`이 필요 (루 것은 `art/sd_src/c01/`에 보관)
- `python anim.py c01 [방향_동작] [seed]` → `chars/c01/clips/`, `python build.py c01` → `chars/c01/sheet.png`
- `pick.json`: 동작마다 쓸 영상 프레임 번호. `[동작, 번호, dx, dy]`면 다른 동작의 프레임을 빌려 옮겨 씀
- `cfg.json`: 숨쉬기 경계(허리·목), 깜빡일 눈 위치, 칼 궤적
- 오른쪽 세 방향은 왼쪽을 좌우로 뒤집은 것 (칼 쥔 손·견갑도 같이 뒤집힘)
- Wan은 GGUF 말고 fp8로. GGUF는 모델을 바꿔 올릴 때 ComfyUI가 강제 종료됐음. 다른 프로그램과 같이 쓸 땐 `--disable-pinned-memory --reserve-vram 2`

## 미아~아리(c02~c08)에서 더한 것

- `people.py`: 캐릭터별 의상·무기 묘사(스탠딩 그대로). `python front.py c02 1,2`(정면 후보) → 고른 것을 `chars/c02/front.png`로 → `python dirs.py c02 3,8`(네 방향 후보) → 고른 것을 `fl·left·bl·back.png`로 → `anim.py` → `build.py`
- 정면은 루 정면 원화를 비율·그림체 기준으로 같이 넣어 8명의 크기와 선이 맞음. 모두 Qwen 2509 사용
- `anim.py`: 지팡이·창이 머리보다 높아도 몸 크기가 같도록 무기를 뺀 몸으로 크기를 잼
- `pick.json`의 걷기에 `"auto"`를 쓰면 발 움직임으로 네 프레임을 골라 번호로 적어 둠
- `cfg.json` 추가 항목: `fit`(칸 위로 넘치면 내림), `burst`·`tips`·`skilltip`(무기 끝의 빛), `er`(활시위 사이 배경), `thin`(밝고 가는 무기). 없으면 루와 똑같이 동작
- 게임 두 개를 켠 채로 돌릴 땐 `--reserve-vram 7`. 2로 두면 VRAM이 넘쳐 한 장에 5분 넘게 걸림(7이면 20~35초)
