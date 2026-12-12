import { createServer } from "node:http";
import { isIP } from "node:net";
import { timingSafeEqual } from "node:crypto";

const SUPABASE_ORIGIN = "https://fgfeiilkzoajguabzuex.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_pJ4jaKNQJA35B1kYmrtxWw_zPSuMMRB";
const ALLOWED_ORIGINS = new Set([
  "https://ramtak.ir",
  "https://www.ramtak.ir",
  "https://raminjavaherkaleybar.github.io"
]);
const ALLOWED_PREFIXES = ["/auth/v1/", "/rest/v1/", "/storage/v1/", "/functions/v1/"];
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const REQUEST_HEADERS = [
  "accept", "apikey", "authorization", "cache-control", "content-type",
  "content-profile", "accept-profile", "prefer", "range", "if-none-match",
  "if-modified-since", "x-client-info", "x-upsert", "x-supabase-api-version"
];
const RESPONSE_HEADERS = [
  "accept-ranges", "cache-control", "content-disposition", "content-range",
  "content-type", "etag", "last-modified", "preference-applied"
];
const rate = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 120;
const MAX_BODY_BYTES = 12 * 1024 * 1024;
const RUBIKA_PROXY_SECRET = process.env.RAMTECH_RUBIKA_PROXY_SECRET || "";
const RUBIKA_METHODS = new Set(["getFile", "getUpdates", "requestSendFile", "sendFile", "sendMessage", "updateBotEndpoints"]);

function send(res, status, payload, cors = {}) {
  const headers = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    ...cors
  };
  res.writeHead(status, headers);
  res.end(JSON.stringify(payload));
}

function corsHeaders(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": REQUEST_HEADERS.join(", "),
    "access-control-max-age": "86400",
    "access-control-expose-headers": "content-range,content-disposition,etag,preference-applied",
    "vary": "Origin"
  };
}

function getClientIp(req) {
  // Render documents CF-Connecting-IP as the client IP set by its Cloudflare edge.
  // Validate it and never trust a caller-supplied X-Forwarded-For value.
  const edgeIp = String(req.headers["cf-connecting-ip"] || "").trim();
  if (isIP(edgeIp)) return edgeIp;
  const socketIp = String(req.socket.remoteAddress || "").trim();
  return isIP(socketIp) ? socketIp : "unknown";
}

function allowedPath(pathname) {
  return ALLOWED_PREFIXES.some(prefix => pathname.startsWith(prefix));
}

function rateLimit(ip) {
  const now = Date.now();
  let item = rate.get(ip);
  if (!item || now - item.start >= WINDOW_MS) item = { start: now, count: 0 };
  item.count += 1;
  rate.set(ip, item);
  if (rate.size > 2000) {
    for (const [key, value] of rate) if (now - value.start >= WINDOW_MS) rate.delete(key);
  }
  return item.count <= MAX_REQUESTS;
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body too large"), { status: 413 });
    chunks.push(chunk);
  }
  return size ? Buffer.concat(chunks) : undefined;
}

