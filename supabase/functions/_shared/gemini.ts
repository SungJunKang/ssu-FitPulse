// supabase/functions/_shared/gemini.ts

export const GEMINI_MODEL =
  (Deno.env.get("GEMINI_MODEL") ?? "gemini-2.5-flash").trim() ||
  "gemini-2.5-flash";

const DEFAULT_FALLBACK_MODELS = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

const REQUEST_TIMEOUT_MS = 28_000;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export type GeminiPart =
  | { text: string }
  | { functionCall: { name: string; args?: Record<string, unknown> } }
  | { functionResponse: { name: string; response: Record<string, unknown> } };

export type GeminiContent = { role: "user" | "model"; parts: GeminiPart[] };

export interface GeminiUsage {
  promptTokens: number;
  outputTokens: number;
  totalTokens: number;
}

export interface FallbackInfo {
  from: string;
  to: string;
  status: number;
}

/**
 * 주 모델(GEMINI_MODEL) + 환경변수(GEMINI_FALLBACK_MODELS) + 기본 예비 모델을
 * 중복 없이 순서대로 조합한 Fallback 체인을 반환합니다.
 */
export function getModelChain(): string[] {
  const customFallbacks = (Deno.env.get("GEMINI_FALLBACK_MODELS") ?? "")
    .split(",")
    .map((m) => m.trim())
    .filter(Boolean);

  const candidates = [
    GEMINI_MODEL,
    ...customFallbacks,
    ...DEFAULT_FALLBACK_MODELS,
  ];

  const seen = new Set<string>();
  const chain: string[] = [];
  for (const m of candidates) {
    if (!seen.has(m)) {
      seen.add(m);
      chain.push(m);
    }
  }
  return chain;
}

function isRetryableOrFallbackStatus(status: number): boolean {
  // 429: 한도 초과, 500/502/503/504: 일시 장애, 404: 해당 키/티어에서 미지원 모델명
  return status === 429 || status === 404 || status >= 500;
}

