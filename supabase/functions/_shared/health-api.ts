// supabase/functions/_shared/health-api.ts
const rawHealthApiBase = Deno.env.get("HEALTH_API_BASE")?.trim();
if (!rawHealthApiBase) {
  throw new Error("HEALTH_API_BASE 시크릿이 설정되지 않았습니다.");
}
export const HEALTH_API_BASE = rawHealthApiBase.replace(/\/+$/, "");

export class UpstreamAuthError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export async function fetchHealthApi(path: string, authHeader: string) {
  const res = await fetch(`${HEALTH_API_BASE}${path}`, {
    headers: {
      Authorization: authHeader,
      "Content-Type": "application/json",
    },
  });

  if (res.status === 401) {
    throw new UpstreamAuthError(401, "로그인이 만료되었거나 유효하지 않은 토큰입니다.");
  }
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new UpstreamAuthError(
      res.status,
      errBody.message ?? `기존 서버 조회 실패 (${path}, HTTP ${res.status})`,
    );
  }
  return res.json();
}

export async function fetchUserContext(
  authHeader: string,
  inbodyRecordId?: string,
) {
  // 1) 토큰 검증 겸 내 프로필 조회
  const user = await fetchHealthApi("/users/me", authHeader);

  // 2) 인바디(지정 ID 또는 최신 확정), 목표 칼로리, 추이, 챗봇 기억 병렬 조회
  const inbodyPath = inbodyRecordId
    ? `/inbody/${encodeURIComponent(inbodyRecordId)}`
    : "/inbody/latest";

  const [inbody, targets, trend, memory] = await Promise.all([
    fetchHealthApi(inbodyPath, authHeader).catch((e) => {
      if (e.status === 404) {
        throw new UpstreamAuthError(
          400,
          "확정(confirmed)된 인바디 기록이 없습니다. 먼저 인바디를 등록·확정해 주세요.",
        );
      }
      throw e;
    }),
    fetchHealthApi("/recommendations/targets", authHeader),
    fetchHealthApi("/inbody/trend", authHeader).catch(() => ({
      count: 0,
      series: [],
      changes: {},
    })),
    fetchHealthApi("/chat/memory", authHeader).catch(() => ({
      summary: "",
      facts: [],
    })),
  ]);

  return { user, inbody, targets, trend, memory };
}