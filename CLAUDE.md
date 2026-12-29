# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## 프로젝트

작은 굿즈 판매 사이트. 회원가입/로그인 → 상품 선택·결제 → 내 결제 내역, 관리자는 전체 결제 내역을 본다. 세부 구조는 [ARCH.md](ARCH.md).

- **사이트**: https://lollol-ung.github.io/goods-shop/ (GitHub Pages, 저장소 `lollol-ung/goods-shop`, `main` 루트 배포)
- **화면**: 빌드 없는 순수 HTML/CSS/JS. 라이브러리는 CDN(supabase-js v2, 토스 SDK `https://js.tosspayments.com/v2/standard`)
- **백엔드**: Supabase 프로젝트 ref `xmiviwvmzpvmlyjkozuf` (DB + Auth + Edge Function `confirm-payment`)
- **결제**: 토스페이먼츠 결제위젯 **테스트 모드**, 토스 문서용 공개 테스트 키 사용 (실제 청구 없음)
- 사용자는 비개발자 입문자다. 설명과 질문은 쉬운 한국어로.

## 규칙

- **비밀 값은 저장소에 넣지 않는다.** 저장소는 공개다. `js/config.js`에는 공개 키(Supabase publishable 키, 토스 클라이언트 키)만 둔다. 토스 시크릿 키는 Supabase 시크릿 `TOSS_SECRET_KEY`에만 있다.
- **관리자 비밀번호는 어떤 파일에도 적지 않는다.** 관리자 계정은 `admin@admin.com`이고 비밀번호는 사용자가 따로 보관한다. 관리자 여부는 `app_metadata.role = 'admin'`으로 판별한다 (사용자가 스스로 못 바꾸는 값).
- **결제 금액은 서버에서만 정한다.** 금액은 `create_order` RPC가 DB 가격으로 계산하고, `confirm-payment`가 토스 승인 전에 DB 금액과 비교한다. 화면에서 보낸 금액을 믿는 코드를 만들지 않는다.
- **권한은 RLS로 지킨다.** 화면의 관리자 체크는 안내용일 뿐이다. 주문 테이블에 일반 사용자용 insert/update 정책을 추가하지 않는다.
- 이 Supabase 프로젝트는 새 테이블에 API 역할(anon/authenticated/**service_role**) 권한을 자동으로 주지 않는다. 테이블을 추가하면 필요한 `grant`를 마이그레이션에 직접 쓴다.
- 이메일 인증은 꺼져 있다(`mailer_autoconfirm: true`). 가입 즉시 로그인된다.

## 작업 방법

Supabase CLI는 전역 설치 없이 `npx -y supabase …`로 쓰고, 이미 로그인되어 있다. 서버를 바꾸는 명령은 사용자 동의가 필요하며, 동의를 받은 뒤 `--yes`를 붙인다.

- **DB 변경**: `supabase/migrations/`에 다음 번호의 `.sql` 파일을 추가한 뒤, Management API `POST /v1/projects/xmiviwvmzpvmlyjkozuf/database/query`로 실행한다. DB 비밀번호가 없으므로 `supabase db push`는 쓰지 않는다. 이미 적용한 파일은 고치지 않는다.
- **Edge Function 배포**: `npx -y supabase functions deploy confirm-payment --remote=xmiviwvmzpvmlyjkozuf --use-api --no-verify-jwt --yes` (함수 안에서 직접 로그인 토큰을 검사하므로 `--no-verify-jwt`)
- **화면 배포**: 커밋 후 `git push`하면 GitHub Pages가 1~2분 안에 반영한다. 커밋 작성자 이메일은 `350734431+lollol-ung@users.noreply.github.com`.
- **확인**: 테스트 코드는 없다. 페이지는 headless Edge 스크린샷으로, 권한·결제 검증은 테스트 회원을 만들어 REST/Edge Function을 직접 호출해 확인한다. 만든 테스트 회원과 주문은 끝나면 지운다.
