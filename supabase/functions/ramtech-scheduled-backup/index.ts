import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.86.0";

const TABLES = ["categories","products","product_questions","customers","ramtech_referrals","wholesale_inquiries","cart_reminder_optins","store_suppliers","store_purchases","marketing_campaigns","orders","order_items","order_returns","inventory_movements","store_purchase_items","store_supplier_payments","store_expenses","store_settings","store_cash_opening_balances","store_cash_transactions","product_analytics_events","abandoned_carts","support_tickets","marketing_campaign_redemptions","admin_audit_log","customer_loyalty","loyalty_ledger","loyalty_coupons","loyalty_adjustments","product_bundles","product_bundle_items","product_complements","product_reviews","product_restock_requests","product_alert_requests","product_alert_notification_events","product_compatibility","store_reservations","gift_card_requests"];
const BUCKET = "ramtech-backups";
const MAX_ROWS_PER_TABLE = 10000;
const MAX_TOTAL_ROWS = 30000;
const PAGE_SIZE = 500;

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ success: false, message: "Method not allowed" }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return json({ success: false, message: "Server configuration missing" }, 500);

  const db = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const supplied = req.headers.get("x-ramtech-backup-secret") || "";
    const { data: authorized, error: authError } = await db.rpc("ramtech_verify_backup_secret", { p_secret: supplied });
    if (authError || authorized !== true) return json({ success: false, message: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    if (body?.action !== "backup") return json({ success: false, message: "Unsupported action" }, 400);

    const payload: Record<string, unknown> = {
      backup_type: "ramtech_store_data",
      schema_version: 4,
      created_at: new Date().toISOString(),
      row_counts: {},
      tables: {}
    };
    const counts: Record<string, number> = {};
    let total = 0;

    for (const table of TABLES) {
      let offset = 0;
      const rows: unknown[] = [];
      while (true) {
        const { data, error } = await db.from(table).select("*").range(offset, offset + PAGE_SIZE - 1);
        if (error) throw new Error(table + ": " + error.message);
        const batch = data || [];
        rows.push(...batch);
        total += batch.length;
        if (rows.length > MAX_ROWS_PER_TABLE || total > MAX_TOTAL_ROWS) {
          throw new Error("Backup row limit exceeded at " + table);
        }
        if (batch.length < PAGE_SIZE) break;
        offset += batch.length;
      }
      counts[table] = rows.length;
      (payload.tables as Record<string, unknown[]>)[table] = rows;
    }
    payload.row_counts = counts;

    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const path = "daily/ramtech-backup-" + stamp + ".json";
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    if (bytes.byteLength > 50 * 1024 * 1024) throw new Error("Backup exceeds private storage file-size limit");
    const { error: uploadError } = await db.storage.from(BUCKET).upload(path, new Blob([bytes], { type: "application/json" }), {
      contentType: "application/json",
      upsert: false
    });
    if (uploadError) throw uploadError;

    // Read the stored object back and validate its structure and per-table counts before marking the run successful.
    const { data: storedBackup, error: verifyError } = await db.storage.from(BUCKET).download(path);
    if (verifyError || !storedBackup) throw new Error("Stored backup verification failed: " + (verifyError?.message || "download returned no file"));
    const verifiedPayload = JSON.parse(await storedBackup.text());
    const verifiedTables = verifiedPayload?.tables;
    if (verifiedPayload?.backup_type !== "ramtech_store_data" || !verifiedTables || Object.keys(verifiedTables).length !== TABLES.length) {
      throw new Error("Stored backup verification failed: invalid backup structure");
    }
    for (const table of TABLES) {
      if (!Array.isArray(verifiedTables[table]) || verifiedTables[table].length !== counts[table] ||
          Number(verifiedPayload.row_counts?.[table]) !== counts[table]) {
        throw new Error("Stored backup verification failed for table " + table);
      }
    }

    const { error: logError } = await db.from("ramtech_backup_runs").insert({
      file_path: path, row_counts: counts, total_rows: total, status: "success", error: null
    });
    if (logError) throw logError;

    // Keep the 30 newest daily archives in the private bucket.
    const { data: objects, error: listError } = await db.storage.from(BUCKET).list("daily", {
      limit: 1000, sortBy: { column: "created_at", order: "desc" }
    });
    if (!listError && objects && objects.length > 30) {
      const stale = objects.slice(30).map((x: { name: string }) => "daily/" + x.name);
      if (stale.length) {
        const { error: removeError } = await db.storage.from(BUCKET).remove(stale);
        if (removeError) console.error("RAMTECH_BACKUP_RETENTION_WARNING", removeError.message);
        else await db.from("ramtech_backup_runs").delete().in("file_path", stale);
      }
    }
    await db.from("ramtech_backup_runs").delete().lt("created_at", new Date(Date.now() - 45 * 86400000).toISOString());

    console.log("RAMTECH_SCHEDULED_BACKUP_OK", JSON.stringify({ path, total_rows: total, row_counts: counts }));
    return json({ success: true, file_path: path, total_rows: total, row_counts: counts });
  } catch (error) {
    const message = (error instanceof Error ? error.message : String(error)).slice(0, 1000);
    console.error("RAMTECH_SCHEDULED_BACKUP_FAILED", message);
    try { await db.from("ramtech_backup_runs").insert({ status: "failed", error: message, total_rows: 0, row_counts: {} }); } catch {}
    return json({ success: false, message: "Scheduled backup failed", detail: message }, 500);
  }
});

function json(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
