import { useState } from 'react';
import { apiRequest } from '../lib/api';
import type { ActivityLevel, GoalType, UserProfile } from '../types/fitpulse';

interface Props {
  user: UserProfile;
  onClose: () => void;
  onUpdated: (updated: UserProfile) => void;
  showToast: (msg: string, isError?: boolean) => void;
}

function parseCsv(str: string): string[] {
  return str
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function ProfileModal({ user, onClose, onUpdated, showToast }: Props) {
  const [name, setName] = useState(user.name || '');
  const [gender, setGender] = useState<'male' | 'female'>(user.gender || 'male');
  const [birthYear, setBirthYear] = useState(user.birthYear ? String(user.birthYear) : '');
  const [heightCm, setHeightCm] = useState(user.heightCm ? String(user.heightCm) : '');
  const [goal, setGoal] = useState<GoalType>(user.goal || 'maintain');
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    user.activityLevel || 'moderate',
  );
  const [dietary, setDietary] = useState((user.dietaryRestrictions || []).join(', '));
  const [medications, setMedications] = useState((user.medications || []).join(', '));
  const [conditions, setConditions] = useState((user.conditions || []).join(', '));
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await apiRequest<UserProfile>('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          gender,
          birthYear: Number(birthYear) || undefined,
          heightCm: Number(heightCm) || undefined,
          goal,
          activityLevel,
          dietaryRestrictions: parseCsv(dietary),
          medications: parseCsv(medications),
          conditions: parseCsv(conditions),
        }),
      });
      showToast('프로필과 건강 정보가 저장되었습니다.');
      onUpdated(updated);
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : '저장에 실패했습니다.', true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-lg w-full p-6 shadow-xl space-y-4 text-xs max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
            내 프로필 및 건강 정보
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 text-lg font-bold"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                이름
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                성별
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as 'male' | 'female')}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              >
                <option value="male">남성</option>
                <option value="female">여성</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                출생연도
              </label>
              <input
                type="number"
                value={birthYear}
                onChange={(e) => setBirthYear(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                키 (cm)
              </label>
              <input
                type="number"
                value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                관리 목표
              </label>
              <select
                value={goal}
                onChange={(e) => setGoal(e.target.value as GoalType)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              >
                <option value="diet">체지방 감량</option>
                <option value="muscle_gain">근육량 증가</option>
                <option value="maintain">체중 유지</option>
              </select>
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                평소 활동량
              </label>
              <select
                value={activityLevel}
                onChange={(e) => setActivityLevel(e.target.value as ActivityLevel)}
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
              >
                <option value="sedentary">좌식 위주</option>
                <option value="light">가벼운 활동</option>
                <option value="moderate">보통 활동</option>
                <option value="active">활동적</option>
                <option value="very_active">매우 활동적</option>
              </select>
            </div>
          </div>

          <div>
            <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              식이제한 · 알레르기 (쉼표로 구분)
            </label>
            <input
              type="text"
              value={dietary}
              onChange={(e) => setDietary(e.target.value)}
              placeholder="예: 유당불내증, 견과류 알레르기"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              복용 중인 약 (영양제 안전 분석용, 쉼표로 구분)
            </label>
            <input
              type="text"
              value={medications}
              onChange={(e) => setMedications(e.target.value)}
              placeholder="예: 혈압약, 항응고제"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
            />
          </div>

          <div>
            <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
              기저질환 (영양제 안전 분석용, 쉼표로 구분)
            </label>
            <input
              type="text"
              value={conditions}
              onChange={(e) => setConditions(e.target.value)}
              placeholder="예: 고혈압, 위염"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-2.5"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 font-semibold"
            >
              취소
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold disabled:opacity-60"
            >
              {saving ? '저장 중...' : '저장하기'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
