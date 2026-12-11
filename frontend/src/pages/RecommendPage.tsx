import { useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  createRecommendation,
  deleteRecommendation,
  fetchSavedRecommendations,
  getStoredToken,
} from '../lib/api';
import type {
  DietPlanResult,
  ExercisePlanResult,
  InbodyRecord,
  RecType,
  SavedRecommendation,
  SupplementPlanResult,
} from '../types/fitpulse';

interface Props {
  initialType: RecType;
  initialTypeSeq?: number;
  isActive?: boolean;
  onBusyCountChange?: (count: number) => void;
  showToast: (msg: string, isError?: boolean) => void;
}

const FORM_TITLE: Record<RecType, string> = {
  exercise: '맞춤 주간 운동 플랜 만들기',
  diet: '맞춤 하루 식단 만들기',
  supplement: '맞춤 영양제 성분 추천받기',
};

const DETAIL_TITLE: Record<RecType, string> = {
  exercise: 'AI 주간 운동 플랜',
  diet: 'AI 하루 식단 플랜',
  supplement: 'AI 영양제 성분 추천',
};

const SHORT_LABEL: Record<RecType, string> = {
  exercise: '주간 운동',
  diet: '하루 식단',
  supplement: '영양제 추천',
};

// ============================================================================
// 탭 이동 및 병렬 생성(운동·식단·영양제 동시 요청)을 유지하는 모듈 레벨 스토어
// ============================================================================
interface RecommendStoreState {
  token: string | null;
  inbodyList: InbodyRecord[];
  savedRecs: SavedRecommendation[];
  loadingHistory: boolean;
  historyLoaded: boolean;
  generating: Record<RecType, boolean>;
  selectedIdByType: Record<RecType, string | null>;
}

const EMPTY_GENERATING: Record<RecType, boolean> = {
  exercise: false,
  diet: false,
  supplement: false,
};

const EMPTY_SELECTED: Record<RecType, string | null> = {
  exercise: null,
  diet: null,
  supplement: null,
};

let store: RecommendStoreState = {
  token: null,
  inbodyList: [],
  savedRecs: [],
  loadingHistory: false,
  historyLoaded: false,
  generating: { ...EMPTY_GENERATING },
  selectedIdByType: { ...EMPTY_SELECTED },
};

let historyPromise: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

function getSnapshot(): RecommendStoreState {
  return {
    ...store,
    inbodyList: [...store.inbodyList],
    savedRecs: [...store.savedRecs],
    generating: { ...store.generating },
    selectedIdByType: { ...store.selectedIdByType },
  };
}

function ensureStoreForCurrentToken() {
  const currentToken = getStoredToken();
  if (store.token !== currentToken) {
    store = {
      token: currentToken,
      inbodyList: [],
      savedRecs: [],
      loadingHistory: Boolean(currentToken),
      historyLoaded: false,
      generating: { ...EMPTY_GENERATING },
      selectedIdByType: { ...EMPTY_SELECTED },
    };
    historyPromise = null;
    emitChange();
  }
  return currentToken;
}

function refreshInbodyDropdown() {
  const tokenAtStart = ensureStoreForCurrentToken();
  if (!tokenAtStart) return;
  apiRequest<InbodyRecord[]>('/inbody?status=confirmed&limit=20')
    .then((list) => {
      if (store.token !== tokenAtStart) return;
      store = { ...store, inbodyList: list || [] };
      emitChange();
    })
    .catch(() => {});
}

function loadSavedRecsOnce() {
  const tokenAtStart = ensureStoreForCurrentToken();
  if (!tokenAtStart) return;

  if (!store.historyLoaded && !historyPromise) {
    store = { ...store, loadingHistory: true };
    emitChange();

    historyPromise = fetchSavedRecommendations()
      .then((list) => {
        if (store.token !== tokenAtStart) return;
        const fetched = list || [];
        const existingIds = new Set(store.savedRecs.map((r) => r._id));
        const merged = [
          ...store.savedRecs,
          ...fetched.filter((r) => !existingIds.has(r._id)),
        ];
        store = {
          ...store,
          savedRecs: merged,
          historyLoaded: true,
          loadingHistory: false,
        };
        emitChange();
      })
      .catch(() => {
        if (store.token !== tokenAtStart) return;
        store = { ...store, loadingHistory: false };
        emitChange();
      })
      .finally(() => {
        historyPromise = null;
      });
  }
}

