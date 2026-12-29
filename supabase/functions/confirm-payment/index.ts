// 토스 결제 승인 함수.
// success.html이 { paymentKey, orderId, amount }를 보내면
// 1) 로그인한 사용자의 주문인지  2) 아직 PENDING인지  3) 금액이 DB 금액과 같은지 확인한 뒤
// 토스 승인 API를 호출하고 주문 상태를 PAID / FAILED로 바꾼다.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ message: "POST만 가능합니다." }, 405);

  try {
    const { paymentKey, orderId, amount } = await req.json();
    if (typeof paymentKey !== "string" || typeof orderId !== "string" || !Number.isInteger(Number(amount))) {
      return json({ message: "잘못된 요청입니다." }, 400);
    }

    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
      auth: { persistSession: false },
    });

    const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data: { user } } = await db.auth.getUser(token);
    if (!user) return json({ message: "로그인이 필요합니다." }, 401);

    const { data: order } = await db.from("orders").select("*").eq("order_id", orderId).maybeSingle();
    if (!order || order.user_id !== user.id) return json({ message: "주문을 찾을 수 없습니다." }, 404);
    if (order.status === "PAID") return json({ status: "PAID", order }); // 새로고침 등으로 다시 온 경우
    if (order.status !== "PENDING") return json({ message: "이미 처리된 주문입니다." }, 409);
    if (Number(amount) !== order.amount) {
      return json({ message: "결제 금액이 주문 금액과 다릅니다." }, 400);
    }

    const secretKey = Deno.env.get("TOSS_SECRET_KEY")!;
    const res = await fetch("https://api.tosspayments.com/v1/payments/confirm", {
      method: "POST",
      headers: {
        Authorization: "Basic " + btoa(secretKey + ":"),
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ paymentKey, orderId, amount: order.amount }),
    });
    const toss = await res.json();

    if (!res.ok) {
      await db.from("orders")
        .update({ status: "FAILED", fail_reason: `${toss.code}: ${toss.message}` })
        .eq("id", order.id).eq("status", "PENDING");
      return json({ message: toss.message ?? "결제 승인에 실패했습니다.", code: toss.code }, 400);
    }

    const { data: paid } = await db.from("orders")
      .update({
        status: "PAID",
        payment_key: toss.paymentKey,
        method: toss.method,
        approved_at: toss.approvedAt,
      })
      .eq("id", order.id)
      .select()
      .single();
    return json({ status: "PAID", order: paid });
  } catch (_e) {
    return json({ message: "서버 오류가 발생했습니다." }, 500);
  }
});
