// src/worker.js — Cloudflare Worker (kèm static assets)
// Chỉ xử lý /api/proxy. Các trang HTML/ảnh được phục vụ trực tiếp từ thư mục public/.
// URL thật của Google Apps Script nằm trong Secret GAS_URL, trình duyệt không bao giờ thấy.

const HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};
const MAX_BYTES = 15 * 1024 * 1024; // 15 MB

const reply = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: HEADERS });

// Các thao tác đọc (GET) mà trang admin.html được phép gọi
const GET_ACTIONS = new Set(["getSheets", "getSheetData"]);

async function handleGet(request, env, url) {
  if (!env.GAS_URL) {
    return reply({ error: "Máy chủ chưa được cấu hình." }, 500);
  }
  // Chỉ nhận từ chính trang web của bạn
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  const sameSite = request.headers.get("Sec-Fetch-Site") === "same-origin";
  if (!sameSite && !(origin && allowed.includes(origin))) {
    return reply({ error: "Nguồn truy cập không hợp lệ." }, 403);
  }
  const action = url.searchParams.get("action");
  if (!GET_ACTIONS.has(action)) {
    return reply({ error: "Thao tác không được phép." }, 400);
  }
  const target = new URL(env.GAS_URL);
  for (const [k, v] of url.searchParams) {
    if (k !== "token") target.searchParams.set(k, v);
  }
  if (env.GAS_TOKEN) target.searchParams.set("token", env.GAS_TOKEN);
  try {
    const upstream = await fetch(target.toString(), { redirect: "follow" });
    const body = await upstream.text();
    try { JSON.parse(body); }
    catch { return reply({ error: "Phản hồi không hợp lệ từ nơi lưu trữ." }, 502); }
    return new Response(body, { status: 200, headers: HEADERS });
  } catch {
    return reply({ error: "Không kết nối được tới nơi lưu trữ." }, 502);
  }
}

async function handleProxy(request, env) {
  const url = new URL(request.url);
  if (request.method === "GET") return handleGet(request, env, url);
  if (request.method !== "POST") {
    return reply({ success: false, message: "Method not allowed" }, 405);
  }
  if (!env.GAS_URL) {
    return reply({ success: false, message: "Máy chủ chưa được cấu hình." }, 500);
  }

  // Chỉ nhận yêu cầu từ tên miền được phép
  const allowed = (env.ALLOWED_ORIGINS || "")
    .split(",").map((s) => s.trim()).filter(Boolean);
  const origin = request.headers.get("Origin");
  if (allowed.length && (!origin || !allowed.includes(origin))) {
    return reply({ success: false, message: "Nguồn truy cập không hợp lệ." }, 403);
  }

  if (Number(request.headers.get("Content-Length") || 0) > MAX_BYTES) {
    return reply({ success: false, message: "Tệp quá lớn." }, 413);
  }
  const text = await request.text();
  if (text.length > MAX_BYTES) {
    return reply({ success: false, message: "Tệp quá lớn." }, 413);
  }

  let payload;
  try { payload = JSON.parse(text); }
  catch { return reply({ success: false, message: "Dữ liệu không hợp lệ." }, 400); }

  // Mã bí mật dùng chung để Apps Script xác thực
  if (env.GAS_TOKEN) payload.token = env.GAS_TOKEN;

  try {
    const upstream = await fetch(env.GAS_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(payload),
      redirect: "follow",
    });
    const body = await upstream.text();
    try { JSON.parse(body); }
    catch { return reply({ success: false, message: "Phản hồi không hợp lệ từ nơi lưu trữ." }, 502); }
    return new Response(body, { status: 200, headers: HEADERS });
  } catch {
    return reply({ success: false, message: "Không kết nối được tới nơi lưu trữ." }, 502);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/proxy") return handleProxy(request, env);
    return env.ASSETS.fetch(request);
  },
};
