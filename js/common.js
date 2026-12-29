// 모든 페이지 공통: Supabase 연결, 로그인 확인, 상단 메뉴, 표시 도우미
const sb = supabase.createClient(APP_CONFIG.SUPABASE_URL, APP_CONFIG.SUPABASE_KEY);

async function getUser() {
  const { data } = await sb.auth.getSession();
  return data.session?.user ?? null;
}

// 화면용 판별일 뿐, 실제 데이터 보호는 DB의 RLS가 한다.
function isAdmin(user) {
  return user?.app_metadata?.role === "admin";
}

// 로그인 안 했으면 로그인 페이지로 보내고, 로그인 후 지금 페이지로 돌아오게 한다.
async function requireLogin() {
  const user = await getUser();
  if (!user) {
    const page = location.pathname.split("/").pop() || "index.html";
    location.replace("login.html?next=" + encodeURIComponent(page + location.search));
    return new Promise(() => {}); // 이동하는 동안 아래 코드가 실행되지 않게 멈춤
  }
  return user;
}

function renderNav(user) {
  const here = location.pathname.split("/").pop() || "index.html";
  const link = (href, label) =>
    `<a href="${href}"${href === here ? ' class="active"' : ""}>${label}</a>`;
  document.getElementById("nav").innerHTML = `
    <div class="container nav">
      <a class="brand" href="index.html">🎁 작은 굿즈샵</a>
      <nav>
        ${link("index.html", "상품")}
        ${link("orders.html", "내 결제 내역")}
        ${isAdmin(user) ? link("admin.html", "관리자") : ""}
        ${user
          ? `<span class="who">${esc(user.email)}</span><button type="button" id="logout" class="link">로그아웃</button>`
          : link("login.html", "로그인")}
      </nav>
    </div>`;
  document.getElementById("logout")?.addEventListener("click", async () => {
    await sb.auth.signOut();
    location.href = "index.html";
  });
}

function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

const won = (n) => Number(n).toLocaleString("ko-KR") + "원";

const fmtDate = (d) =>
  new Date(d).toLocaleString("ko-KR", { dateStyle: "medium", timeStyle: "short" });

const STATUS = {
  PAID: ["결제 완료", "paid"],
  PENDING: ["결제 미완료", "pending"],
  FAILED: ["결제 실패", "failed"],
};
const statusBadge = (s) => {
  const [label, cls] = STATUS[s] ?? [s, ""];
  return `<span class="badge ${cls}">${label}</span>`;
};