async function runGeneratePlan(
  type: RecType,
  inbodyRecordId: string | undefined,
  options: Record<string, unknown>,
  showToast: (msg: string, isError?: boolean) => void,
) {
  const tokenAtStart = ensureStoreForCurrentToken();
  if (!tokenAtStart || store.generating[type]) return;

  store = {
    ...store,
    generating: { ...store.generating, [type]: true },
  };
  emitChange();

  try {
    const created = await createRecommendation({
      type,
      inbodyRecordId,
      options,
    });

    if (store.token !== tokenAtStart) return;

    const deduped = store.savedRecs.filter((r) => r._id !== created._id);
    store = {
      ...store,
      savedRecs: [created, ...deduped],
      historyLoaded: true,
      selectedIdByType: { ...store.selectedIdByType, [type]: created._id },
    };
    emitChange();
    showToast(`${SHORT_LABEL[type]} 맞춤 플랜이 완성되어 보관함에 저장되었습니다!`);
  } catch (err) {
    if (store.token !== tokenAtStart) return;
    showToast(
      err instanceof Error
        ? `${SHORT_LABEL[type]} 생성 실패: ${err.message}`
        : `${SHORT_LABEL[type]} 맞춤 플랜 생성에 실패했습니다.`,
      true,
    );
  } finally {
    if (store.token === tokenAtStart) {
      store = {
        ...store,
        generating: { ...store.generating, [type]: false },
      };
      emitChange();
    }
  }
}