async function fetchGeminiWithFallback({
  body,
  onFallback,
}: {
  body: Record<string, unknown>;
  onFallback?: (info: FallbackInfo) => void;
}): Promise<{ json: Record<string, unknown>; model: string; fallbackUsed: boolean }> {
  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY 시크릿이 설정되지 않았습니다.");
  }

  const chain = getModelChain();
  const unavailableModels = new Set<string>();
  let lastErrorMsg = "Gemini API 요청에 실패했습니다.";
  let lastStatus = 0;

  // 최대 2라운드: 1라운드는 지체 없이 예비 모델로 즉시 전환, 모두 429/5xx일 때만 짧게 대기 후 2라운드 재시도
  for (let round = 0; round < 2; round++) {
    if (round > 0) {
      await sleep(1200);
    }

    for (let i = 0; i < chain.length; i++) {
      const model = chain[i];
      if (unavailableModels.has(model)) continue;

      const url =
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${apiKey}`;

      let res: Response;
      try {
        res = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
        });
      } catch (err) {
        lastStatus = 504;
        lastErrorMsg =
          err instanceof Error
            ? `Gemini 요청 시간 초과 또는 네트워크 오류 (${model}): ${err.message}`
            : `Gemini 네트워크 오류 (${model})`;
        console.warn(`[gemini fallback] ${lastErrorMsg}`);

        const nextModel = chain.slice(i + 1).find((m) => !unavailableModels.has(m));
        if (nextModel) {
          onFallback?.({ from: model, to: nextModel, status: 504 });
        }
        continue;
      }

      if (res.ok) {
        const json = (await res.json()) as Record<string, unknown>;
        return {
          json,
          model,
          fallbackUsed: model !== chain[0],
        };
      }

      const detail = (await res.text()).slice(0, 350);
      lastStatus = res.status;
      lastErrorMsg = `Gemini API 오류 (${model}, ${res.status}): ${detail}`;

      if (res.status === 404) {
        unavailableModels.add(model);
      }

      if (isRetryableOrFallbackStatus(res.status)) {
        console.warn(`[gemini fallback] ${model} failed (${res.status}), switching model...`);
        const nextModel = chain.slice(i + 1).find((m) => !unavailableModels.has(m));
        if (nextModel) {
          onFallback?.({ from: model, to: nextModel, status: res.status });
        }
        continue;
      }

      // 400/401/403 등 요청·키 자체 오류는 즉시 실패 반환
      throw new Error(lastErrorMsg);
    }
  }

  if (lastStatus === 429) {
    throw new Error(
      "AI 사용량 한도(429)가 일시적으로 초과되었습니다. 1분 후 다시 시도해 주세요.",
    );
  }
  throw new Error(lastErrorMsg);
}

function extractUsage(json: Record<string, unknown>): GeminiUsage {
  const meta = (json.usageMetadata ?? {}) as Record<string, number>;
  return {
    promptTokens: meta.promptTokenCount ?? 0,
    outputTokens: meta.candidatesTokenCount ?? 0,
    totalTokens: meta.totalTokenCount ?? 0,
  };
}

function stripJsonCodeFence(raw: string): string {
  const trimmed = raw.trim();
  const match = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return match ? match[1].trim() : trimmed;
}

/**
 * recommend-agent용 구조화 JSON 호출 (자동 429/장애 Fallback 포함)
 */
export async function callGeminiJson<T = Record<string, unknown>>({
  systemPrompt,
  userPrompt,
  responseSchema,
  temperature = 0.2,
  maxOutputTokens = 4096,
}: {
  systemPrompt: string;
  userPrompt: string;
  responseSchema: Record<string, unknown>;
  temperature?: number;
  maxOutputTokens?: number;
}): Promise<{ data: T; model: string; fallbackUsed: boolean; usage: GeminiUsage }> {
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: "user", parts: [{ text: userPrompt }] }],
    generationConfig: {
      temperature,
      maxOutputTokens,
      responseMimeType: "application/json",
      responseSchema,
    },
  };

  const { json, model, fallbackUsed } = await fetchGeminiWithFallback({ body });
  const candidates = (json.candidates ?? []) as Array<{
    content?: { parts?: Array<{ text?: string }> };
  }>;
  const rawText = (candidates[0]?.content?.parts ?? [])
    .map((p) => p.text ?? "")
    .join("")
    .trim();

  if (!rawText) {
    throw new Error("AI가 빈 응답을 반환했습니다. 다시 시도해 주세요.");
  }

  try {
    const data = JSON.parse(stripJsonCodeFence(rawText)) as T;
    return {
      data,
      model,
      fallbackUsed,
      usage: extractUsage(json),
    };
  } catch {
    throw new Error("AI 응답 JSON 파싱에 실패했습니다. 다시 시도해 주세요.");
  }
}

/**
 * coach-agent용 Function Calling 호출 (자동 429/장애 Fallback 포함)
 */
export async function callGeminiWithTools({
  systemPrompt,
  contents,
  toolDeclarations,
  allowTools,
  temperature = 0.2,
  maxOutputTokens = 1536,
  onFallback,
}: {
  systemPrompt: string;
  contents: GeminiContent[];
  toolDeclarations: Array<Record<string, unknown>>;
  allowTools: boolean;
  temperature?: number;
  maxOutputTokens?: number;
  onFallback?: (info: FallbackInfo) => void;
}): Promise<{
  parts: GeminiPart[];
  promptTokens: number;
  model: string;
  fallbackUsed: boolean;
}> {
  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents,
    tools: [{ functionDeclarations: toolDeclarations }],
    toolConfig: {
      functionCallingConfig: { mode: allowTools ? "AUTO" : "NONE" },
    },
    generationConfig: {
      temperature,
      maxOutputTokens,
    },
  };

  const { json, model, fallbackUsed } = await fetchGeminiWithFallback({
    body,
    onFallback,
  });

  const candidates = (json.candidates ?? []) as Array<{
    content?: { parts?: GeminiPart[] };
  }>;
  const parts: GeminiPart[] = candidates[0]?.content?.parts ?? [];
  const usage = extractUsage(json);

  return {
    parts,
    promptTokens: usage.promptTokens,
    model,
    fallbackUsed,
  };
}
