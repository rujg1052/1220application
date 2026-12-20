// 앱 본체(네이티브)가 바뀌었는지 판단하는 fingerprint 계산 설정.
// eas.json은 빌드 방법 설정일 뿐 앱 안에 들어가는 내용이 아니라서 제외합니다
// (빌드 프로필을 추가할 때마다 기존 앱이 업데이트를 못 받는 일을 막기 위함).
/** @type {import('expo/fingerprint').Config} */
module.exports = {
  ignorePaths: ['eas.json'],
};
