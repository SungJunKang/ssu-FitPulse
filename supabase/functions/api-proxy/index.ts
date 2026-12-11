// supabase/functions/api-proxy/index.ts
import { HEALTH_API_BASE } from "../_shared/health-api.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

const ALLOWED_PREFIXES = [
  "/health",
  "/auth/",
  "/users/",
  "/inbody",
  "/recommendations/",
  "/chat/",
];

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const url = new URL(req.url);
  const marker = "/api-proxy";
  const idx = url.pathname.indexOf(marker);
  const subPath = idx >= 0 ? url.pathname.slice(idx + marker.length) : "";

  if (!subPath || !ALLOWED_PREFIXES.some((p) => subPath.startsWith(p))) {
    return new Response(
      JSON.stringify({ message: "허용되지 않은 API 경로입니다." }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  const targetUrl = `${HEALTH_API_BASE}${subPath}${url.search}`;
  const forwardHeaders = new Headers();

  const auth = req.headers.get("Authorization");
  if (auth) forwardHeaders.set("Authorization", auth);

  const contentType = req.headers.get("Content-Type");
  if (contentType) forwardHeaders.set("Content-Type", contentType);

  try {
    const upstreamRes = await fetch(targetUrl, {
      method: req.method,
      headers: forwardHeaders,
      body:
        req.method !== "GET" && req.method !== "HEAD" ? req.body : undefined,
    });

    const respHeaders = new Headers(corsHeaders);
    const respType = upstreamRes.headers.get("Content-Type");
    if (respType) respHeaders.set("Content-Type", respType);

    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      headers: respHeaders,
    });
  } catch (err) {
    return new Response(
      JSON.stringify({
        message:
          err instanceof Error
            ? `백엔드 서버 연결 실패: ${err.message}`
            : "백엔드 서버 연결에 실패했습니다.",
      }),
      {
        status: 502,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});