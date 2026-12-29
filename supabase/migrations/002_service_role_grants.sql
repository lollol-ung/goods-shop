-- 이 프로젝트는 새 테이블에 service_role 권한을 자동으로 주지 않는다.
-- confirm-payment Edge Function(service role)이 주문을 읽고 상태를 바꿀 수 있게 필요한 권한만 준다.
grant select, update on public.orders   to service_role;
grant select         on public.products to service_role;
