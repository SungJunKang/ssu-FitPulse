// supabase/functions/_shared/supabase-db.ts
const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

export function extractUserId(user: Record<string, unknown>): string {
  const uid = user._id ?? user.id ?? user.email;
  if (!uid) throw new Error("사용자 식별자를 확인할 수 없습니다.");
  return String(uid);
}

export async function dbRequest<T = unknown>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    prefer?: string;
  } = {},
): Promise<T> {
  if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
    throw new Error("Supabase DB 환경변수가 설정되지 않았습니다.");
  }

  const headers: Record<string, string> = {
    apikey: SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
  };
  if (options.prefer) headers["Prefer"] = options.prefer;

  const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });

  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    throw new Error(`DB 요청 실패 (${res.status}): ${detail}`);
  }
  if (res.status === 204) return null as T;
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}