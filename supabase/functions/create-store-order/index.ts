import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.0";

const allowedOrigins = new Set(["https://ramtak.ir", "https://www.ramtak.ir", "https://raminjavaherkaleybar.github.io"]);
const allowedTurnstileHostnames = new Set(["ramtak.ir", "www.ramtak.ir", "raminjavaherkaleybar.github.io"]);
const corsBaseHeaders = {
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
  "Content-Type": "application/json; charset=utf-8",
};
function buildCorsHeaders(origin: string | null) {
  return {
    ...corsBaseHeaders,
    "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "https://ramtak.ir",
  };
}

Deno.serve(async (req: Request) => {
  const requestOrigin = req.headers.get("origin");
  if (requestOrigin && !allowedOrigins.has(requestOrigin)) {
    return new Response(JSON.stringify({ error: "مبدأ درخواست مجاز نیست." }), {
      status: 403,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
    });
  }
  const corsHeaders = buildCorsHeaders(requestOrigin);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "روش درخواست مجاز نیست." }), { status: 405, headers: corsHeaders });
  }

  try {
    const raw = await req.text();
    if (raw.length > 20000) {
      return new Response(JSON.stringify({ error: "اطلاعات سفارش بیش از حد مجاز است." }), { status: 413, headers: corsHeaders });
    }

    const body = JSON.parse(raw);
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return new Response(JSON.stringify({ error: "ساختار درخواست معتبر نیست." }), { status: 400, headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      return new Response(JSON.stringify({ error: "سرویس سفارش موقتاً در دسترس نیست." }), { status: 503, headers: corsHeaders });
    }

    const db = createClient(supabaseUrl, serviceKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const turnstileToken = typeof body.turnstile_token === "string" ? body.turnstile_token.trim() : "";
    if (!turnstileToken || turnstileToken.length > 2048) {
      return new Response(JSON.stringify({ error: "لطفاً بررسی امنیتی را تکمیل کنید." }), { status: 403, headers: corsHeaders });
    }

    const { data: turnstileSecret, error: secretError } = await db.rpc("get_ramtech_turnstile_secret");
    if (secretError || typeof turnstileSecret !== "string" || turnstileSecret.length < 20) {
      console.error("Turnstile secret lookup failed", secretError?.message || "secret unavailable");
      return new Response(JSON.stringify({ error: "سرویس بررسی امنیتی موقتاً در دسترس نیست." }), { status: 503, headers: corsHeaders });
    }

    const verificationForm = new FormData();
    verificationForm.append("secret", turnstileSecret);
    verificationForm.append("response", turnstileToken);
    const clientIp = req.headers.get("cf-connecting-ip");
    if (clientIp) verificationForm.append("remoteip", clientIp);

    let verificationResponse: Response;
    try {
      verificationResponse = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        body: verificationForm,
        signal: AbortSignal.timeout(8000)
      });
    } catch (_verificationError) {
      return new Response(JSON.stringify({ error: "اتصال به سرویس بررسی امنیتی برقرار نشد؛ لطفاً دوباره تلاش کنید." }), { status: 503, headers: corsHeaders });
    }
    if (!verificationResponse.ok) {
      return new Response(JSON.stringify({ error: "سرویس بررسی امنیتی موقتاً پاسخ‌گو نیست." }), { status: 503, headers: corsHeaders });
    }

    const verification = await verificationResponse.json().catch(() => null);
    if (!verification?.success || !allowedTurnstileHostnames.has(verification.hostname) || verification.action !== "ramtech_order") {
      return new Response(JSON.stringify({ error: "بررسی امنیتی تأیید نشد؛ لطفاً دوباره تلاش کنید." }), { status: 403, headers: corsHeaders });
    }

    // Apply an atomic per-IP guest-order limit after Turnstile verification.
    // Only proxy-provided client IP headers are used; the raw IP is never stored.
    const clientIpForLimit = (req.headers.get("cf-connecting-ip") || req.headers.get("x-real-ip") || "").trim();
    if (clientIpForLimit && clientIpForLimit.length <= 64 && /^[0-9a-fA-F:.]+$/.test(clientIpForLimit)) {
      try {
        const hmacKey = await crypto.subtle.importKey(
          "raw",
          new TextEncoder().encode(turnstileSecret),
          { name: "HMAC", hash: "SHA-256" },
          false,
          ["sign"]
        );
        const fingerprintBytes = await crypto.subtle.sign(
          "HMAC",
          hmacKey,
          new TextEncoder().encode(clientIpForLimit)
        );
        const ipHash = Array.from(new Uint8Array(fingerprintBytes), (b) => b.toString(16).padStart(2, "0")).join("");
        const { data: ipLimit, error: ipLimitError } = await db.rpc("consume_ramtech_order_ip_attempt", {
          p_ip_hash: ipHash
        });
        if (ipLimitError || !ipLimit || typeof ipLimit.allowed !== "boolean") {
          console.error("Guest order IP rate-limit check failed", ipLimitError?.message || "invalid limiter response");
          return new Response(JSON.stringify({ error: "سرویس ثبت سفارش موقتاً در دسترس نیست؛ لطفاً کمی بعد تلاش کنید." }), { status: 503, headers: corsHeaders });
        }
        if (!ipLimit.allowed) {
          const retryAfter = Math.max(1, Number(ipLimit.retry_after_seconds) || 600);
          return new Response(JSON.stringify({ error: "تعداد درخواست‌های ثبت سفارش از این اینترنت بیش از حد مجاز است؛ لطفاً کمی بعد دوباره تلاش کنید." }), {
            status: 429,
            headers: { ...corsHeaders, "Retry-After": String(retryAfter) }
          });
        }
      } catch (ipLimitError) {
        console.error("Guest order IP rate-limit check failed", ipLimitError instanceof Error ? ipLimitError.message : "unknown");
        return new Response(JSON.stringify({ error: "سرویس ثبت سفارش موقتاً در دسترس نیست؛ لطفاً کمی بعد تلاش کنید." }), { status: 503, headers: corsHeaders });
      }
    } else {
      console.error("Guest order blocked: trusted client IP header unavailable");
      return new Response(JSON.stringify({ error: "امکان تأیید امن اتصال وجود ندارد؛ لطفاً اتصال اینترنت را تغییر دهید و دوباره تلاش کنید." }), {
        status: 503,
        headers: corsHeaders
      });
    }

    const orderPayload = { ...body };
    delete orderPayload.turnstile_token;
    const { data, error } = await db.rpc("place_store_order", { payload: orderPayload });
    if (error) {
      console.error("Order RPC failed", error.message);
      return new Response(JSON.stringify({ error: "ثبت سفارش انجام نشد. اطلاعات سفارش را بررسی کنید و دوباره تلاش کنید." }), { status: 400, headers: corsHeaders });
    }

    // Close a consented cart reminder after successful order placement.
    // A completed order must never remain in the abandoned-cart follow-up queue.
    if (typeof body.visitor_id === "string" &&
        /^[0-9a-f-]{36}$/i.test(body.visitor_id) &&
        typeof body.customer_phone === "string") {
      try {
        await db.from("cart_reminder_optins")
          .update({ status: "converted" })
          .eq("visitor_id", body.visitor_id)
          .eq("phone", body.customer_phone)
          .eq("status", "pending");
      } catch (_reminderUpdateError) {
        // Reminder housekeeping must not affect a successful order.
      }
    }

    // RamTech-only notification credentials. Do not reuse credentials shared with other stores.
    let rubikaNotified = false;
    const rubikaToken = Deno.env.get("RAMTECH_RUBIKA_BOT_TOKEN");
    const rubikaAdminChatId = Deno.env.get("RAMTECH_RUBIKA_ADMIN_CHAT_ID");
    if (rubikaToken && rubikaAdminChatId && data?.success) {
      try {
        const message = [
          "🛒 سفارش جدید فروشگاه کامپیوتر محمدی",
          "شماره سفارش: " + String(data.order_number ?? ""),
          "مبلغ کالاها: " + String(data.subtotal ?? "") + " تومان",
          "روش ارسال: " + (data.shipping_method === "tipax" ? "تیپاکس" : "پست"),
          "وضعیت: در انتظار بررسی"
        ].join("\n");
        const rubikaResponse = await fetch(
          `https://botapi.rubika.ir/v3/${rubikaToken}/sendMessage`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ chat_id: rubikaAdminChatId, text: message }),
            signal: AbortSignal.timeout(7000)
          }
        );
        const rubikaResult = await rubikaResponse.json().catch(() => ({}));
        rubikaNotified = rubikaResponse.ok && rubikaResult?.status === "OK";
      } catch (_notifyError) {
        // Notification failure must never undo a successfully placed order.
        rubikaNotified = false;
      }
    }

    let rubikaLink = null;
    let rubikaLinkCode = null;
    // Never route RAM TECH orders to another store's Rubika bot.
    // A dedicated bot username must be configured as RAMTECH_RUBIKA_BOT_USERNAME.
    const rubikaBotUsername = (Deno.env.get("RAMTECH_RUBIKA_BOT_USERNAME") || "RamTechShopBot").replace(/^@/, "").trim();
    if (data?.success && data?.order_id && /^[A-Za-z0-9_]{3,64}$/.test(rubikaBotUsername)) {
      try {
        const bytes = crypto.getRandomValues(new Uint8Array(32));
        rubikaLinkCode = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rubikaLinkCode));
        const codeHash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
        const { error: linkError } = await db.from("rubika_order_link_codes").insert({
          order_id: data.order_id,
          code_hash: codeHash,
          expires_at: new Date(Date.now() + 20 * 60 * 1000).toISOString()
        });
        if (!linkError) {
          rubikaLink = "https://rubika.ir/" + rubikaBotUsername + "?start=" + rubikaLinkCode;
        } else {
          console.error("Rubika order link creation failed", linkError.message);
          rubikaLinkCode = null;
        }
      } catch (linkError) {
        console.error("Rubika order link creation failed", linkError instanceof Error ? linkError.message : "unknown");
        rubikaLinkCode = null;
      }
    }

    return new Response(JSON.stringify({
      ...data,
      rubika_notified: rubikaNotified,
      rubika_link: rubikaLink,
      rubika_link_code: rubikaLinkCode
    }), { status: 200, headers: corsHeaders });
  } catch (_error) {
    return new Response(JSON.stringify({ error: "در پردازش سفارش خطایی رخ داد. لطفاً دوباره تلاش کنید." }), { status: 400, headers: corsHeaders });
  }
});
