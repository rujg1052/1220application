// app.json을 기본으로 쓰고, APP_VARIANT=dev일 때만 시험용 앱("아르투아 dev")으로 바꿉니다.
// 시험용 앱은 패키지 이름이 달라서 실제 앱과 나란히 설치되고, dev 채널 업데이트만 받습니다.
// (실제 앱 설정은 app.json 그대로라 여기서 아무것도 바뀌지 않음)
module.exports = ({ config }) => {
  if (process.env.APP_VARIANT !== 'dev') return config;
  return {
    ...config,
    name: `${config.name} dev`,
    android: { ...config.android, package: `${config.android.package}.dev` },
  };
};
