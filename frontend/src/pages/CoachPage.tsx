import { useEffect, useRef, useState } from 'react';
import {
  apiRequest,
  clearCoachHistory,
  fetchCoachHistory,
  getStoredToken,
  streamCoachReply,
} from '../lib/api';
import { CoachMarkdown } from '../components/CoachMarkdown';
import type { ChatMemory, ChatMessage } from '../types/fitpulse';

interface Props {
  showToast: (msg: string, isError?: boolean) => void;
  isActive?: boolean;
  onBusyChange?: (busy: boolean) => void;
}

const QUICK_PROMPTS = [
  {
    label: '최근 인바디 분석',
    text: '최근 인바디 기준으로 내 체성분 상태와 집중해야 할 포인트를 알려줘',
  },
  {
    label: '저녁 식사 추천',
    text: '오늘 운동하고 저녁 식사는 단백질 위주로 어떻게 먹으면 좋을까?',
  },
  {
    label: '핵심 영양제 상담',
    text: '현재 내 목표와 건강 상태에 꼭 필요한 영양제 2가지만 추천해줘',
  },
];

// ============================================================================
// 컴포넌트 언마운트/리마운트에도 유지되는 모듈 레벨 AI 코치 세션 스토어
// ============================================================================
interface CoachSessionState {
  token: string | null;
  messages: ChatMessage[];
  loadingHistory: boolean;
  historyLoaded: boolean;
  busy: boolean;
  statusText: string | null;
  memorySummary: string;
  facts: string[];
  recentAutoSavedFacts: string[];
}

let session: CoachSessionState = {
  token: null,
  messages: [],
  loadingHistory: false,
  historyLoaded: false,
  busy: false,
  statusText: null,
  memorySummary: '',
  facts: [],
  recentAutoSavedFacts: [],
};

let activeViewCount = 0;
let historyPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emitSessionChange() {
  listeners.forEach((listener) => listener());
}

function getSnapshot(): CoachSessionState {
  return {
    ...session,
    messages: [...session.messages],
    facts: [...session.facts],
    recentAutoSavedFacts: [...session.recentAutoSavedFacts],
  };
}

function ensureSessionForCurrentToken() {
  const currentToken = getStoredToken();
  if (session.token !== currentToken) {
    session = {
      token: currentToken,
      messages: [],
      loadingHistory: Boolean(currentToken),
      historyLoaded: false,
      busy: false,
      statusText: null,
      memorySummary: '',
      facts: [],
      recentAutoSavedFacts: [],
    };
    historyPromise = null;
    emitSessionChange();
  }
  return currentToken;
}

function loadCoachDataOnce() {
  const tokenAtStart = ensureSessionForCurrentToken();
  if (!tokenAtStart) return;

  if (!session.historyLoaded && !session.busy && !historyPromise) {
    session = { ...session, loadingHistory: true };
    emitSessionChange();

    historyPromise = fetchCoachHistory()
      .then((msgs) => {
        if (session.token !== tokenAtStart) return;
        if (session.messages.length === 0 && !session.busy) {
          session = {
            ...session,
            messages: msgs,
            historyLoaded: true,
            loadingHistory: false,
          };
        } else {
          session = {
            ...session,
            historyLoaded: true,
            loadingHistory: false,
          };
        }
        emitSessionChange();
      })
      .catch(() => {
        if (session.token !== tokenAtStart) return;
        session = { ...session, loadingHistory: false };
        emitSessionChange();
      })
      .finally(() => {
        historyPromise = null;
      });
  }

  apiRequest<ChatMemory>('/chat/memory')
    .then((mem) => {
      if (session.token !== tokenAtStart) return;
      session = {
        ...session,
        memorySummary: mem.summary || '',
        facts: mem.facts || [],
      };
      emitSessionChange();
    })
    .catch(() => {});
}

