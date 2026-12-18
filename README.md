# 메모장 앱 (Expo / React Native)

간단한 메모 기록용 모바일 앱 프로토타입입니다. 제목 + 내용으로 메모를 작성하고,
목록에서 검색하고, 눌러서 수정하거나 길게 눌러서 삭제할 수 있습니다.
데이터는 서버 없이 휴대폰 안(AsyncStorage)에 저장됩니다.

## 폴더 구조

```
memo-app/
  App.tsx                      # 네비게이션 (메모 목록 <-> 메모 작성/수정)
  src/
    types/note.ts               # Note 타입 정의
    storage/notesStorage.ts     # AsyncStorage 기반 CRUD
    screens/NoteListScreen.tsx  # 메모 목록 + 검색 + 삭제(길게 누르기)
    screens/NoteEditScreen.tsx  # 메모 작성/수정/삭제
```

## 내 휴대폰에서 바로 실행해보기 (가장 쉬운 방법)

1. 컴퓨터에 [Node.js](https://nodejs.org) (LTS 버전)를 설치합니다.
2. 이 폴더를 압축 해제한 뒤, 터미널에서 폴더로 이동합니다.
   ```bash
   cd memo-app
   npm install
   npx expo start
   ```
3. 터미널에 QR 코드가 뜹니다.
4. 휴대폰에 **Expo Go** 앱을 설치합니다 (App Store / Play 스토어에서 "Expo Go" 검색).
5. Expo Go 앱으로 QR 코드를 스캔하면 방금 만든 메모장 앱이 휴대폰에서 바로 실행됩니다.
   - 컴퓨터와 휴대폰이 같은 Wi‑Fi에 연결되어 있어야 합니다.

코드를 수정하면 휴대폰 화면이 자동으로 새로고침됩니다 (핫 리로드).

## 기능

- 메모 목록 (제목, 내용 미리보기, 수정 시각)
- 메모 작성 / 수정
- 메모 삭제 (목록에서 길게 누르기, 또는 수정 화면에서 "삭제" 버튼)
- 제목 + 내용 검색

## 다음 단계로 고려해볼 것

- 사진 첨부 (expo-image-picker)
- 태그 / 카테고리 분류
- 클라우드 동기화 (여러 기기에서 같은 메모 보기)
- 실제 앱스토어 배포가 필요해지면 `eas build`로 iOS/Android 빌드 후 심사 제출
