import { useEffect, useState } from 'react';
import { ApiError, apiRequest } from '../lib/api';
import { TrendChart } from '../components/TrendChart';
import type {
  ChatMemory,
  InbodyRecord,
  InbodyTrend,
  NutritionTargets,
  PeriodFilter,
  RecType,
  TabKey,
  UserProfile,
} from '../types/fitpulse';

interface Props {
  user: UserProfile;
  refreshTrigger: number;
  onOpenProfile: () => void;
  onNavigateTab: (tab: TabKey) => void;
  onQuickRecommend: (type: RecType) => void;
}

const GOAL_LABEL: Record<string, string> = {
  diet: '체지방 감량',
  muscle_gain: '근육량 증가',
  maintain: '체중 유지',
};

const GOAL_ADJUST_TEXT: Record<string, string> = {
  diet: '감량 보정 -500 kcal (단백질 1.8g/kg)',
  muscle_gain: '증량 보정 +300 kcal (단백질 2.0g/kg)',
  maintain: '유지 보정 0 kcal (단백질 1.4g/kg)',
};

const PERIOD_OPTIONS: Array<{ key: PeriodFilter; label: string }> = [
  { key: 'all', label: '전체' },
  { key: '1m', label: '1개월' },
  { key: '3m', label: '3개월' },
  { key: '6m', label: '6개월' },
];

