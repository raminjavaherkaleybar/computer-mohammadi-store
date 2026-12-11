import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.0";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
});
const normalizePhone = (value: string) => value.replace(/[^\d]/g, "").slice(-10);

async function sendRubika(token: string, chatId: string, text: string): Promise<boolean> {
  const response = await fetch("https://botapi.rubika.ir/v3/" + token + "/sendMessage", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ chat_id: chatId, text }),
    signal: AbortSignal.timeout(8000)
  });
  const result = await response.json().catch(() => ({}));
  return response.ok && result?.status === "OK";
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const suppliedSecret = req.headers.get("x-ramtech-product-alert-secret") || "";
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const botToken = Deno.env.get("RAMTECH_RUBIKA_BOT_TOKEN");
  if (!url || !serviceKey) return json({ error: "Service configuration missing" }, 503);

  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  const { data: validSecret, error: secretError } = await db.rpc("verify_ramtech_product_alert_worker_secret", { p_secret: suppliedSecret });
  if (secretError || validSecret !== true) return json({ error: "Unauthorized worker" }, 401);
  if (!botToken) return json({ error: "RAMTECH_RUBIKA_BOT_TOKEN is not configured" }, 503);

  const { data: events, error } = await db.from("product_alert_notification_events")
    .select("id,alert_request_id,event_type,product_name,product_price,stock_quantity,attempts,created_at")
    .in("status", ["queued", "waiting_link"])
    .order("created_at", { ascending: true })
    .limit(80);
  if (error) return json({ error: "Could not load notification queue" }, 500);

  let sent = 0, waiting = 0, failed = 0;
  for (const event of events || []) {
    try {
      if (Date.now() - new Date(event.created_at).getTime() > 30 * 86400000) {
        await db.from("product_alert_notification_events").update({
          status: "failed", last_error: "notification_expired", processed_at: new Date().toISOString()
        }).eq("id", event.id);
        failed++;
        continue;
      }

      const { data: request, error: requestError } = await db.from("product_alert_requests")
        .select("id,customer_name,phone,is_active,notify_via_rubika")
        .eq("id", event.alert_request_id).maybeSingle();
      if (requestError) throw requestError;
      if (!request || !request.is_active || !request.notify_via_rubika) {
        await db.from("product_alert_notification_events").update({
          status: "failed", last_error: "alert_request_inactive_or_consent_missing", processed_at: new Date().toISOString()
        }).eq("id", event.id);
        failed++;
        continue;
      }

      const last10 = normalizePhone(String(request.phone || ""));
      const { data: customers, error: customerError } = await db.from("customers")
        .select("rubika_chat_id,phone")
        .not("rubika_chat_id", "is", null)
        .ilike("phone", "%" + last10)
        .limit(5);
      if (customerError) throw customerError;
      const customer = (customers || []).find((c: {phone:string;rubika_chat_id:string}) =>
        normalizePhone(String(c.phone || "")) === last10 && String(c.rubika_chat_id || "").trim()
      );
      if (!customer) {
        await db.from("product_alert_notification_events").update({
          status: "waiting_link", attempts: Number(event.attempts || 0) + 1,
          last_error: "customer_has_not_linked_ramtech_rubika"
        }).eq("id", event.id);
        waiting++;
        continue;
      }

      const message = event.event_type === "restock"
        ? ["🛍️ خبر خوب از RAM TECH", "کالای «" + event.product_name + "» دوباره موجود شد.", "قیمت فعلی: " + Number(event.product_price).toLocaleString("fa-IR") + " تومان", "برای سفارش به فروشگاه رام‌تک مراجعه کنید: https://ramtak.ir"].join("\n")
        : ["🔔 هشدار قیمت RAM TECH", "قیمت کالای «" + event.product_name + "» به مبلغ موردنظر شما رسید.", "قیمت فعلی: " + Number(event.product_price).toLocaleString("fa-IR") + " تومان", "برای سفارش به فروشگاه رام‌تک مراجعه کنید: https://ramtak.ir"].join("\n");

      const ok = await sendRubika(botToken, String(customer.rubika_chat_id), message);
      if (!ok) throw new Error("rubika_api_rejected_message");
      const now = new Date().toISOString();
      const { error: updateError } = await db.from("product_alert_notification_events").update({
        status: "sent", attempts: Number(event.attempts || 0) + 1, processed_at: now, last_error: null
      }).eq("id", event.id);
      if (updateError) throw updateError;
      await db.from("product_alert_requests").update({ is_active: false }).eq("id", request.id);
      sent++;
    } catch (e) {
      await db.from("product_alert_notification_events").update({
        status: "queued", attempts: Number(event.attempts || 0) + 1,
        last_error: String(e instanceof Error ? e.message : e).slice(0, 300)
      }).eq("id", event.id);
      failed++;
    }
  }

  return json({ ok: true, checked: events?.length || 0, sent, waiting_for_rubika_link: waiting, failed });
});
