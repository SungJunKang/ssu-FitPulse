import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, fetchInbodyImageUrl } from '../lib/api';
import {
  METRIC_META,
  type InbodyMetrics,
  type InbodyRecord,
  type PeriodFilter,
} from '../types/fitpulse';

interface Props {
  showToast: (msg: string, isError?: boolean) => void;
}

const CORE_METRICS = METRIC_META.filter((m) => m.group === 'core');
const EXTRA_METRICS = METRIC_META.filter((m) => m.group === 'extra');

function buildEmptyMetricForm(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of METRIC_META) out[m.key] = '';
  return out;
}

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

export function InbodyPage({ showToast }: Props) {
  const [records, setRecords] = useState<InbodyRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | 'confirmed' | 'pending'>('all');
  const [periodFilter, setPeriodFilter] = useState<PeriodFilter>('all');
  const [loadingList, setLoadingList] = useState(true);
  const [uploading, setUploading] = useState(false);

  // Manual entry state (all 12 metrics)
  const todayStr = new Date().toISOString().slice(0, 10);
  const [manDate, setManDate] = useState(todayStr);
  const [manMetrics, setManMetrics] = useState<Record<string, string>>(buildEmptyMetricForm);
  const [showExtraManual, setShowExtraManual] = useState(false);
  const [manMemo, setManMemo] = useState('');

  // Confirm OCR panel state (for pending)
  const [confirmTarget, setConfirmTarget] = useState<{
    record: InbodyRecord;
    warnings: string[];
  } | null>(null);
  const [confirmMetrics, setConfirmMetrics] = useState<Record<string, string>>({});
  const [confirmDate, setConfirmDate] = useState(todayStr);
  const [confirmMemo, setConfirmMemo] = useState('');

  // Edit modal state (for confirmed via PATCH /inbody/:id)
  const [editTarget, setEditTarget] = useState<InbodyRecord | null>(null);
  const [editMetrics, setEditMetrics] = useState<Record<string, string>>({});
  const [editDate, setEditDate] = useState(todayStr);
  const [editMemo, setEditMemo] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  // Expanded detail card IDs
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});

  // Image modal state
  const [modalImageUrl, setModalImageUrl] = useState<string | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  const loadList = useCallback(async () => {
    setLoadingList(true);
    try {
      const params = new URLSearchParams({ status: statusFilter, limit: '50' });
      const fromIso = getFromDateIso(periodFilter);
      if (fromIso) params.set('from', fromIso);
      const data = await apiRequest<InbodyRecord[]>(`/inbody?${params.toString()}`);
      setRecords(data || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '기록을 불러오지 못했습니다.', true);
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, periodFilter, showToast]);

  useEffect(() => {
    loadList();
  }, [loadList]);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    };
  }, []);

  function openConfirm(rec: InbodyRecord, warnings: string[] = []) {
    const initial: Record<string, string> = {};
    for (const meta of METRIC_META) {
      const v = rec.metrics?.[meta.key];
      initial[meta.key] = v != null ? String(v) : '';
    }
    setConfirmMetrics(initial);
    setConfirmDate(rec.measuredAt ? rec.measuredAt.slice(0, 10) : todayStr);
    setConfirmMemo(rec.memo || '');
    setConfirmTarget({ record: rec, warnings });
  }

  function openEditModal(rec: InbodyRecord) {
    const initial: Record<string, string> = {};
    for (const meta of METRIC_META) {
      const v = rec.metrics?.[meta.key];
      initial[meta.key] = v != null ? String(v) : '';
    }
    setEditMetrics(initial);
    setEditDate(rec.measuredAt ? rec.measuredAt.slice(0, 10) : todayStr);
    setEditMemo(rec.memo || '');
    setEditTarget(rec);
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const res = await apiRequest<{ record: InbodyRecord; warnings?: string[] }>(
        '/inbody/analyze',
        {
          method: 'POST',
          isFormData: true,
          body: fd,
        },
      );
      showToast('수치를 읽어왔습니다. 확인 후 저장해 주세요.');
      openConfirm(res.record, res.warnings || []);
      loadList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '사진 분석에 실패했습니다.', true);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  }

  async function handleConfirmSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!confirmTarget) return;
    const metrics: InbodyMetrics = {};
    for (const [k, v] of Object.entries(confirmMetrics)) {
      if (v !== '') metrics[k as keyof InbodyMetrics] = Number(v);
    }

    try {
      await apiRequest(`/inbody/${confirmTarget.record._id}/confirm`, {
        method: 'PATCH',
        body: JSON.stringify({
          metrics,
          measuredAt: confirmDate || undefined,
          memo: confirmMemo.trim() || undefined,
        }),
      });
      showToast('인바디 기록이 확정되었습니다.');
      setConfirmTarget(null);
      loadList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '확정 처리에 실패했습니다.', true);
    }
  }

  async function handleEditSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!editTarget) return;

    const metrics: InbodyMetrics = {};
    for (const [k, v] of Object.entries(editMetrics)) {
      if (v !== '') metrics[k as keyof InbodyMetrics] = Number(v);
    }

    if (Object.keys(metrics).length === 0) {
      return showToast('최소 1개 이상의 수치를 입력해 주세요.', true);
    }

    setSavingEdit(true);
    try {
      await apiRequest(`/inbody/${editTarget._id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          metrics,
          measuredAt: editDate || undefined,
          memo: editMemo.trim(),
        }),
      });
      showToast('인바디 기록이 수정되었습니다.');
      setEditTarget(null);
      loadList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '기록 수정에 실패했습니다.', true);
    } finally {
      setSavingEdit(false);
    }
  }

  async function handleManualSubmit(e: React.FormEvent) {
    e.preventDefault();
    const metrics: InbodyMetrics = {};
    for (const [k, v] of Object.entries(manMetrics)) {
      if (v !== '') metrics[k as keyof InbodyMetrics] = Number(v);
    }

    if (Object.keys(metrics).length === 0) {
      return showToast('최소 1개 이상의 수치를 입력해 주세요.', true);
    }

    try {
      await apiRequest('/inbody', {
        method: 'POST',
        body: JSON.stringify({
          measuredAt: manDate,
          metrics,
          memo: manMemo.trim() || undefined,
        }),
      });
      showToast('인바디 기록이 저장되었습니다.');
      setManMetrics(buildEmptyMetricForm());
      setManMemo('');
      setManDate(todayStr);
      loadList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.', true);
    }
  }

  async function handleViewImage(id: string) {
    try {
      const url = await fetchInbodyImageUrl(id);
      if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = url;
      setModalImageUrl(url);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '이미지를 불러올 수 없습니다.', true);
    }
  }

  async function handleDelete(id: string) {
    if (!confirm('선택한 인바디 기록을 삭제할까요?')) return;
    try {
      await apiRequest(`/inbody/${id}`, { method: 'DELETE' });
      showToast('기록이 삭제되었습니다.');
      loadList();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '삭제에 실패했습니다.', true);
    }
  }

  const filledExtraManualCount = EXTRA_METRICS.filter((m) => manMetrics[m.key] !== '').length;

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Photo Scan & Manual Input */}
        <div className="space-y-6">
          <div className="surface-card rounded-2xl p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
              인바디 결과지 사진 스캔
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
              결과지 사진을 올리면 AI가 체성분 수치를 자동으로 읽어옵니다.
            </p>
            <label className="border-2 border-dashed border-slate-200 dark:border-slate-700 hover:border-indigo-500 rounded-2xl p-6 flex flex-col items-center justify-center cursor-pointer bg-slate-50/70 dark:bg-slate-800/50 transition text-center">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                disabled={uploading}
                onChange={handleFileUpload}
              />
              <span className="text-2xl mb-2">📷</span>
              <span className="text-xs font-bold text-indigo-600 dark:text-indigo-400">
                {uploading ? '결과지를 분석하고 있습니다...' : '인바디 사진 선택하기'}
              </span>
              <span className="text-[11px] text-slate-400 mt-1">
                JPG · PNG · WEBP (최대 10MB)
              </span>
            </label>
          </div>

          <div className="surface-card rounded-2xl p-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
              수치 직접 입력
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
              사진이 없다면 알고 있는 수치만 입력해 바로 저장할 수 있습니다.
            </p>

            <form onSubmit={handleManualSubmit} className="space-y-3 text-xs">
              <div>
                <label className="text-slate-600 dark:text-slate-300 font-semibold block mb-1">
                  측정일
                </label>
                <input
                  type="date"
                  required
                  value={manDate}
                  onChange={(e) => setManDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>

              {/* Core 6 Metrics */}
              <div className="grid grid-cols-2 gap-2.5">
                {CORE_METRICS.map((meta) => (
                  <div key={meta.key}>
                    <label className="text-slate-600 dark:text-slate-300 block mb-1">
                      {meta.label}
                    </label>
                    <input
                      type="number"
                      step={meta.step}
                      placeholder={meta.placeholder}
                      value={manMetrics[meta.key] ?? ''}
                      onChange={(e) =>
                        setManMetrics((prev) => ({ ...prev, [meta.key]: e.target.value }))
                      }
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                ))}
              </div>

              {/* Collapsible Extra 6 Metrics */}
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => setShowExtraManual((v) => !v)}
                  className="w-full py-2 px-3 rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 hover:border-indigo-400 text-slate-600 dark:text-slate-300 font-semibold flex items-center justify-between transition"
                >
                  <span>
                    상세 수치 6종 {showExtraManual ? '접기' : '더 입력하기'}{' '}
                    <span className="text-[11px] font-normal text-slate-400">
                      (내장지방·점수·체수분 등)
                    </span>
                  </span>
                  <span className="text-indigo-600 dark:text-indigo-400 font-bold">
                    {filledExtraManualCount > 0 ? `${filledExtraManualCount}건 입력됨 ` : ''}
                    {showExtraManual ? '▲' : '▼'}
                  </span>
                </button>

                {showExtraManual && (
                  <div className="grid grid-cols-2 gap-2.5 mt-2.5 p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/70 dark:border-slate-700/70">
                    {EXTRA_METRICS.map((meta) => (
                      <div key={meta.key}>
                        <label className="text-slate-600 dark:text-slate-300 block mb-1">
                          {meta.label}
                        </label>
                        <input
                          type="number"
                          step={meta.step}
                          placeholder={meta.placeholder}
                          value={manMetrics[meta.key] ?? ''}
                          onChange={(e) =>
                            setManMetrics((prev) => ({ ...prev, [meta.key]: e.target.value }))
                          }
                          className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="text-slate-600 dark:text-slate-300 block mb-1">메모 (선택)</label>
                <input
                  type="text"
                  maxLength={500}
                  placeholder="예: 아침 공복 측정"
                  value={manMemo}
                  onChange={(e) => setManMemo(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white font-bold transition"
              >
                기록 저장하기
              </button>
            </form>
          </div>
        </div>

        {/* Right 2 Columns: Pending Confirm + History List */}
        <div className="lg:col-span-2 space-y-6">
          {confirmTarget && (
            <div className="surface-card rounded-2xl p-6 border-2 border-amber-400 dark:border-amber-600 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-amber-900 dark:text-amber-300">
                    스캔된 인바디 수치를 확인해 주세요
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    잘못 인식된 숫자가 있다면 수정한 뒤 저장하면 맞춤 플랜에 바로 반영됩니다.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setConfirmTarget(null)}
                  className="text-slate-400 hover:text-slate-700 text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              {confirmTarget.warnings.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="font-bold">확인이 필요한 항목</div>
                  {confirmTarget.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              <form onSubmit={handleConfirmSubmit} className="space-y-3 text-xs">
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {METRIC_META.map((meta) => (
                    <div key={meta.key}>
                      <label className="text-[11px] text-slate-600 dark:text-slate-300 block mb-0.5">
                        {meta.label}
                      </label>
                      <input
                        type="number"
                        step={meta.step}
                        value={confirmMetrics[meta.key] ?? ''}
                        onChange={(e) =>
                          setConfirmMetrics((prev) => ({
                            ...prev,
                            [meta.key]: e.target.value,
                          }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-semibold"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      측정일
                    </label>
                    <input
                      type="date"
                      value={confirmDate}
                      onChange={(e) => setConfirmDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                      메모
                    </label>
                    <input
                      type="text"
                      value={confirmMemo}
                      onChange={(e) => setConfirmMemo(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setConfirmTarget(null)}
                    className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
                  >
                    취소
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold"
                  >
                    확인 완료 및 반영
                  </button>
                </div>
              </form>
            </div>
          )}

          <div className="surface-card rounded-2xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  내 인바디 기록
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  확정된 기록도 언제든 수치·날짜·메모를 수정할 수 있습니다.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={periodFilter}
                  onChange={(e) => setPeriodFilter(e.target.value as PeriodFilter)}
                  className="text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-semibold"
                >
                  <option value="all">전체 기간</option>
                  <option value="1m">최근 1개월</option>
                  <option value="3m">최근 3개월</option>
                  <option value="6m">최근 6개월</option>
                </select>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'confirmed' | 'pending')
                  }
                  className="text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-semibold"
                >
                  <option value="all">전체 상태</option>
                  <option value="confirmed">확정된 기록</option>
                  <option value="pending">확인 대기 중</option>
                </select>
              </div>
            </div>

            {loadingList ? (
              <p className="text-xs text-slate-400 py-8 text-center">기록을 불러오는 중...</p>
            ) : records.length === 0 ? (
              <p className="text-xs text-slate-400 py-10 text-center">
                조건에 맞는 인바디 기록이 아직 없습니다.
              </p>
            ) : (
              <div className="space-y-3">
                {records.map((rec) => {
                  const m = rec.metrics || {};
                  const isPending = rec.status === 'pending';
                  const coreItems = CORE_METRICS.filter((meta) => m[meta.key] != null);
                  const extraItems = EXTRA_METRICS.filter((meta) => m[meta.key] != null);
                  const isExpanded = Boolean(expandedIds[rec._id]);

                  return (
                    <div
                      key={rec._id}
                      className={`p-4 rounded-2xl border ${
                        isPending
                          ? 'border-amber-300 dark:border-amber-700 bg-amber-50/40 dark:bg-amber-950/20'
                          : 'border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold">
                            {rec.measuredAt ? rec.measuredAt.slice(0, 10) : '-'}
                          </span>
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                              isPending
                                ? 'bg-amber-100 dark:bg-amber-900 text-amber-800 dark:text-amber-200'
                                : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300'
                            }`}
                          >
                            {isPending ? '확인 필요' : '기록 확정'}
                          </span>
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                            {rec.source === 'ai' ? '사진 스캔' : '직접 입력'}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs">
                          {isPending ? (
                            <button
                              type="button"
                              onClick={() => openConfirm(rec, rec.ai?.warnings || [])}
                              className="px-3 py-1 rounded-lg bg-amber-600 text-white font-semibold hover:bg-amber-700"
                            >
                              확인 · 확정
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => openEditModal(rec)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-indigo-50 dark:hover:bg-indigo-950/60 hover:text-indigo-600 dark:hover:text-indigo-300 font-semibold transition"
                            >
                              수정
                            </button>
                          )}
                          {rec.image && (
                            <button
                              type="button"
                              onClick={() => handleViewImage(rec._id)}
                              className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-white dark:hover:bg-slate-700 font-semibold"
                            >
                              결과지 보기
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleDelete(rec._id)}
                            className="px-2 py-1 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 font-semibold"
                          >
                            삭제
                          </button>
                        </div>
                      </div>

                      {/* Core metrics */}
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {coreItems.map((meta) => (
                          <span key={meta.key}>
                            {meta.shortLabel}{' '}
                            <strong className="text-slate-900 dark:text-white">
                              {m[meta.key]}
                              {meta.unit}
                            </strong>
                          </span>
                        ))}
                      </div>

                      {/* Extra metrics collapsible section */}
                      {extraItems.length > 0 && (
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedIds((prev) => ({ ...prev, [rec._id]: !prev[rec._id] }))
                            }
                            className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                          >
                            {isExpanded
                              ? '상세 지표 접기 ▲'
                              : `상세 지표 ${extraItems.length}건 더보기 ▼`}
                          </button>
                          {isExpanded && (
                            <div className="mt-2 pt-2 border-t border-slate-200/70 dark:border-slate-700/70 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                              {extraItems.map((meta) => (
                                <div
                                  key={meta.key}
                                  className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-700/60 flex items-center justify-between"
                                >
                                  <span className="text-slate-500 dark:text-slate-400">
                                    {meta.shortLabel}
                                  </span>
                                  <strong className="text-slate-900 dark:text-white">
                                    {m[meta.key]}
                                    {meta.unit}
                                  </strong>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {rec.memo && (
                        <p className="text-[11px] text-slate-500 mt-2">메모: {rec.memo}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Confirmed Inbody Edit Modal (PATCH /inbody/:id) */}
      {editTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setEditTarget(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full p-6 shadow-xl space-y-4 text-xs max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  인바디 기록 수정
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  수정된 수치는 체성분 그래프와 AI 맞춤 플랜에 즉시 반영됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditTarget(null)}
                className="text-slate-400 hover:text-slate-700 text-lg font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    측정일
                  </label>
                  <input
                    type="date"
                    required
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                    메모
                  </label>
                  <input
                    type="text"
                    maxLength={500}
                    placeholder="예: 헬스장 아침 공복 측정"
                    value={editMemo}
                    onChange={(e) => setEditMemo(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                  />
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 dark:text-slate-200 mb-2">기본 체성분 (6종)</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {CORE_METRICS.map((meta) => (
                    <div key={meta.key}>
                      <label className="text-[11px] text-slate-600 dark:text-slate-300 block mb-0.5">
                        {meta.label}
                      </label>
                      <input
                        type="number"
                        step={meta.step}
                        placeholder={meta.placeholder}
                        value={editMetrics[meta.key] ?? ''}
                        onChange={(e) =>
                          setEditMetrics((prev) => ({ ...prev, [meta.key]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-semibold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <p className="font-bold text-slate-700 dark:text-slate-200 mb-2">상세 체성분 (6종)</p>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {EXTRA_METRICS.map((meta) => (
                    <div key={meta.key}>
                      <label className="text-[11px] text-slate-600 dark:text-slate-300 block mb-0.5">
                        {meta.label}
                      </label>
                      <input
                        type="number"
                        step={meta.step}
                        placeholder={meta.placeholder}
                        value={editMetrics[meta.key] ?? ''}
                        onChange={(e) =>
                          setEditMetrics((prev) => ({ ...prev, [meta.key]: e.target.value }))
                        }
                        className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-1.5 font-semibold"
                      />
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditTarget(null)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-60"
                >
                  {savingEdit ? '수정 중...' : '수정 저장'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Original Inbody Image Viewer Modal */}
      {modalImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setModalImageUrl(null)}
        >
          <div
            className="relative max-w-3xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-2xl p-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setModalImageUrl(null)}
              className="absolute -top-3 -right-3 w-8 h-8 rounded-full bg-slate-900 text-white font-bold shadow-lg"
            >
              ✕
            </button>
            <img
              src={modalImageUrl}
              alt="인바디 결과지 원본"
              className="max-h-[82vh] rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </section>
  );
}
