-- 굿즈샵 초기 스키마: 상품, 주문, 주문 생성 함수
-- 결제 금액은 항상 DB의 상품 가격으로 계산한다 (화면에서 보낸 금액은 믿지 않음).

create table public.products (
  id          bigint generated always as identity primary key,
  name        text    not null,
  description text    not null default '',
  price       integer not null check (price > 0),
  emoji       text    not null default '🎁',
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.orders (
  id           bigint generated always as identity primary key,
  order_id     text    not null unique,                 -- 토스에 보내는 주문번호
  user_id      uuid    not null references auth.users (id) on delete cascade,
  user_email   text    not null,
  product_id   bigint  not null references public.products (id),
  product_name text    not null,
  quantity     integer not null check (quantity between 1 and 99),
  amount       integer not null check (amount > 0),
  status       text    not null default 'PENDING' check (status in ('PENDING', 'PAID', 'FAILED')),
  payment_key  text,
  method       text,
  fail_reason  text,
  approved_at  timestamptz,
  created_at   timestamptz not null default now()
);
create index orders_user_created_idx on public.orders (user_id, created_at desc);

-- 권한: 상품은 누구나 조회, 주문은 본인 것만(관리자는 전부) 조회.
-- 주문 쓰기는 아래 create_order 함수와 confirm-payment Edge Function(service role)만 한다.
alter table public.products enable row level security;
alter table public.orders   enable row level security;

revoke all on public.products, public.orders from anon, authenticated;
grant select on public.products to anon, authenticated;
grant select on public.orders   to authenticated;

create policy "누구나 판매 중인 상품 조회" on public.products
  for select to anon, authenticated
  using (is_active);

create policy "본인 주문 또는 관리자" on public.orders
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or coalesce((select auth.jwt()) -> 'app_metadata' ->> 'role', '') = 'admin'
  );

create function public.create_order(p_product_id bigint, p_quantity integer)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid     uuid := auth.uid();
  v_email   text;
  v_product public.products;
  v_order   text;
  v_amount  integer;
begin
  if v_uid is null then
    raise exception '로그인이 필요합니다.';
  end if;
  if p_quantity is null or p_quantity < 1 or p_quantity > 99 then
    raise exception '수량은 1~99개만 가능합니다.';
  end if;

  select * into v_product from public.products where id = p_product_id and is_active;
  if not found then
    raise exception '판매 중인 상품이 아닙니다.';
  end if;

  select email into v_email from auth.users where id = v_uid;
  v_order  := 'GS-' || replace(gen_random_uuid()::text, '-', '');  -- 35자, 토스 규칙(10~64자) 충족
  v_amount := v_product.price * p_quantity;

  insert into public.orders (order_id, user_id, user_email, product_id, product_name, quantity, amount)
  values (v_order, v_uid, v_email, v_product.id, v_product.name, p_quantity, v_amount);

  return jsonb_build_object(
    'order_id',   v_order,
    'amount',     v_amount,
    'order_name', v_product.name || case when p_quantity > 1 then ' x ' || p_quantity else '' end
  );
end;
$$;

revoke execute on function public.create_order(bigint, integer) from public, anon;
grant  execute on function public.create_order(bigint, integer) to authenticated;

insert into public.products (name, description, price, emoji) values
  ('머그컵',       '매일 쓰기 좋은 350ml 세라믹 머그컵', 12000, '☕'),
  ('스티커 세트',  '노트북·다이어리용 방수 스티커 10종',  4500, '🌈'),
  ('티셔츠',       '부드러운 코튼 반팔 티셔츠 (FREE)',   25000, '👕'),
  ('에코백',       '튼튼한 캔버스 소재 데일리 에코백',  15000, '👜');