async function runCoachQuestion(
  rawText: string,
  showToast: (msg: string, isError?: boolean) => void,
) {
  const tokenAtStart = ensureSessionForCurrentToken();
  const text = rawText.trim();
  if (!tokenAtStart || !text || session.busy) return;

  const nextMessages: ChatMessage[] = [...session.messages, { role: 'user', content: text }];
  session = {
    ...session,
    messages: nextMessages,
    loadingHistory: false,
    historyLoaded: true,
    busy: true,
    statusText: '질문을 분석하고 있습니다...',
  };
  emitSessionChange();

  try {
    const reply = await streamCoachReply(
      nextMessages,
      (st) => {
        if (session.token !== tokenAtStart) return;
        session = { ...session, statusText: st };
        emitSessionChange();
      },
      (memEvt) => {
        if (session.token !== tokenAtStart) return;
        const nextRecent = memEvt.addedFact
          ? Array.from(new Set([...session.recentAutoSavedFacts, memEvt.addedFact]))
          : session.recentAutoSavedFacts.filter((f) => memEvt.facts.includes(f));

        session = {
          ...session,
          facts: memEvt.facts,
          recentAutoSavedFacts: nextRecent,
        };
        emitSessionChange();

        if (memEvt.addedFact) {
          showToast(`AI 코치가 기억에 자동 저장했습니다: "${memEvt.addedFact}"`);
        } else if (memEvt.removedFact) {
          showToast(`AI 코치가 기억에서 정리했습니다: "${memEvt.removedFact}"`);
        }
      },
    );

    if (session.token !== tokenAtStart) return;

    if (reply) {
      session = {
        ...session,
        messages: [...session.messages, { role: 'assistant', content: reply }],
      };
      if (activeViewCount === 0) {
        showToast('AI 코치 답변이 완료되었습니다.');
      }
    }
  } catch (err) {
    if (session.token !== tokenAtStart) return;
    showToast(err instanceof Error ? err.message : '응답 생성에 실패했습니다.', true);
    session = {
      ...session,
      messages: [
        ...session.messages,
        {
          role: 'assistant',
          content:
            '죄송합니다. 일시적인 문제로 답변을 완료하지 못했습니다. 잠시 후 다시 질문해 주세요.',
        },
      ],
    };
  } finally {
    if (session.token === tokenAtStart) {
      session = {
        ...session,
        busy: false,
        statusText: null,
      };
      emitSessionChange();
    }
  }
}

