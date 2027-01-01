// 브라우저에 공개돼도 되는 값만 둔다. 비밀 키(토스 시크릿 키, Supabase service role 키)는 절대 넣지 말 것.
window.APP_CONFIG = {
  SUPABASE_URL: "https://lwfnjvhjerwdomawmimk.supabase.co",
  SUPABASE_KEY: "sb_publishable_P469_00pAh4XuxrqcW0zEw_m1ebOweE", // Supabase 공개(publishable) 키
  TOSS_CLIENT_KEY: "test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm",      // 토스 결제위젯 문서용 테스트 클라이언트 키
};
