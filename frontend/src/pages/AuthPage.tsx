import { useState } from 'react';
import { apiRequest } from '../lib/api';
import type { ActivityLevel, GoalType, UserProfile } from '../types/fitpulse';

interface Props {
  onSuccess: (token: string, user: UserProfile) => void;
  showToast: (msg: string, isError?: boolean) => void;
}

export function AuthPage({ onSuccess, showToast }: Props) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [loading, setLoading] = useState(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regName, setRegName] = useState('');
  const [regGender, setRegGender] = useState<'male' | 'female'>('male');
  const [regBirthYear, setRegBirthYear] = useState('2000');
  const [regHeightCm, setRegHeightCm] = useState('174');
  const [regGoal, setRegGoal] = useState<GoalType>('diet');
  const [regActivity, setRegActivity] = useState<ActivityLevel>('moderate');

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: UserProfile }>('/auth/login', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });
      onSuccess(data.token, data.user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '로그인에 실패했습니다.', true);
    } finally {
      setLoading(false);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      const data = await apiRequest<{ token: string; user: UserProfile }>('/auth/register', {
        method: 'POST',
        skipAuth: true,
        body: JSON.stringify({
          email: regEmail.trim(),
          password: regPassword,
          name: regName.trim(),
          gender: regGender,
          birthYear: Number(regBirthYear) || undefined,
          heightCm: Number(regHeightCm) || undefined,
          goal: regGoal,
          activityLevel: regActivity,
        }),
      });
      showToast('회원가입이 완료되었습니다. 환영합니다!');
      onSuccess(data.token, data.user);
    } catch (err) {
      showToast(err instanceof Error ? err.message : '회원가입에 실패했습니다.', true);
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="max-w-md mx-auto px-4 pt-12">
      <div className="surface-card rounded-3xl p-7 sm:p-8 space-y-6">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white font-extrabold text-lg flex items-center justify-center mx-auto shadow-md mb-3">
            FP
          </div>
          <h1 className="text-xl font-extrabold text-slate-900 dark:text-slate-100">
            건강한 변화의 시작
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            인바디 데이터를 분석해 나에게 딱 맞는 운동, 식단, 영양제를 설계해 드려요.
          </p>
        </div>

        <div className="grid grid-cols-2 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl text-xs font-bold">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`py-2 rounded-lg transition ${
              mode === 'login'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            로그인
          </button>
          <button
            type="button"
            onClick={() => setMode('register')}
            className={`py-2 rounded-lg transition ${
              mode === 'register'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            회원가입
          </button>
        </div>

        {mode === 'login' ? (
          <form onSubmit={handleLogin} className="space-y-4 text-xs">
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                이메일
              </label>
              <input
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="name@example.com"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1.5">
                비밀번호
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="8자 이상 입력"
                className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition disabled:opacity-60"
            >
              {loading ? '로그인 중...' : '로그인'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleRegister} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div className="col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  이메일 *
                </label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  비밀번호 (8자 이상) *
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="비밀번호 입력"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  이름 *
                </label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="홍길동"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  성별
                </label>
                <select
                  value={regGender}
                  onChange={(e) => setRegGender(e.target.value as 'male' | 'female')}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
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
                  min={1930}
                  max={2020}
                  value={regBirthYear}
                  onChange={(e) => setRegBirthYear(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  키 (cm)
                </label>
                <input
                  type="number"
                  min={50}
                  max={250}
                  value={regHeightCm}
                  onChange={(e) => setRegHeightCm(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <div>
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  관리 목표
                </label>
                <select
                  value={regGoal}
                  onChange={(e) => setRegGoal(e.target.value as GoalType)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                >
                  <option value="diet">체지방 감량</option>
                  <option value="muscle_gain">근육량 증가</option>
                  <option value="maintain">체중 유지</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="font-semibold text-slate-600 dark:text-slate-300 block mb-1">
                  평소 활동량
                </label>
                <select
                  value={regActivity}
                  onChange={(e) => setRegActivity(e.target.value as ActivityLevel)}
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2"
                >
                  <option value="sedentary">좌식 위주 (운동 거의 안 함)</option>
                  <option value="light">가벼운 활동 (주 1~2회 가벼운 운동)</option>
                  <option value="moderate">보통 활동 (주 3~4회 규칙적 운동)</option>
                  <option value="active">활동적 (주 5회 이상 고강도 운동)</option>
                  <option value="very_active">매우 활동적 (매일 강도 높은 훈련)</option>
                </select>
              </div>
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-sm transition disabled:opacity-60"
            >
              {loading ? '가입 처리 중...' : '회원가입하고 시작하기'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
