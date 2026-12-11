import type { ChatMessage, RecType, SavedRecommendation } from '../types/fitpulse';

const FUNCTIONS_BASE = (import.meta.env.VITE_SUPABASE_FUNCTIONS_URL || '').replace(/\/+$/, '');

if (!FUNCTIONS_BASE) {
  console.error(
    '[FitPulse] VITE_SUPABASE_FUNCTIONS_URL 환경변수가 설정되지 않았습니다. frontend/.env 또는 Vercel Environment Variables를 확인해 주세요.',
  );
}

export const API_BASE = `${FUNCTIONS_BASE}/api-proxy`;
export const AI_RECOMMEND_URL = `${FUNCTIONS_BASE}/recommend-agent`;
export const AI_COACH_URL = `${FUNCTIONS_BASE}/coach-agent`;

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

let unauthorizedHandler: (() => void) | null = null;
export function setUnauthorizedHandler(fn: () => void) {
  unauthorizedHandler = fn;
}

export function getStoredToken(): string | null {
  return localStorage.getItem('fitpulse_token');
}

export async function apiRequest<T = unknown>(
  path: string,
  options: RequestInit & { isFormData?: boolean; skipAuth?: boolean } = {},
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };

  if (!options.isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }
  if (token && !options.skipAuth) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (res.status === 204) return null as T;

  let data: Record<string, unknown> | null = null;
  if ((res.headers.get('content-type') || '').includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    if (res.status === 401 && !options.skipAuth && unauthorizedHandler) {
      unauthorizedHandler();
    }
    throw new ApiError(
      res.status,
      (data?.message as string) || '요청을 처리하지 못했습니다. 잠시 후 다시 시도해 주세요.',
    );
  }

  return data as T;
}

export async function fetchInbodyImageUrl(id: string): Promise<string> {
  const token = getStoredToken();
  const res = await fetch(`${API_BASE}/inbody/${id}/image`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('이미지를 불러올 수 없습니다.');
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function fetchSavedRecommendations(): Promise<SavedRecommendation[]> {
  const token = getStoredToken();
  const res = await fetch(AI_RECOMMEND_URL, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) return [];
  return res.json();
}

export async function createRecommendation(payload: {
  type: RecType;
  inbodyRecordId?: string;
  options: Record<string, unknown>;
}): Promise<SavedRecommendation> {
  const token = getStoredToken();
  const res = await fetch(AI_RECOMMEND_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && unauthorizedHandler) unauthorizedHandler();
    throw new ApiError(res.status, data.message || '맞춤 플랜 생성에 실패했습니다.');
  }
  return data;
}

export async function deleteRecommendation(id: string): Promise<void> {
  const token = getStoredToken();
  const res = await fetch(`${AI_RECOMMEND_URL}?id=${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error('플랜 삭제 중 오류가 발생했습니다.');
}

export async function fetchCoachHistory(): Promise<ChatMessage[]> {
  const token = getStoredToken();
  const res = await fetch(AI_COACH_URL, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.messages) ? data.messages : [];
}

export async function clearCoachHistory(): Promise<void> {
  const token = getStoredToken();
  await fetch(AI_COACH_URL, {
    method: 'DELETE',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

const TOOL_LABELS: Record<string, string> = {
  get_user_profile: '프로필과 목표를 확인하는 중...',
  get_latest_inbody: '최근 인바디 체성분 수치를 분석하는 중...',
  get_inbody_trend: '체성분 변화 추이를 살펴보는 중...',
  get_nutrition_targets: '권장 칼로리와 탄·단·지 목표를 확인하는 중...',
  get_chat_memory: '등록된 부상·선호 메모를 확인하는 중...',
  save_memory_fact: '말씀하신 건강·선호 정보를 장기 기억에 저장하는 중...',
  remove_memory_fact: '변경된 건강 정보를 기억 목록에서 정리하는 중...',
};

export interface CoachMemoryUpdateEvent {
  facts: string[];
  addedFact?: string;
  removedFact?: string;
}

export async function streamCoachReply(
  messages: ChatMessage[],
  onStatus: (statusText: string) => void,
  onMemoryUpdated?: (event: CoachMemoryUpdateEvent) => void,
): Promise<string> {
  const token = getStoredToken();
  const res = await fetch(AI_COACH_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ messages: messages.slice(-10) }),
  });

  if (!res.ok || !res.body) {
    if (res.status === 401 && unauthorizedHandler) unauthorizedHandler();
    const errJson = await res.json().catch(() => ({}));
    throw new ApiError(res.status, errJson.message || '코치 응답을 불러오지 못했습니다.');
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let finalReply = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const payload = trimmed.slice(5).trim();
      if (payload === '[DONE]') continue;

      let evt: Record<string, unknown>;
      try {
        evt = JSON.parse(payload);
      } catch {
        continue;
      }

      if (evt.type === 'thought' && typeof evt.text === 'string') {
        onStatus(evt.text);
      } else if (evt.type === 'action' && typeof evt.tool === 'string') {
        onStatus(TOOL_LABELS[evt.tool] || '건강 데이터를 확인하는 중...');
      } else if (evt.type === 'memory_updated' && Array.isArray(evt.facts)) {
        onMemoryUpdated?.({
          facts: evt.facts.filter((f): f is string => typeof f === 'string'),
          addedFact: typeof evt.addedFact === 'string' ? evt.addedFact : undefined,
          removedFact: typeof evt.removedFact === 'string' ? evt.removedFact : undefined,
        });
      } else if (evt.type === 'observation') {
        onStatus('확인한 데이터를 바탕으로 답변을 정리하는 중...');
      } else if (evt.type === 'answer' && typeof evt.text === 'string') {
        finalReply = evt.text;
      } else if (evt.type === 'error') {
        throw new Error((evt.message as string) || '답변 생성 중 오류가 발생했습니다.');
      }
    }
  }

  return finalReply;
}
