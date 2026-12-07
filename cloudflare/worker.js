// RAM TECH API proxy deployment refresh: keep storefront and API release in sync.
const SUPABASE_ORIGIN = "https://fgfeiilkzoajguabzuex.supabase.co";
const PUBLISHABLE_KEY = "sb_publishable_pJ4jaKNQJA35B1kYmrtxWw_zPSuMMRB";
const ALLOWED_ORIGINS = new Set([
  "https://ramtak.ir",
  "https://www.ramtak.ir",
  "https://raminjavaherkaleybar.github.io"
]);
const ALLOWED_PREFIXES = ["/auth/v1/", "/rest/v1/", "/storage/v1/", "/functions/v1/"];
const ALLOWED_METHODS = new Set(["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"]);
const ALLOWED_REQUEST_HEADERS = [
  "accept", "apikey", "authorization", "cache-control", "content-type",
  "content-profile", "accept-profile", "prefer", "range", "if-none-match",
  "if-modified-since", "x-client-info", "x-upsert", "x-supabase-api-version"
];
const EXPOSE_HEADERS = "content-range,content-disposition,etag,preference-applied";
const rate = new Map();
const WINDOW_MS = 60_000;
const MAX_REQUESTS = 120;

function json(status, data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...headers }
  });
}
function isAllowedPath(path) {
  return ALLOWED_PREFIXES.some(prefix => path.startsWith(prefix));
}
function cors(origin) {
  return {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET,HEAD,POST,PUT,PATCH,DELETE,OPTIONS",
    "access-control-allow-headers": ALLOWED_REQUEST_HEADERS.join(", "),
    "access-control-expose-headers": EXPOSE_HEADERS,
    "access-control-max-age": "86400",
    "vary": "Origin"
  };
}
function rateLimited(ip) {
  const now = Date.now();
  let item = rate.get(ip);
  if (!item || now - item.start >= WINDOW_MS) item = { start: now, count: 0 };
  item.count++;
  rate.set(ip, item);
  if (rate.size > 2000) {
    for (const [key, value] of rate) if (now - value.start >= WINDOW_MS) rate.delete(key);
  }
  return item.count > MAX_REQUESTS;
}

export default {
  async fetch(request) {
    const url = new URL(request.url);
    if (url.pathname === "/health" && request.method === "GET") {
      return json(200, { ok: true, service: "ramtech-supabase-edge-proxy" });
    }

    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.has(origin)) return json(403, { error: "Origin is not allowed" });
    const corsHeaders = cors(origin);

    if (!isAllowedPath(url.pathname)) {
      return json(404, { error: "Endpoint not found" }, corsHeaders);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders });
    }
    if (!ALLOWED_METHODS.has(request.method)) {
      return json(405, { error: "Method not allowed" }, corsHeaders);
    }
    if (request.headers.get("apikey") !== PUBLISHABLE_KEY) {
      return json(401, { error: "A valid public API key is required" }, corsHeaders);
    }

    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    if (rateLimited(ip)) return json(429, { error: "Too many requests; retry shortly" }, corsHeaders);

    try {
      const target = new URL(url.pathname + url.search, SUPABASE_ORIGIN);
      const headers = new Headers(request.headers);
      headers.delete("host");
      headers.delete("content-length");
      headers.delete("connection");
      const upstream = await fetch(target, {
        method: request.method,
        headers,
        body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body,
        redirect: "manual"
      });
      const responseHeaders = new Headers(upstream.headers);
      for (const [name, value] of Object.entries(corsHeaders)) responseHeaders.set(name, value);
      responseHeaders.set("cache-control", "no-store");
      responseHeaders.set("x-content-type-options", "nosniff");
      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers: responseHeaders
      });
    } catch (error) {
      return json(502, {
        error: "Upstream connection failed",
        message: "Please retry in a moment."
      }, corsHeaders);
    }
  }
};