export function RecommendPage({
  initialType,
  initialTypeSeq = 0,
  isActive = true,
  onBusyCountChange,
  showToast,
}: Props) {
  const [recType, setRecType] = useState<RecType>(initialType);
  const [state, setState] = useState<RecommendStoreState>(() => {
    ensureStoreForCurrentToken();
    return getSnapshot();
  });

  // Per-tab selected inbody (shared or easily kept while switching)
  const [selectedInbodyId, setSelectedInbodyId] = useState('');

  // Exercise options
  const [daysPerWeek, setDaysPerWeek] = useState('4');
  const [equipment, setEquipment] = useState('헬스장 (프리웨이트·머신)');

  // Diet options
  const [mealsPerDay, setMealsPerDay] = useState('3');
  const [budget, setBudget] = useState('일반식·편의점·도시락 위주');

  // Supplement options
  const [symptoms, setSymptoms] = useState('');
  const [currentSupplements, setCurrentSupplements] = useState('');

  useEffect(() => {
    setRecType(initialType);
  }, [initialType, initialTypeSeq]);

  useEffect(() => {
    const handleUpdate = () => setState(getSnapshot());
    listeners.add(handleUpdate);
    loadSavedRecsOnce();
    refreshInbodyDropdown();
    handleUpdate();
    return () => {
      listeners.delete(handleUpdate);
    };
  }, []);

  useEffect(() => {
    if (isActive) {
      loadSavedRecsOnce();
      refreshInbodyDropdown();
    }
  }, [isActive]);

  const busyCount = useMemo(
    () => Object.values(state.generating).filter(Boolean).length,
    [state.generating],
  );

  useEffect(() => {
    onBusyCountChange?.(busyCount);
  }, [busyCount, onBusyCountChange]);

  const filteredRecs = useMemo(
    () => state.savedRecs.filter((r) => r.type === recType),
    [state.savedRecs, recType],
  );

  const selectedId = state.selectedIdByType[recType];

  const activeRec = useMemo(() => {
    if (filteredRecs.length === 0) return null;
    return filteredRecs.find((r) => r._id === selectedId) || filteredRecs[0];
  }, [filteredRecs, selectedId]);

  const isCurrentGenerating = state.generating[recType];

  function handleSelectRec(id: string) {
    store = {
      ...store,
      selectedIdByType: { ...store.selectedIdByType, [recType]: id },
    };
    emitChange();
  }

  function handleGenerate() {
    if (isCurrentGenerating) return;
    let options: Record<string, unknown> = {};
    if (recType === 'exercise') {
      options = { daysPerWeek: Number(daysPerWeek) || 4, equipment: equipment.trim() };
    } else if (recType === 'diet') {
      options = { mealsPerDay: Number(mealsPerDay) || 3, budget: budget.trim() };
    } else {
      options = {
        symptoms: symptoms.trim(),
        currentSupplements: currentSupplements.trim(),
      };
    }

    void runGeneratePlan(recType, selectedInbodyId || undefined, options, showToast);
  }

  async function handleDelete(id: string) {
    try {
      await deleteRecommendation(id);
      store = {
        ...store,
        savedRecs: store.savedRecs.filter((r) => r._id !== id),
        selectedIdByType:
          store.selectedIdByType[recType] === id
            ? { ...store.selectedIdByType, [recType]: null }
            : store.selectedIdByType,
      };
      emitChange();
      showToast('플랜이 삭제되었습니다.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : '플랜 삭제에 실패했습니다.', true);
    }
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs sm:text-sm font-bold">
          {(
            [
              ['exercise', '🏋️ 주간 운동'],
              ['diet', '🥗 하루 식단'],
              ['supplement', '💊 영양제 추천'],
            ] as const
          ).map(([key, label]) => {
            const isTabBusy = state.generating[key];
            const isTabActive = recType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setRecType(key)}
                className={`px-4 py-2 rounded-lg transition flex items-center gap-1.5 ${
                  isTabActive
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span>{label}</span>
                {isTabBusy && (
                  <span
                    className={`w-2 h-2 rounded-full animate-pulse-dot ${
                      isTabActive ? 'bg-white' : 'bg-indigo-500'
                    }`}
                    title={`${SHORT_LABEL[key]} 플랜 생성 중`}
                  />
                )}
              </button>
            );
          })}
        </div>

        {busyCount > 0 && (
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200/80 dark:border-indigo-800/70 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot" />
            <span>
              {busyCount === 1
                ? `${SHORT_LABEL[(Object.keys(state.generating) as RecType[]).find((k) => state.generating[k]) || recType]} 플랜 생성 중`
                : `${busyCount}개 맞춤 플랜 병렬 생성 중`}
            </span>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="space-y-6">
          <div className="surface-card rounded-2xl p-5 space-y-3.5 text-xs">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              {FORM_TITLE[recType]}
            </h2>

            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                분석 기준 인바디
              </label>
              <select
                value={selectedInbodyId}
                onChange={(e) => setSelectedInbodyId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
              >
                <option value="">가장 최근 기록 자동 선택</option>
                {state.inbodyList.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.measuredAt?.slice(0, 10)}
                    {r.metrics?.weight != null ? ` · ${r.metrics.weight}kg` : ''}
                  </option>
                ))}
              </select>
            </div>

            {recType === 'exercise' && (
              <div className="space-y-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    주당 운동 일수
                  </label>
                  <select
                    value={daysPerWeek}
                    onChange={(e) => setDaysPerWeek(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  >
                    <option value="2">주 2회</option>
                    <option value="3">주 3회</option>
                    <option value="4">주 4회</option>
                    <option value="5">주 5회</option>
                    <option value="6">주 6회</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    운동 환경 및 기구
                  </label>
                  <input
                    type="text"
                    value={equipment}
                    onChange={(e) => setEquipment(e.target.value)}
                    placeholder="예: 헬스장, 홈트레이닝(덤벨)"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>
            )}

            {recType === 'diet' && (
              <div className="space-y-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    하루 끼니 수
                  </label>
                  <select
                    value={mealsPerDay}
                    onChange={(e) => setMealsPerDay(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  >
                    <option value="2">2끼</option>
                    <option value="3">3끼</option>
                    <option value="4">3끼 + 간식</option>
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    식사 스타일 · 예산
                  </label>
                  <input
                    type="text"
                    value={budget}
                    onChange={(e) => setBudget(e.target.value)}
                    placeholder="예: 직접 조리, 학식·편의점 위주"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>
            )}

            {recType === 'supplement' && (
              <div className="space-y-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    요즘 느끼는 증상 · 고민
                  </label>
                  <input
                    type="text"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="예: 운동 후 피로감, 눈 떨림, 수면 부족"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    현재 복용 중인 영양제
                  </label>
                  <input
                    type="text"
                    value={currentSupplements}
                    onChange={(e) => setCurrentSupplements(e.target.value)}
                    placeholder="예: 오메가3, 루테인, 멀티비타민"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <p className="text-[11px] text-slate-400">
                  내 정보에 입력한 복용약과 기저질환도 안전 분석에 함께 반영됩니다.
                </p>
              </div>
            )}

            <button
              type="button"
              disabled={isCurrentGenerating}
              onClick={handleGenerate}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {isCurrentGenerating ? (
                <>
                  <span className="w-2 h-2 rounded-full bg-white animate-pulse-dot" />
                  <span>{SHORT_LABEL[recType]} 플랜을 분석·설계하는 중...</span>
                </>
              ) : (
                <span>✨ 맞춤 플랜 생성하기</span>
              )}
            </button>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 mb-3">
              생성한 플랜 보관함
            </h3>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {state.loadingHistory && filteredRecs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">보관함을 불러오는 중...</p>
              ) : filteredRecs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-6">
                  아직 생성된 플랜이 없습니다.
                </p>
              ) : (
                filteredRecs.map((r) => {
                  const isActiveItem = activeRec?._id === r._id;
                  const date = r.createdAt
                    ? new Date(r.createdAt).toLocaleString('ko-KR', {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : '';
                  return (
                    <div
                      key={r._id}
                      onClick={() => handleSelectRec(r._id)}
                      className={`p-3 rounded-xl border cursor-pointer transition ${
                        isActiveItem
                          ? 'bg-indigo-50/70 dark:bg-indigo-950/50 border-indigo-400'
                          : 'bg-slate-50 dark:bg-slate-800/70 border-slate-100 dark:border-slate-700 hover:border-indigo-400'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                        <span>{date}</span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDelete(r._id);
                          }}
                          className="text-rose-500 hover:underline"
                        >
                          삭제
                        </button>
                      </div>
                      <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 line-clamp-2">
                        {r.result?.summary || '맞춤 플랜'}
                      </p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2">
          <div className="surface-card rounded-2xl p-6 min-h-[440px]">
            {isCurrentGenerating ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-24 space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950 flex items-center justify-center">
                  <span className="w-3 h-3 rounded-full bg-indigo-600 animate-pulse-dot" />
                </div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                  AI 전문가가 {SHORT_LABEL[recType]} 플랜을 분석·설계하고 있습니다
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm leading-relaxed">
                  다른 탭으로 이동하거나 다른 유형의 플랜을 함께 생성하셔도 백그라운드에서 계속 진행됩니다.
                </p>
              </div>
            ) : !activeRec ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-20 text-slate-400">
                <div className="w-14 h-14 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-2xl mb-3">
                  ✨
                </div>
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  나만의 맞춤형 건강 플랜을 만들어 보세요
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-sm">
                  좌측에서 조건을 입력하고 생성 버튼을 누르면, 최근 인바디 수치와 체성분 변화, 건강 정보를 종합해 전문가 수준의 플랜을 설계해 드립니다.
                </p>
              </div>
            ) : (
              <PlanDetailView rec={activeRec} />
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

function PlanDetailView({ rec }: { rec: SavedRecommendation }) {
  const targetKcal = rec.context?.targets?.targetKcal;
  const dateStr = rec.createdAt
    ? new Date(rec.createdAt).toLocaleString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '';

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3.5 mb-4 border-b border-slate-100 dark:border-slate-800">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 dark:text-slate-100">
            {DETAIL_TITLE[rec.type]}
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">{dateStr} 생성</p>
        </div>
        {targetKcal && (
          <span className="text-xs font-bold px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
            하루 목표 {Math.round(targetKcal).toLocaleString()} kcal 기준
          </span>
        )}
      </div>

      {rec.type === 'exercise' && <ExerciseDetail data={rec.result as ExercisePlanResult} />}
      {rec.type === 'diet' && (
        <DietDetail data={rec.result as DietPlanResult} fallbackKcal={targetKcal} />
      )}
      {rec.type === 'supplement' && <SupplementDetail data={rec.result as SupplementPlanResult} />}
    </div>
  );
}

function ExerciseDetail({ data }: { data: ExercisePlanResult }) {
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/40 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
        {data.summary}
      </div>
      <div className="space-y-3">
        {(data.weeklyPlan || []).map((day, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-bold text-sm text-indigo-600 dark:text-indigo-400">
                {day.day}
              </span>
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                {day.focus}
              </span>
            </div>
            <div className="divide-y divide-slate-200/60 dark:divide-slate-700/60 text-xs">
              {(day.exercises || []).map((ex, j) => (
                <div
                  key={j}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1.5"
                >
                  <div>
                    <strong className="text-slate-900 dark:text-slate-100 text-[13px]">
                      {ex.name}
                    </strong>
                    {ex.tip && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {ex.tip}
                      </p>
                    )}
                  </div>
                  <span className="font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50/80 dark:bg-indigo-950/60 px-2.5 py-1 rounded-lg shrink-0 self-start sm:self-center">
                    {ex.sets} · {ex.reps} (휴식 {ex.rest})
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
      {data.cardio && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs leading-relaxed">
          <strong className="block mb-1 text-slate-900 dark:text-white">🏃 유산소 가이드</strong>
          {data.cardio}
        </div>
      )}
      {data.progression && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs leading-relaxed">
          <strong className="block mb-1 text-slate-900 dark:text-white">
            📈 점진적 과부하 전략
          </strong>
          {data.progression}
        </div>
      )}
      {data.cautions?.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
          <strong className="block mb-1">⚠️ 운동 시 주의사항</strong>
          <ul className="list-disc pl-4 space-y-1">
            {data.cautions.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function DietDetail({ data, fallbackKcal }: { data: DietPlanResult; fallbackKcal?: number }) {
  const dt = data.dailyTarget || { kcal: 0, carbG: 0, proteinG: 0, fatG: 0 };
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/40 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
        {data.summary}
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center text-xs">
        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800">
          <span className="text-[11px] text-slate-400 block">목표 칼로리</span>
          <strong className="text-sm">
            {Math.round(dt.kcal || fallbackKcal || 0).toLocaleString()} kcal
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-950/40">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">탄수화물</span>
          <strong className="text-sm text-indigo-600 dark:text-indigo-400">
            {Math.round(dt.carbG || 0)} g
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/40">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">단백질</span>
          <strong className="text-sm text-emerald-600 dark:text-emerald-400">
            {Math.round(dt.proteinG || 0)} g
          </strong>
        </div>
        <div className="p-3 rounded-xl bg-amber-50/60 dark:bg-amber-950/40">
          <span className="text-[11px] text-slate-500 dark:text-slate-400 block">지방</span>
          <strong className="text-sm text-amber-600 dark:text-amber-400">
            {Math.round(dt.fatG || 0)} g
          </strong>
        </div>
      </div>

      <div className="space-y-3">
        {(data.meals || []).map((m, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40"
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">
                {m.meal}
              </span>
              <span className="text-xs font-extrabold">{Math.round(m.mealKcal || 0)} kcal</span>
            </div>
            <div className="space-y-2 text-xs">
              {(m.menu || []).map((item, j) => (
                <div key={j} className="flex items-center justify-between gap-2">
                  <span className="font-medium text-slate-800 dark:text-slate-200">
                    {item.food}{' '}
                    <span className="text-slate-400 font-normal">({item.amount})</span>
                  </span>
                  <span className="text-slate-600 dark:text-slate-300 shrink-0">
                    {Math.round(item.kcal || 0)}kcal · 단백질 {Math.round(item.proteinG || 0)}g
                  </span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {data.alternatives?.length > 0 && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs leading-relaxed">
          <strong className="block mb-1 text-slate-900 dark:text-white">🔄 대체 가능한 메뉴</strong>
          {data.alternatives.join(' · ')}
        </div>
      )}
      {data.tips?.length > 0 && (
        <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-xs leading-relaxed">
          <strong className="block mb-1 text-slate-900 dark:text-white">💡 실천 팁</strong>
          <ul className="list-disc pl-4 space-y-1">
            {data.tips.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </div>
      )}
      {data.cautions?.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
          <strong className="block mb-1">⚠️ 주의사항</strong>
          <ul className="list-disc pl-4 space-y-1">
            {data.cautions.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function SupplementDetail({ data }: { data: SupplementPlanResult }) {
  return (
    <div className="space-y-4">
      <div className="p-4 rounded-2xl bg-violet-50/70 dark:bg-violet-950/40 text-xs sm:text-sm leading-relaxed text-slate-800 dark:text-slate-200">
        {data.summary}
      </div>
      <div className="space-y-3">
        {(data.items || []).map((it, idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800/40 text-xs space-y-1.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-bold text-indigo-600 dark:text-indigo-400">
                {it.ingredient}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold">
                {it.generalDose}
              </span>
            </div>
            <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong>추천 이유:</strong> {it.reason}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              <strong>섭취 타이밍:</strong> {it.timing}
              {it.evidence ? ` · 근거: ${it.evidence}` : ''}
            </p>
          </div>
        ))}
      </div>
      {data.notRecommended?.length > 0 && (
        <div className="p-4 rounded-2xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
          <strong className="block mb-1">🚫 섭취 주의 · 비추천 성분</strong>
          <ul className="list-disc pl-4 space-y-1">
            {data.notRecommended.map((n, i) => (
              <li key={i}>{n}</li>
            ))}
          </ul>
        </div>
      )}
      {data.cautions?.length > 0 && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs">
          <strong className="block mb-1">⚠️ 중복 · 복용 주의사항</strong>
          <ul className="list-disc pl-4 space-y-1">
            {data.cautions.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
      {data.disclaimer && (
        <div className="p-4 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
          {data.disclaimer}
        </div>
      )}
    </div>
  );
}
