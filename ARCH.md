# ARCH.md — 굿즈샵 세부 구조

## 전체 그림

```
브라우저 (GitHub Pages 정적 파일)
  ├─ supabase-js ──► Supabase Auth      회원가입 / 로그인 (세션은 localStorage)
  │              ──► Supabase REST      products 조회, orders 조회 (RLS 적용)
  │              ──► RPC create_order   주문 생성 + 금액 계산 (security definer)
  │              ──► Edge Function confirm-payment ──► 토스 결제 승인 API
  └─ 토스 SDK v2 (결제위젯) ──► 토스 결제창 ──► success.html / fail.html 로 돌아옴
```

## 파일

| 파일 | 역할 |
|---|---|
| `index.html` | 상품 목록. 상품 선택 → 수량 → 토스 결제위젯 표시 → 결제하기 |
| `login.html` | 로그인 / 회원가입 탭. `?next=페이지.html`로 로그인 후 돌아갈 곳 지정 (같은 사이트의 `*.html`만 허용) |
| `success.html` | 토스가 돌려보낸 `paymentKey`, `orderId`, `amount`를 `confirm-payment`로 보내 승인 |
| `fail.html` | 토스가 돌려보낸 `code`, `message` 표시 (`PAY_PROCESS_CANCELED` = 사용자가 취소) |
| `orders.html` | 내 주문 (`user_id`로 거름 — 관리자도 여기선 본인 것만) |
| `admin.html` | 전체 주문 + 합계. 관리자가 아니면 안내 화면 |
| `js/config.js` | Supabase URL, publishable 키, 토스 클라이언트 키 (모두 공개 값) |
| `js/common.js` | `sb`(Supabase 클라이언트), `getUser`, `isAdmin`, `requireLogin`, `renderNav`, `esc`(HTML 이스케이프), `won`, `fmtDate`, `statusBadge` |
| `css/style.css` | 전체 스타일 |
| `supabase/migrations/*.sql` | DB 스키마. 번호 순서대로 적용됨 |
| `supabase/functions/confirm-payment/index.ts` | 결제 승인 Edge Function (Deno) |

모든 페이지의 스크립트 순서: supabase-js CDN → (index만) 토스 SDK → `config.js` → `common.js` → 페이지 인라인 스크립트. DB에서 온 문자열(상품명, 이메일 등)은 `innerHTML`에 넣기 전에 반드시 `esc()`를 거친다.

## 데이터베이스

**`products`** — id, name, description, price(원), emoji, is_active, created_at
- RLS: anon·authenticated 모두 `is_active`인 상품만 조회. 쓰기 정책 없음 (상품 수정은 Supabase 대시보드에서).

**`orders`** — id, order_id(토스 주문번호, unique), user_id, user_email, product_id, product_name, quantity(1~99), amount, status, payment_key, method, fail_reason, approved_at, created_at
- status: `PENDING`(주문 생성, 결제 전) → `PAID`(승인 성공) / `FAILED`(토스 승인 실패). 결제창을 닫고 떠나면 `PENDING`으로 남는다.
- RLS select: `user_id = auth.uid()` 또는 JWT `app_metadata.role = 'admin'`.
- insert/update 정책 없음 → 일반 사용자는 직접 쓸 수 없다. 쓰기는 `create_order`(definer)와 `confirm-payment`(service_role)만.

**권한(grant)** — 이 프로젝트는 기본 권한을 자동 부여하지 않으므로 마이그레이션에서 명시:
- anon: products select / authenticated: products·orders select / service_role: orders select·update, products select
- `create_order` 실행: authenticated만

**`create_order(p_product_id bigint, p_quantity int) → jsonb`**
1. 로그인 확인, 수량 1~99 확인, 판매 중 상품 확인
2. `amount = 상품가격 × 수량` (DB 값으로 계산)
3. `order_id = 'GS-' + uuid(하이픈 제거)` — 35자, 토스 규칙(10~64자, 영숫자·`-_=`) 충족
4. `PENDING` 주문 저장 후 `{order_id, amount, order_name}` 반환

## 결제 순서

```
index.html
  1. 상품·수량 선택 → widgets.setAmount(가격×수량)   (customerKey = 로그인 사용자 id)
  2. [결제하기] → rpc create_order → 서버 금액으로 setAmount 다시 맞춤
  3. widgets.requestPayment({orderId, orderName, successUrl, failUrl, customerEmail})
        └─ 토스 결제창 (테스트 모드)
success.html?paymentKey&orderId&amount
  4. requireLogin → functions.invoke('confirm-payment', {paymentKey, orderId, amount})
confirm-payment (Edge Function, service_role)
  5. Authorization 헤더의 토큰으로 사용자 확인 (없으면 401)
  6. orders에서 order_id 조회 → 본인 주문 아니면 404
  7. 이미 PAID면 그대로 성공 반환 (새로고침 대비) / PENDING 아니면 409
  8. 요청 amount ≠ DB amount 이면 400 (금액 위조 차단)
  9. POST https://api.tosspayments.com/v1/payments/confirm
       Authorization: Basic base64(TOSS_SECRET_KEY + ":")   body: {paymentKey, orderId, amount: DB 금액}
 10. 성공 → PAID + payment_key, method, approved_at 저장 / 실패 → FAILED + fail_reason
```

토스 승인은 결제창 인증 후 10분 안에 해야 한다.

## 설정 값 (비밀 아님)

- Supabase Auth: `mailer_autoconfirm = true`, `site_url` / 리다이렉트 허용 = `https://lollol-ung.github.io/goods-shop/`
- 토스 키: 결제위젯용 한 쌍이어야 한다 (`test_gck_…` 클라이언트 / `test_gsk_…` 시크릿). 지금은 토스 문서용 공개 테스트 키. 내 토스 계정 키로 바꾸려면 `js/config.js`의 클라이언트 키와 Supabase 시크릿 `TOSS_SECRET_KEY`를 함께 바꾼다.
