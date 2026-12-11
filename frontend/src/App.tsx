import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, getStoredToken, setUnauthorizedHandler } from './lib/api';
import { ProfileModal } from './components/ProfileModal';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { InbodyPage } from './pages/InbodyPage';
import { RecommendPage } from './pages/RecommendPage';
import { CoachPage } from './pages/CoachPage';
import type { RecType, TabKey, UserProfile } from './types/fitpulse';

export default function App() {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [recQuickSelect, setRecQuickSelect] = useState<{ type: RecType; seq: number }>({
    type: 'exercise',
    seq: 0,
  });
  const [profileOpen, setProfileOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);
  const [recommendBusyCount, setRecommendBusyCount] = useState(0);
  const [coachBusy, setCoachBusy] = useState(false);
  const [isDark, setIsDark] = useState(() =>
    document.documentElement.classList.contains('dark'),
  );
  const [toast, setToast] = useState<{ msg: string; isError: boolean } | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string, isError = false) => {
    setToast({ msg, isError });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 3500);
  }, []);

  const handleLogout = useCallback(
    (notify = true) => {
      localStorage.removeItem('fitpulse_token');
      setToken(null);
      setUser(null);
      setRecommendBusyCount(0);
      setCoachBusy(false);
      setActiveTab('dashboard');
      if (notify) showToast('로그아웃되었습니다.');
    },
    [showToast],
  );

  useEffect(() => {
    setUnauthorizedHandler(() => {
      showToast('로그인이 만료되었습니다. 다시 로그인해 주세요.', true);
      handleLogout(false);
    });
  }, [handleLogout, showToast]);

  useEffect(() => {
    if (!token) return;
    apiRequest<UserProfile>('/users/me')
      .then((me) => setUser(me))
      .catch(() => {});
  }, [token]);

  function toggleDarkMode() {
    document.documentElement.classList.toggle('dark');
    const nowDark = document.documentElement.classList.contains('dark');
    localStorage.setItem('fitpulse_theme', nowDark ? 'dark' : 'light');
    setIsDark(nowDark);
  }

  function handleAuthSuccess(newToken: string, authedUser: UserProfile) {
    localStorage.setItem('fitpulse_token', newToken);
    setToken(newToken);
    setUser(authedUser);
    setActiveTab('dashboard');
  }

  function handleTabChange(tab: TabKey) {
    setActiveTab(tab);
    if (tab === 'dashboard') {
      setRefreshTrigger((v) => v + 1);
    }
  }

  function handleQuickRecommend(type: RecType) {
    setRecQuickSelect((prev) => ({ type, seq: prev.seq + 1 }));
    setActiveTab('recommend');
  }

  const navItems: Array<{ key: TabKey; label: string; icon: string }> = [
    { key: 'dashboard', label: '홈', icon: '🏠' },
    { key: 'inbody', label: '인바디 기록', icon: '📊' },
    { key: 'recommend', label: '맞춤 플랜', icon: '✨' },
    { key: 'chat', label: 'AI 코치', icon: '💬' },
  ];

  return (
    <div className="min-h-screen">
      {/* Top Header */}
      <header className="sticky top-0 z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div
            className="flex items-center gap-2.5 cursor-pointer"
            onClick={() => token && handleTabChange('dashboard')}
          >
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center text-white font-extrabold shadow-sm shrink-0 tracking-tight">
              FP
            </div>
            <div>
              <span className="font-extrabold text-slate-900 dark:text-slate-100 tracking-tight text-lg block leading-tight">
                FitPulse
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400 hidden sm:block">
                인바디 기반 맞춤 운동 · 식단 · 영양제 코칭
              </span>
            </div>
          </div>

          {token && (
            <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
              {navItems.map((item) => {
                const isRecBusy = item.key === 'recommend' && recommendBusyCount > 0;
                const isChatBusy = item.key === 'chat' && coachBusy;
                const isSelected = activeTab === item.key;

                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleTabChange(item.key)}
                    className={`px-4 py-1.5 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-indigo-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span>{item.label}</span>
                    {isRecBusy && (
                      <span
                        className="inline-flex items-center gap-1"
                        title={`맞춤 플랜 ${recommendBusyCount}건 생성 중`}
                      >
                        <span
                          className={`w-2 h-2 rounded-full animate-pulse-dot ${
                            isSelected ? 'bg-white' : 'bg-indigo-500'
                          }`}
                        />
                        {recommendBusyCount > 1 && (
                          <span
                            className={`text-[10px] font-bold leading-none ${
                              isSelected ? 'text-white/90' : 'text-indigo-600 dark:text-indigo-400'
                            }`}
                          >
                            {recommendBusyCount}
                          </span>
                        )}
                      </span>
                    )}
                    {isChatBusy && (
                      <span
                        className={`w-2 h-2 rounded-full animate-pulse-dot ${
                          isSelected ? 'bg-white' : 'bg-indigo-500'
                        }`}
                        title="AI 코치 답변 생성 중"
                      />
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleDarkMode}
              className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 flex items-center justify-center text-sm transition"
              title="화면 테마 전환"
            >
              {isDark ? '☀️' : '🌙'}
            </button>
            {token && user && (
              <>
                <button
                  type="button"
                  onClick={() => setProfileOpen(true)}
                  className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-indigo-600 hover:bg-slate-800 dark:hover:bg-indigo-500 text-white text-xs font-semibold transition"
                >
                  {user.name} 님
                </button>
                <button
                  type="button"
                  onClick={() => handleLogout(true)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-rose-50 dark:hover:bg-rose-950/50 hover:text-rose-600 text-xs font-semibold transition"
                >
                  로그아웃
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      {!token ? (
        <AuthPage onSuccess={handleAuthSuccess} showToast={showToast} />
      ) : !user ? (
        <div className="max-w-6xl mx-auto px-4 pt-24 text-center text-xs text-slate-400">
          사용자 정보를 불러오는 중...
        </div>
      ) : (
        <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-6">
          <div className={activeTab === 'dashboard' ? 'block' : 'hidden'}>
            <DashboardPage
              user={user}
              refreshTrigger={refreshTrigger}
              onOpenProfile={() => setProfileOpen(true)}
              onNavigateTab={handleTabChange}
              onQuickRecommend={handleQuickRecommend}
            />
          </div>
          <div className={activeTab === 'inbody' ? 'block' : 'hidden'}>
            <InbodyPage showToast={showToast} />
          </div>
          <div className={activeTab === 'recommend' ? 'block' : 'hidden'}>
            <RecommendPage
              initialType={recQuickSelect.type}
              initialTypeSeq={recQuickSelect.seq}
              isActive={activeTab === 'recommend'}
              onBusyCountChange={setRecommendBusyCount}
              showToast={showToast}
            />
          </div>
          <div className={activeTab === 'chat' ? 'block' : 'hidden'}>
            <CoachPage
              showToast={showToast}
              isActive={activeTab === 'chat'}
              onBusyChange={setCoachBusy}
            />
          </div>
        </main>
      )}

      {/* Mobile Bottom Nav */}
      {token && (
        <nav className="md:hidden fixed bottom-0 inset-x-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex justify-around py-2 z-30">
          {navItems.map((item) => {
            const isRecBusy = item.key === 'recommend' && recommendBusyCount > 0;
            const isChatBusy = item.key === 'chat' && coachBusy;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleTabChange(item.key)}
                className={`relative flex flex-col items-center text-[11px] ${
                  activeTab === item.key
                    ? 'text-indigo-600 dark:text-indigo-400 font-bold'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                <span>{item.icon}</span>
                <span>{item.label.replace(' 기록', '')}</span>
                {isRecBusy && (
                  <span className="absolute -top-0.5 -right-2.5 flex items-center gap-0.5">
                    <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot" />
                    {recommendBusyCount > 1 && (
                      <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 leading-none">
                        {recommendBusyCount}
                      </span>
                    )}
                  </span>
                )}
                {isChatBusy && (
                  <span className="absolute -top-0.5 -right-2 w-2 h-2 rounded-full bg-indigo-500 animate-pulse-dot" />
                )}
              </button>
            );
          })}
        </nav>
      )}

      {/* Profile Modal */}
      {profileOpen && user && (
        <ProfileModal
          user={user}
          onClose={() => setProfileOpen(false)}
          onUpdated={(updated) => {
            setUser(updated);
            setRefreshTrigger((v) => v + 1);
          }}
          showToast={showToast}
        />
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 text-xs font-semibold px-4 py-2.5 rounded-full shadow-lg max-w-md text-center ${
            toast.isError
              ? 'bg-rose-600 text-white'
              : 'bg-slate-900 dark:bg-slate-800 border border-slate-700 text-white'
          }`}
        >
          {toast.msg}
        </div>
      )}
    </div>
  );
}
