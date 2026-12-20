// Supabase 프로젝트 정보 (Project Settings → API).
// 여기에는 공개용 키(publishable / anon)만 넣습니다. secret(service_role) 키는 절대 넣지 마세요.
export const SUPABASE_URL: string = 'https://jurhylfgttloxanscpjf.supabase.co';
export const SUPABASE_ANON_KEY: string = 'sb_publishable_O27U5t0S9SwfxV9Xkh7A9g_UjMEeZA3';

export const isServerConfigured = SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== '';
