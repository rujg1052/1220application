// Supabase 프로젝트 정보 (Project Settings → API).
// 여기에는 공개용 키(anon / publishable)만 넣습니다. service_role(secret) 키는 절대 넣지 마세요.
export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

export const isServerConfigured = SUPABASE_URL !== '' && SUPABASE_ANON_KEY !== '';