const server = createServer(async (req, res) => {
  const requestUrl = new URL(req.url || "/", "http://localhost");
  if (requestUrl.pathname === "/health" && req.method === "GET") {
    return send(res, 200, { ok: true, service: "ramtech-supabase-gateway" });
  }

  // Private server-to-server Rubika API relay. Never expose this route to browsers.
  if (requestUrl.pathname.startsWith("/rubika-proxy/")) {
    if (req.method !== "POST" || req.headers.origin) {
      return send(res, req.method === "POST" ? 403 : 405, { error: "Not allowed" });
    }
    if (!RUBIKA_PROXY_SECRET) return send(res, 503, { error: "Rubika relay is not configured" });
    const suppliedSecret = Buffer.from(String(req.headers["x-ramtech-rubika-proxy-secret"] || ""));
    const expectedSecret = Buffer.from(RUBIKA_PROXY_SECRET);
    if (suppliedSecret.length !== expectedSecret.length || !timingSafeEqual(suppliedSecret, expectedSecret)) {
      return send(res, 401, { error: "Unauthorized" });
    }
    const method = requestUrl.pathname.slice("/rubika-proxy/".length);
    if (!RUBIKA_METHODS.has(method) || method.includes("/")) {
      return send(res, 404, { error: "Rubika method not allowed" });
    }
    const ip = getClientIp(req);
    if (!rateLimit(ip)) return send(res, 429, { error: "Too many requests; retry shortly" });
    try {
      const rawBody = await readBody(req);
      const input = JSON.parse(rawBody?.toString("utf8") || "{}");
      const token = typeof input.token === "string" ? input.token : "";
      const payload = input.payload && typeof input.payload === "object" && !Array.isArray(input.payload) ? input.payload : null;
      if (!token || token.length > 512 || !payload) return send(res, 400, { error: "Invalid relay request" });
      const upstream = await fetch("https://botapi.rubika.ir/v3/" + encodeURIComponent(token) + "/" + method, {
        method: "POST",
        headers: { "content-type": "application/json", "accept": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(30_000)
      });
      const responseText = await upstream.text();
      res.writeHead(upstream.status, {
        "content-type": upstream.headers.get("content-type") || "application/json; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff"
      });
      res.end(responseText);
      console.info("rubika_relay", method, upstream.status);
      return;
    } catch (error) {
      console.error("rubika_relay_error", method, error?.message || String(error), "cause:", error?.cause?.code || error?.cause?.message || "none", "name:", error?.name || "unknown");
      return send(res, error.status || 502, { error: "Rubika upstream connection failed" });
    }
  }

  // Serve the pinned Supabase browser SDK through this gateway.
  // Browsers no longer need direct access to public CDN hosts.
  if (requestUrl.pathname === "/vendor/supabase-js-2.86.0.js") {
    const origin = req.headers.origin || "";
    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      console.warn("gateway_origin_denied", req.method, requestUrl.pathname, JSON.stringify(origin));
      return send(res, 403, { error: "Origin is not allowed" });
    }
    if (!["GET", "HEAD"].includes(req.method)) {
      return send(res, 405, { error: "Method not allowed" });
    }
    const ip = getClientIp(req);
    if (!rateLimit(ip)) return send(res, 429, { error: "Too many requests; retry shortly" });
    try {
      const mirrors = [
        "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.86.0/dist/umd/supabase.js",
        "https://unpkg.com/@supabase/supabase-js@2.86.0/dist/umd/supabase.js"
      ];
      let upstream;
      let lastError;
      for (const mirror of mirrors) {
        try {
          upstream = await fetch(mirror, {
            method: req.method,
            headers: { "user-agent": "RAM-TECH-Gateway/1.0", "accept": "application/javascript,*/*;q=0.8" },
            signal: AbortSignal.timeout(30_000)
          });
          if (upstream.ok) break;
          lastError = new Error("SDK mirror returned HTTP " + upstream.status);
          upstream = undefined;
        } catch (error) {
          lastError = error;
          upstream = undefined;
        }
      }
      if (!upstream) throw lastError || new Error("SDK mirrors unavailable");
      const headers = {
        "content-type": upstream.headers.get("content-type") || "application/javascript; charset=utf-8",
        "cache-control": "public, max-age=86400, stale-while-revalidate=604800",
        "x-content-type-options": "nosniff"
      };
      const body = req.method === "HEAD" ? undefined : Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, headers);
      res.end(body);
      console.info("gateway_sdk", req.method, "served", body?.length || 0);
      return;
    } catch (error) {
      console.error("gateway_sdk_error", error?.message || String(error));
      return send(res, 502, { error: "Admin browser library is temporarily unavailable" });
    }
  }

  const origin = req.headers.origin || "";
  // Browsers commonly omit Origin on same-origin image navigations. Permit
  // only tokenized, read-only signed receipt downloads in that case.
  const signedReceiptRead =
    req.method === "GET" &&
    requestUrl.pathname.startsWith("/storage/v1/object/sign/payment-receipts/") &&
    Boolean(requestUrl.searchParams.get("token"));
  if (!ALLOWED_ORIGINS.has(origin) && !(origin === "" && signedReceiptRead)) {
    console.warn("gateway_origin_denied", req.method, requestUrl.pathname, JSON.stringify(origin));
    return send(res, 403, { error: "Origin is not allowed" });
  }
  const cors = origin ? corsHeaders(origin) : {};

  if (req.method === "OPTIONS") {
    res.writeHead(204, cors);
    return res.end();
  }
  if (!ALLOWED_METHODS.has(req.method)) {
    return send(res, 405, { error: "Method not allowed" }, cors);
  }
  if (!allowedPath(requestUrl.pathname)) {
    return send(res, 404, { error: "Endpoint not found" }, cors);
  }
  if (!signedReceiptRead && req.headers.apikey !== PUBLISHABLE_KEY) {
    return send(res, 401, { error: "A valid public API key is required" }, cors);
  }

  const ip = getClientIp(req);
  if (!rateLimit(ip)) return send(res, 429, { error: "Too many requests; retry shortly" }, cors);

  try {
    const body = ["GET", "HEAD"].includes(req.method) ? undefined : await readBody(req);
    const target = new URL(requestUrl.pathname + requestUrl.search, SUPABASE_ORIGIN);
    const headers = new Headers();
    for (const name of REQUEST_HEADERS) {
      const value = req.headers[name];
      if (value) headers.set(name, Array.isArray(value) ? value.join(", ") : value);
    }
    // Inject the validated edge IP server-side for Supabase RPC rate limits.
    // This header is deliberately not exposed in the browser CORS allow-list.
    headers.set("x-forwarded-for", ip);

    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body,
      redirect: "manual",
      signal: AbortSignal.timeout(45_000)
    });

    const responseHeaders = { ...cors, "cache-control": "no-store", "x-content-type-options": "nosniff" };
    for (const name of RESPONSE_HEADERS) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders[name] = value;
    }
    const responseBody = ["HEAD", "204", "304"].includes(req.method) || upstream.status === 204 || upstream.status === 304
      ? undefined
      : Buffer.from(await upstream.arrayBuffer());
    res.writeHead(upstream.status, responseHeaders);
    res.end(responseBody);
    console.info("gateway", req.method, requestUrl.pathname, upstream.status);
  } catch (error) {
    console.error("gateway_error", req.method, requestUrl.pathname, error?.message || String(error));
    send(res, error.status || 502, {
      error: error.status === 413 ? "Request body is too large" : "Upstream connection failed",
      message: error.status === 413 ? undefined : "Please retry in a moment."
    }, cors);
  }
});

const port = Number(process.env.PORT || 10000);
server.listen(port, "0.0.0.0", () => console.info("RAM TECH API gateway listening on", port));