export function CoachPage({ showToast, isActive = true, onBusyChange }: Props) {
  const [state, setState] = useState<CoachSessionState>(() => {
    ensureSessionForCurrentToken();
    return getSnapshot();
  });
  const [input, setInput] = useState('');
  const [newFact, setNewFact] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleUpdate = () => setState(getSnapshot());
    listeners.add(handleUpdate);
    loadCoachDataOnce();
    handleUpdate();
    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (isActive) {
      activeViewCount += 1;
      loadCoachDataOnce();
      return () => {
        activeViewCount = Math.max(0, activeViewCount - 1);
      };
    }
    return undefined;
  }, [isActive]);

  useEffect(() => {
    onBusyChange?.(state.busy);
  }, [state.busy, onBusyChange]);

  useEffect(() => {
    if (!isActive) return;
    const raf = window.requestAnimationFrame(() => {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    });
    return () => window.cancelAnimationFrame(raf);
  }, [isActive, state.messages.length, state.statusText, state.busy]);

  function handleSend(rawText: string) {
    const trimmed = rawText.trim();
    if (!trimmed || state.busy) return;
    setInput('');
    void runCoachQuestion(trimmed, showToast);
  }

  async function handleClear() {
    if (state.busy) return;
    if (
      state.messages.length > 0 &&
      !confirm('현재 대화 내역을 모두 지우고 새 대화를 시작할까요?')
    ) {
      return;
    }
    try {
      await clearCoachHistory();
    } catch {
      // ignore
    }
    session = {
      ...session,
      messages: [],
      historyLoaded: true,
      loadingHistory: false,
    };
    emitSessionChange();
    showToast('새 대화를 시작했습니다.');
  }

  async function handleAddFact() {
    const val = newFact.trim();
    if (!val) return;
    const updated = [...state.facts, val];
    try {
      await apiRequest('/chat/memory/facts', {
        method: 'PUT',
        body: JSON.stringify({ facts: updated }),
      });
      session = { ...session, facts: updated };
      emitSessionChange();
      setNewFact('');
      showToast('맞춤 메모가 추가되었습니다.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '메모 추가에 실패했습니다.', true);
    }
  }

  async function handleRemoveFact(idx: number) {
    const target = state.facts[idx];
    const updated = state.facts.filter((_, i) => i !== idx);
    try {
      await apiRequest('/chat/memory/facts', {
        method: 'PUT',
        body: JSON.stringify({ facts: updated }),
      });
      session = {
        ...session,
        facts: updated,
        recentAutoSavedFacts: session.recentAutoSavedFacts.filter((f) => f !== target),
      };
      emitSessionChange();
      showToast('메모가 삭제되었습니다.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '메모 삭제에 실패했습니다.', true);
    }
  }

  const showEmptyState = !state.loadingHistory && !state.busy && state.messages.length === 0;

  return (
    <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Chat Panel */}
      <div className="lg:col-span-2 surface-card rounded-2xl flex flex-col h-[74vh] min-h-[520px] overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300 flex items-center justify-center text-sm font-bold">
              AI
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                FitPulse AI 전담 코치
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                대화 중 통증·식습관을 말하면 코치가 자동으로 기억하고 플랜에 반영합니다.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={state.busy}
            onClick={handleClear}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition disabled:opacity-50"
          >
            새 대화 시작
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {state.loadingHistory && state.messages.length === 0 && !state.busy ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 text-slate-400">
              <div className="w-2.5 h-2.5 rounded-full bg-indigo-500 animate-pulse-dot mb-3" />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                이전 대화 내역을 불러오는 중입니다...
              </p>
            </div>
          ) : showEmptyState ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-12 text-slate-400">
              <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/70 flex items-center justify-center text-xl mb-3">
                💬
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                무엇이든 편하게 물어보세요
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
                AI 코치가 내 인바디 수치와 목표 칼로리를 확인하고, 대화 속 부상·식습관도 자동으로 기억해 드립니다.
              </p>
            </div>
          ) : (
            <>
              {state.messages.map((m, i) => {
                const isUser = m.role === 'user';
                return (
                  <div key={i} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`${isUser ? 'max-w-[82%]' : 'max-w-[92%]'} rounded-2xl px-4 py-3 ${
                        isUser
                          ? 'bg-indigo-600 text-white rounded-br-sm text-xs sm:text-sm whitespace-pre-wrap leading-relaxed'
                          : 'bg-slate-100/90 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-200/70 dark:border-slate-700'
                      }`}
                    >
                      {isUser ? m.content : <CoachMarkdown content={m.content} />}
                    </div>
                  </div>
                );
              })}

              {state.busy && (
                <div className="flex justify-start">
                  <div className="max-w-[85%] rounded-2xl rounded-bl-sm px-4 py-3 bg-indigo-50/80 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 text-xs sm:text-sm text-indigo-700 dark:text-indigo-300 flex items-center gap-2.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot shrink-0" />
                    <span>{state.statusText || 'AI 코치가 답변을 작성하고 있습니다...'}</span>
                  </div>
                </div>
              )}
            </>
          )}
          <div ref={bottomRef} />
        </div>

        {state.statusText && (
          <div className="px-5 py-2.5 bg-indigo-50/80 dark:bg-indigo-950/40 border-t border-indigo-100 dark:border-indigo-900/60 flex items-center gap-2 text-xs text-indigo-700 dark:text-indigo-300 font-medium">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot" />
            <span>{state.statusText}</span>
          </div>
        )}

        <div className="px-4 pt-2.5 pb-1 border-t border-slate-100 dark:border-slate-800 flex gap-1.5 overflow-x-auto">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.label}
              type="button"
              disabled={state.busy}
              onClick={() => handleSend(qp.text)}
              className="shrink-0 px-2.5 py-1 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-indigo-50 dark:hover:bg-indigo-950 hover:text-indigo-600 dark:hover:text-indigo-300 text-[11px] font-medium text-slate-600 dark:text-slate-300 transition disabled:opacity-50"
            >
              {qp.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend(input);
          }}
          className="p-3.5 bg-slate-50/70 dark:bg-slate-900/70 flex gap-2"
        >
          <input
            type="text"
            maxLength={2000}
            disabled={state.busy}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="운동, 식단, 영양제, 통증 부위 등 무엇이든 물어보세요"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="submit"
            disabled={state.busy}
            className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold transition shrink-0 disabled:opacity-60"
          >
            {state.busy ? '답변 중' : '전송'}
          </button>
        </form>
      </div>

      {/* Memory Panel */}
      <div className="surface-card rounded-2xl p-5 flex flex-col h-[74vh] min-h-[520px]">
        <div className="mb-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              코치가 기억하는 내 정보
            </h3>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">
              대화 자동 연동
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            대화 중 언급한 통증·식습관이 자동 저장되며, 직접 추가·삭제한 내용도 모든 맞춤 플랜에 반영됩니다.
          </p>
        </div>

        {state.memorySummary && (
          <div className="p-3.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 text-xs mb-4">
            <span className="font-bold text-indigo-900 dark:text-indigo-300 block mb-1">
              대화 요약
            </span>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              {state.memorySummary}
            </p>
          </div>
        )}

        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            등록된 맞춤 메모
          </span>
          <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
            {state.facts.length}건
          </span>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 mb-3">
          {state.facts.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-6">
              등록된 메모가 없습니다.
              <br />
              코치에게 통증이나 식습관을 말하거나 아래에서 직접 추가해 보세요.
            </p>
          ) : (
            state.facts.map((f, i) => {
              const isAutoSaved = state.recentAutoSavedFacts.includes(f);
              return (
                <div
                  key={`${f}-${i}`}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs transition ${
                    isAutoSaved
                      ? 'bg-indigo-50/80 dark:bg-indigo-950/40 border-indigo-300 dark:border-indigo-700'
                      : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col gap-1 min-w-0">
                    {isAutoSaved && (
                      <span className="self-start text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-600 text-white leading-none">
                        AI 자동 저장
                      </span>
                    )}
                    <span className="text-slate-700 dark:text-slate-200 break-words">{f}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveFact(i)}
                    className="text-slate-400 hover:text-rose-500 font-bold px-1 shrink-0"
                    title="삭제"
                  >
                    ✕
                  </button>
                </div>
              );
            })
          )}
        </div>

        <div className="flex gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="text"
            value={newFact}
            onChange={(e) => setNewFact(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddFact();
              }
            }}
            placeholder="예: 스쿼트 시 무릎 통증, 아침 거름"
            className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
          <button
            type="button"
            onClick={handleAddFact}
            className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold shrink-0 transition"
          >
            추가
          </button>
        </div>
      </div>
    </section>
  );
}