function getFromDateIso(period: PeriodFilter): string | null {
  if (period === 'all') return null;
  const d = new Date();
  const months = period === '1m' ? 1 : period === '3m' ? 3 : 6;
  d.setMonth(d.getMonth() - months);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function DashboardPage({
  user,
  refreshTrigger,
  onOpenProfile,
  onNavigateTab,
  onQuickRecommend,
}: Props) {
  const [targets, setTargets] = useState<NutritionTargets | null>(null);
  const [latest, setLatest] = useState<InbodyRecord | null>(null);
  const [trend, setTrend] = useState<InbodyTrend | null>(null);
  const [trendPeriod, setTrendPeriod] = useState<PeriodFilter>('all');
  const [loadingTrend, setLoadingTrend] = useState(false);
  const [showFormulaInfo, setShowFormulaInfo] = useState(false);
  const [memory, setMemory] = useState<ChatMemory>({ summary: '', facts: [] });
  const [noInbody, setNoInbody] = useState(false);

  // KPI & 프로필 연동 데이터 조회
  useEffect(() => {
    let active = true;
    setNoInbody(false);

    apiRequest<NutritionTargets>('/recommendations/targets')
      .then((res) => active && setTargets(res))
      .catch((err) => {
        if (!active) return;
        setTargets(null);
        if (err instanceof ApiError && err.status === 400) setNoInbody(true);
      });

    apiRequest<InbodyRecord>('/inbody/latest')
      .then((res) => active && setLatest(res))
      .catch((err) => {
        if (!active) return;
        setLatest(null);
        if (err instanceof ApiError && err.status === 404) setNoInbody(true);
      });

    apiRequest<ChatMemory>('/chat/memory')
      .then((res) => active && setMemory(res))
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [refreshTrigger]);

  // 기간 필터에 따른 체성분 변화 추이 조회
  useEffect(() => {
    let active = true;
    setLoadingTrend(true);
    const fromIso = getFromDateIso(trendPeriod);
    const query = fromIso ? `/inbody/trend?from=${encodeURIComponent(fromIso)}` : '/inbody/trend';

    apiRequest<InbodyTrend>(query)
      .then((res) => {
        if (active) setTrend(res);
      })
      .catch(() => {
        if (active) setTrend(null);
      })
      .finally(() => {
        if (active) setLoadingTrend(false);
      });

    return () => {
      active = false;
    };
  }, [refreshTrigger, trendPeriod]);

  const weightDiff = trend?.changes?.weight?.diff;
  const m = latest?.metrics;

  return (
    <section className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-slate-100">
            {user.name}님, 오늘도 건강한 하루 보내세요
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            최근 인바디 기록을 바탕으로 오늘의 목표와 체성분 변화를 요약했습니다.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenProfile}
          className="self-start sm:self-auto px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-semibold transition"
        >
          목표 · 건강정보 수정
        </button>
      </div>

      {noInbody && (
        <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-950/40 border border-indigo-200 dark:border-indigo-800/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-bold text-indigo-950 dark:text-indigo-200">
              첫 인바디 기록을 등록해 주세요
            </h3>
            <p className="text-xs text-indigo-800 dark:text-indigo-300 mt-1">
              결과지 사진을 올리거나 체중·골격근량을 입력하면 하루 권장 칼로리와 맞춤 운동·식단·영양제 플랜을 바로 만들어 드립니다.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('inbody')}
            className="shrink-0 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition"
          >
            인바디 등록하기 →
          </button>
        </div>
      )}

      {/* Summary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                  하루 목표 칼로리
                </span>
                {targets && (
                  <button
                    type="button"
                    onClick={() => setShowFormulaInfo((v) => !v)}
                    className="w-4 h-4 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-indigo-100 hover:text-indigo-600 text-[10px] font-bold flex items-center justify-center transition"
                    title="칼로리 산출 근거 보기"
                  >
                    ?
                  </button>
                )}
              </div>
              <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-300">
                {targets ? GOAL_LABEL[targets.goal] || '맞춤 관리' : '-'}
              </span>
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
                {targets?.targetKcal ? Math.round(targets.targetKcal).toLocaleString() : '-'}
              </span>
              <span className="text-xs text-slate-500">kcal</span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
              {targets
                ? `기초대사량 ${Math.round(targets.bmr).toLocaleString()} · 활동대사량 ${Math.round(targets.tdee).toLocaleString()} kcal`
                : '인바디 등록 후 자동 계산됩니다'}
            </p>
          </div>

          {targets && (targets.bmrMethod || targets.activityFactor != null) && (
            <div className="flex flex-wrap items-center gap-1.5 mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
              {targets.bmrMethod && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  BMR: {targets.bmrMethod}
                </span>
              )}
              {targets.activityFactor != null && (
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  활동계수 ×{targets.activityFactor}
                </span>
              )}
            </div>
          )}

          {showFormulaInfo && targets && (
            <div className="mt-2.5 p-2.5 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40 border border-indigo-100 dark:border-indigo-900/60 text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              <div className="font-bold text-indigo-700 dark:text-indigo-300 mb-0.5">
                산출 근거
              </div>
              <div>
                TDEE = {Math.round(targets.bmr).toLocaleString()} × {targets.activityFactor ?? '-'} ={' '}
                {Math.round(targets.tdee).toLocaleString()} kcal
              </div>
              <div>{GOAL_ADJUST_TEXT[targets.goal] || '목표 맞춤 보정 적용'}</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                감량 목표라도 기초대사량 아래로는 낮추지 않습니다.
              </div>
            </div>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              하루 권장 탄·단·지
            </span>
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              목표 맞춤
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-2 text-center">
            <div className="p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">탄수화물</span>
              <strong className="text-sm font-extrabold text-indigo-600 dark:text-indigo-400">
                {targets?.macros ? `${Math.round(targets.macros.carbG)}g` : '-'}
              </strong>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">단백질</span>
              <strong className="text-sm font-extrabold text-emerald-600 dark:text-emerald-400">
                {targets?.macros ? `${Math.round(targets.macros.proteinG)}g` : '-'}
              </strong>
            </div>
            <div className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/40">
              <span className="text-[10px] text-slate-500 dark:text-slate-400 block">지방</span>
              <strong className="text-sm font-extrabold text-amber-600 dark:text-amber-400">
                {targets?.macros ? `${Math.round(targets.macros.fatG)}g` : '-'}
              </strong>
            </div>
          </div>
          {targets && (
            <p className="text-[10px] text-slate-400 mt-2.5 text-center">
              지방 25% · 단백질 체중 기준 · 잔여 탄수화물 배분
            </p>
          )}
        </div>

        <div className="surface-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              최근 체성분
            </span>
            <span className="text-[11px] text-slate-400">
              {latest?.measuredAt ? latest.measuredAt.slice(0, 10) : '-'}
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {m?.weight != null ? `${m.weight} kg` : '기록 없음'}
            </span>
            {weightDiff != null && (
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                {weightDiff > 0 ? `+${weightDiff}kg` : `${weightDiff}kg`}
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            골격근{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {m?.skeletalMuscleMass != null ? `${m.skeletalMuscleMass}kg` : '-'}
            </strong>{' '}
            · 체지방률{' '}
            <strong className="text-slate-800 dark:text-slate-200">
              {m?.bodyFatPercent != null ? `${m.bodyFatPercent}%` : '-'}
            </strong>
          </p>
          {(m?.inbodyScore != null || m?.visceralFatLevel != null) && (
            <p className="text-[11px] text-slate-400 mt-1.5">
              {m?.inbodyScore != null ? `인바디점수 ${m.inbodyScore}점` : ''}
              {m?.inbodyScore != null && m?.visceralFatLevel != null ? ' · ' : ''}
              {m?.visceralFatLevel != null ? `내장지방 ${m.visceralFatLevel}레벨` : ''}
            </p>
          )}
        </div>

        <div
          onClick={() => onNavigateTab('chat')}
          className="surface-card rounded-2xl p-5 cursor-pointer hover:border-indigo-400 transition"
        >
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              AI 코치 맞춤 기억
            </span>
            <span className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400">
              상담하기 →
            </span>
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">
              {memory.facts.length}건
            </span>
            <span className="text-xs text-slate-500">반영 중</span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2 line-clamp-2">
            {memory.facts.length > 0
              ? memory.facts.join(' · ')
              : '통증 부위나 식습관을 등록하면 플랜에 반영됩니다.'}
          </p>
        </div>
      </div>

      {/* Body Composition Trend Chart with Period Filter */}
      <div className="surface-card rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              체성분 변화 추이
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              기간을 선택해 체중, 골격근량, 체지방률 변화를 비교할 수 있습니다.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-semibold">
              {PERIOD_OPTIONS.map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setTrendPeriod(opt.key)}
                  className={`px-3 py-1 rounded-lg transition ${
                    trendPeriod === opt.key
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('inbody')}
              className="px-3.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 text-xs font-semibold transition"
            >
              + 새 인바디 추가
            </button>
          </div>
        </div>

        {loadingTrend ? (
          <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-4 border border-slate-100 dark:border-slate-800 min-h-[200px] flex items-center justify-center gap-2 text-xs text-slate-400">
            <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot" />
            <span>선택한 기간의 체성분 추이를 불러오는 중...</span>
          </div>
        ) : (
          <TrendChart trend={trend} />
        )}

        {!loadingTrend && trend && trend.series.length === 1 && (
          <p className="text-[11px] text-slate-400 mt-3">
            선택한 기간에 확정된 기록이 1건입니다. 기록이 2건 이상이면 기간 내 변화량 배지가 표시됩니다.
          </p>
        )}
      </div>

      {/* Quick Service Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div
          onClick={() => onQuickRecommend('exercise')}
          className="surface-card rounded-2xl p-5 cursor-pointer hover:border-indigo-400 hover:-translate-y-0.5 transition"
        >
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 flex items-center justify-center text-xl mb-3">
            🏋️
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            AI 주간 운동 계획
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            인바디 체성분과 관절 상태를 고려한 요일별 맞춤 트레이닝 루틴을 설계합니다.
          </p>
        </div>

        <div
          onClick={() => onQuickRecommend('diet')}
          className="surface-card rounded-2xl p-5 cursor-pointer hover:border-emerald-400 hover:-translate-y-0.5 transition"
        >
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/70 flex items-center justify-center text-xl mb-3">
            🥗
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            AI 하루 식단 설계
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            권장 칼로리와 식이제한, 예산에 맞춰 현실적인 끼니별 식단을 구성합니다.
          </p>
        </div>

        <div
          onClick={() => onQuickRecommend('supplement')}
          className="surface-card rounded-2xl p-5 cursor-pointer hover:border-violet-400 hover:-translate-y-0.5 transition"
        >
          <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-950/70 flex items-center justify-center text-xl mb-3">
            💊
          </div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            AI 영양제 성분 추천
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
            복용약과 기저질환, 현재 증상을 반영해 안전한 성분과 섭취 타이밍을 안내합니다.
          </p>
        </div>
      </div>
    </section>
  );
}
