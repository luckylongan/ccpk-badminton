import React, { useCallback, useEffect, useState } from 'react';
import {
  LayoutDashboard,
  CalendarCheck,
  Users,
  Wallet,
  Settings,
  Lock,
  Unlock,
  Menu,
  X,
  CheckCircle2,
  AlertCircle,
  User,
  UserPlus,
  KeyRound,
  LogIn,
  MessageSquare,
} from 'lucide-react';
import { AppState, PlanType, TabKey } from './types';
import { apiRequest, formatMoney, setStoredToken } from './api';
import { DashboardView } from './components/DashboardView';
import { WednesdayView } from './components/WednesdayView';
import { MembersFeesView } from './components/MembersFeesView';
import { ShuttlesView } from './components/ShuttlesView';
import { FinanceCourtsView } from './components/FinanceCourtsView';
import { SettingsView } from './components/SettingsView';
import { MessageBoardView } from './components/MessageBoardView';
import { ShuttlecockIcon } from './components/ShuttlecockIcon';

const NAV_ITEMS: {
  key: TabKey;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}[] = [
    { key: 'wednesday', label: '報名表', icon: CalendarCheck },
    { key: 'dashboard', label: '總覽', icon: LayoutDashboard },
    { key: 'shuttles', label: '羽球庫存', icon: ShuttlecockIcon },
    { key: 'messages', label: '留言板', icon: MessageSquare },
    { key: 'members', label: '團員名單', icon: Users },
    { key: 'finance', label: '場地費與公費', icon: Wallet, adminOnly: true },
    { key: 'settings', label: '後台設定', icon: Settings, adminOnly: true },
  ];

type AuthModalMode = 'member_login' | 'member_register' | 'admin_login' | null;
type FontSizeOption = 'sm' | 'md' | 'lg';

const FONT_SIZE_KEY = 'ccpk_font_size';

function getInitialFontSize(): FontSizeOption {
  const saved = localStorage.getItem(FONT_SIZE_KEY);
  if (saved === 'sm' || saved === 'md' || saved === 'lg') return saved;
  return 'md';
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('wednesday');
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [fontSize, setFontSize] = useState<FontSizeOption>(getInitialFontSize);

  useEffect(() => {
    document.documentElement.setAttribute('data-font-size', fontSize);
    localStorage.setItem(FONT_SIZE_KEY, fontSize);
  }, [fontSize]);

  // Auth Modal
  const [authModal, setAuthModal] = useState<AuthModalMode>(null);
  const [authUsername, setAuthUsername] = useState('');
  const [authName, setAuthName] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authPlanType, setAuthPlanType] = useState<PlanType>('quarterly');
  const [authError, setAuthError] = useState('');
  const [authSubmitting, setAuthSubmitting] = useState(false);

  // Member Change Password Modal
  const [showMemberPwModal, setShowMemberPwModal] = useState(false);
  const [memCurPw, setMemCurPw] = useState('');
  const [memNewPw, setMemNewPw] = useState('');
  const [memConfirmPw, setMemConfirmPw] = useState('');
  const [pwSubmitting, setPwSubmitting] = useState(false);

  // Toast
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const notify = useCallback((msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const fetchState = useCallback(async () => {
    try {
      const data = await apiRequest<AppState>('/api/state');
      setState(data);
      setSelectedDate((prev) => prev || data.nearestWednesday);
      if (!data.isAdmin && (activeTab === 'finance' || activeTab === 'settings')) {
        setActiveTab('wednesday');
      }
      if (!data.isAdmin && data.settings.messageBoardEnabled === false && activeTab === 'messages') {
        setActiveTab('wednesday');
      }
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '無法連線至伺服器', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify, activeTab]);

  useEffect(() => {
    fetchState();
  }, [fetchState]);

  const openAuthModal = (mode: AuthModalMode) => {
    setAuthError('');
    setAuthUsername('');
    setAuthName('');
    setAuthPassword('');
    setAuthPlanType('quarterly');
    setAuthModal(mode);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthSubmitting(true);
    try {
      if (authModal === 'admin_login') {
        const res = await apiRequest<{ token: string }>('/api/auth/login', {
          method: 'POST',
          body: { password: authPassword },
        });
        setStoredToken(res.token);
        setAuthModal(null);
        await fetchState();
        notify('已登入管理者模式');
      } else if (authModal === 'member_login') {
        const res = await apiRequest<{ token: string; memberName: string }>(
          '/api/auth/member/login',
          {
            method: 'POST',
            body: { username: authUsername.trim(), password: authPassword },
          }
        );
        setStoredToken(res.token);
        setAuthModal(null);
        await fetchState();
        notify(`歡迎回來，${res.memberName}！`);
      } else if (authModal === 'member_register') {
        const cleanUsername = authUsername.trim();
        if (!/^[A-Za-z0-9]{1,10}$/.test(cleanUsername)) {
          setAuthError('帳號僅限英文或數字（大小寫皆可），最多 10 碼');
          setAuthSubmitting(false);
          return;
        }
        if (!authName.trim()) {
          setAuthError('請輸入姓名');
          setAuthSubmitting(false);
          return;
        }
        if (!/^\d{4}$/.test(authPassword.trim())) {
          setAuthError('請輸入 4 碼數字密碼');
          setAuthSubmitting(false);
          return;
        }
        const res = await apiRequest<{ token: string; memberName: string }>(
          '/api/auth/member/register',
          {
            method: 'POST',
            body: {
              username: cleanUsername,
              name: authName.trim(),
              password: authPassword.trim(),
              planType: authPlanType,
            },
          }
        );
        setStoredToken(res.token);
        setAuthModal(null);
        await fetchState();
        notify(`註冊成功！歡迎加入，${res.memberName}`);
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : '操作失敗');
    } finally {
      setAuthSubmitting(false);
    }
  };

  const handleMemberChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}$/.test(memNewPw.trim())) {
      notify('新密碼須為 4 碼數字', 'error');
      return;
    }
    if (memNewPw !== memConfirmPw) {
      notify('兩次輸入的新密碼不一致', 'error');
      return;
    }
    setPwSubmitting(true);
    try {
      const res = await apiRequest<{ ok: boolean; token?: string }>(
        '/api/auth/member/change-password',
        {
          method: 'POST',
          body: { currentPassword: memCurPw, newPassword: memNewPw },
        }
      );
      if (res.token) setStoredToken(res.token);
      setMemCurPw('');
      setMemNewPw('');
      setMemConfirmPw('');
      setShowMemberPwModal(false);
      notify('您的個人密碼已更新成功！');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '修改密碼失敗', 'error');
    } finally {
      setPwSubmitting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setStoredToken('');
    if (activeTab === 'finance' || activeTab === 'settings') {
      setActiveTab('wednesday');
    }
    await fetchState();
    notify('已登出');
  };

  const handleNavigate = (tab: TabKey, date?: string) => {
    setActiveTab(tab);
    if (date) setSelectedDate(date);
    setMobileMenuOpen(false);
  };

  if (loading || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-emerald-200 border-t-emerald-600" />
          <p className="mt-3 text-sm font-medium text-slate-600">載入 CCPK打羽球 中...</p>
        </div>
      </div>
    );
  }

  const messageBoardEnabled = state.settings.messageBoardEnabled !== false;
  const visibleNavItems = NAV_ITEMS.filter((item) => {
    if (item.adminOnly && !state.isAdmin) return false;
    if (item.key === 'messages' && !messageBoardEnabled && !state.isAdmin) return false;
    return true;
  });

  return (
    <div className="min-h-screen w-full overflow-x-hidden bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-3 sm:px-6">
          {/* Primary Row */}
          <div className="flex h-14 items-center justify-between gap-2 md:h-16">
            <div className="flex min-w-0 items-center gap-2 sm:gap-3">
              <button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                className="shrink-0 rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 lg:hidden cursor-pointer"
                aria-label="切換選單"
              >
                {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
              <div
                onClick={() => handleNavigate('wednesday')}
                className="flex min-w-0 cursor-pointer items-center gap-2"
              >
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-xs sm:h-9 sm:w-9">
                  <ShuttlecockIcon className="h-5 w-5 sm:h-5.5 sm:w-5.5" />
                </div>
                <h1 className="truncate whitespace-nowrap text-base font-bold tracking-tight text-slate-900 sm:text-lg">
                  {state.settings.clubName}
                </h1>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Font Size Switcher (小 / 中 / 大) */}
              <div
                className="inline-flex shrink-0 items-center rounded-xl border border-slate-200 bg-slate-100 p-0.5"
                title="調整字體大小"
              >
                <span className="hidden px-2 text-xs font-medium text-slate-500 sm:inline">
                  字體
                </span>
                {(
                  [
                    { key: 'sm', label: '小' },
                    { key: 'md', label: '中' },
                    { key: 'lg', label: '大' },
                  ] as { key: FontSizeOption; label: string }[]
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setFontSize(opt.key)}
                    className={`whitespace-nowrap rounded-lg px-2 py-1 text-xs font-bold transition cursor-pointer ${fontSize === opt.key
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Desktop Auth Controls */}
              <div className="hidden items-center gap-2 md:flex">
                {state.isAdmin ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                      <Unlock className="h-3.5 w-3.5" />
                      管理者已登入
                    </span>
                    <button
                      onClick={handleLogout}
                      className="whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      登出
                    </button>
                  </>
                ) : state.currentMember ? (
                  <>
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800">
                      <User className="h-3.5 w-3.5" />
                      {state.currentMember.name}
                    </span>
                    <button
                      onClick={() => setShowMemberPwModal(true)}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      改密碼
                    </button>
                    <button
                      onClick={handleLogout}
                      className="whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                    >
                      登出
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => openAuthModal('member_register')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      註冊
                    </button>
                    <button
                      onClick={() => openAuthModal('member_login')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-600 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
                    >
                      <LogIn className="h-3.5 w-3.5" />
                      團員登入
                    </button>
                    <button
                      onClick={() => openAuthModal('admin_login')}
                      className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white shadow-xs hover:bg-slate-800 cursor-pointer"
                    >
                      <Lock className="h-3.5 w-3.5" />
                      管理者登入
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Mobile Second Row: Auth Buttons (never overflows or wraps vertically) */}
          <div className="flex items-center gap-2 border-t border-slate-100 py-2 md:hidden">
            {state.isAdmin ? (
              <>
                <span className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">
                  <Unlock className="h-3.5 w-3.5" />
                  管理者已登入
                </span>
                <button
                  onClick={handleLogout}
                  className="whitespace-nowrap rounded-xl border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  登出
                </button>
              </>
            ) : state.currentMember ? (
              <>
                <span className="inline-flex min-w-0 flex-1 items-center justify-center gap-1.5 truncate rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-1.5 text-xs font-semibold text-sky-800">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{state.currentMember.name}</span>
                </span>
                <button
                  onClick={() => setShowMemberPwModal(true)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  改密碼
                </button>
                <button
                  onClick={handleLogout}
                  className="whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer"
                >
                  登出
                </button>
              </>
            ) : (
              <>
                <button
                  onClick={() => openAuthModal('member_register')}
                  className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5 shrink-0" />
                  註冊
                </button>
                <button
                  onClick={() => openAuthModal('member_login')}
                  className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5 shrink-0" />
                  團員登入
                </button>
                <button
                  onClick={() => openAuthModal('admin_login')}
                  className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-white shadow-xs cursor-pointer"
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" />
                  管理者
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Layout */}
      <div className="mx-auto flex max-w-7xl gap-6 px-3 pt-4 pb-24 sm:px-6 sm:py-6 lg:pb-8">
        {/* Desktop Sidebar */}
        <aside className="hidden w-56 shrink-0 lg:block">
          <nav className="sticky top-22 space-y-1">
            {visibleNavItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  onClick={() => handleNavigate(item.key)}
                  className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition cursor-pointer ${active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                    }`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-white' : 'text-slate-400'}`} />
                  <span>{item.label}</span>
                  {item.key === 'messages' && !messageBoardEnabled && state.isAdmin && (
                    <span
                      className={`ml-auto rounded px-1.5 py-0.5 text-[10px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                        }`}
                    >
                      已關閉
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <div
              className="fixed inset-0 bg-slate-900/40"
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-64 bg-white p-4 shadow-xl">
              <div className="mb-4 flex items-center justify-between border-b border-slate-100 pb-3">
                <span className="font-bold text-slate-900">{state.settings.clubName}</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="space-y-1">
                {visibleNavItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeTab === item.key;
                  return (
                    <button
                      key={item.key}
                      onClick={() => handleNavigate(item.key)}
                      className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold ${active
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                        }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </div>
        )}

        {/* Active View Content */}
        <main className="min-w-0 flex-1 overflow-x-hidden">
          {activeTab === 'wednesday' && (
            <WednesdayView
              state={state}
              selectedDate={selectedDate || state.nearestWednesday}
              onSelectDate={setSelectedDate}
              onStateChange={setState}
              notify={notify}
              onOpenMemberLogin={() => openAuthModal('member_login')}
              onOpenMemberRegister={() => openAuthModal('member_register')}
            />
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              state={state}
              selectedDate={selectedDate || state.nearestWednesday}
              onSelectDate={setSelectedDate}
              onNavigate={handleNavigate}
              onStateChange={setState}
              notify={notify}
            />
          )}
          {activeTab === 'shuttles' && (
            <ShuttlesView state={state} onStateChange={setState} notify={notify} />
          )}
          {activeTab === 'messages' && (
            <MessageBoardView
              state={state}
              onStateChange={setState}
              notify={notify}
              onOpenMemberLogin={() => openAuthModal('member_login')}
            />
          )}
          {activeTab === 'members' && (
            <MembersFeesView state={state} onStateChange={setState} notify={notify} />
          )}
          {activeTab === 'finance' && state.isAdmin && (
            <FinanceCourtsView
              state={state}
              onStateChange={setState}
              notify={notify}
              onOpenSession={(date) => handleNavigate('wednesday', date)}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsView
              state={state}
              onStateChange={setState}
              notify={notify}
              onRequireLogin={() => openAuthModal('admin_login')}
            />
          )}
        </main>
      </div>

      {/* Unified Auth Modal: Member Login / Member Register / Admin Login */}
      {authModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                {authModal === 'admin_login' && (
                  <>
                    <Lock className="h-5 w-5 text-slate-800" />
                    管理者登入
                  </>
                )}
                {authModal === 'member_login' && (
                  <>
                    <LogIn className="h-5 w-5 text-emerald-600" />
                    團員登入
                  </>
                )}
                {authModal === 'member_register' && (
                  <>
                    <UserPlus className="h-5 w-5 text-emerald-600" />
                    團員註冊
                  </>
                )}
              </h3>
              <button
                onClick={() => setAuthModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {authModal !== 'admin_login' && (
              <div className="mt-4 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => openAuthModal('member_login')}
                  className={`rounded-lg py-1.5 transition cursor-pointer ${authModal === 'member_login'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  團員登入
                </button>
                <button
                  type="button"
                  onClick={() => openAuthModal('member_register')}
                  className={`rounded-lg py-1.5 transition cursor-pointer ${authModal === 'member_register'
                    ? 'bg-white text-emerald-700 shadow-xs'
                    : 'text-slate-500 hover:text-slate-800'
                    }`}
                >
                  新球友註冊
                </button>
              </div>
            )}

            <p className="mt-3 text-xs text-slate-500">
              {authModal === 'admin_login' && '請輸入管理者密碼以解鎖後台管理與公費帳本。'}
              {authModal === 'member_login' &&
                '請輸入您的帳號（或舊帳號姓名）與 4 碼密碼登入；若忘記密碼請聯繫管理者協助重設。'}
              {authModal === 'member_register' &&
                '請自訂帳號（英文或數字皆可，最多 10 碼）、填寫姓名、選擇報名類別並設定 4 碼數字密碼。'}
            </p>

            <form onSubmit={handleAuthSubmit} className="mt-4 space-y-4">
              {authModal === 'member_login' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    帳號（或姓名）*
                  </label>
                  <input
                    type="text"
                    autoFocus
                    required
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="請輸入您的帳號"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
              )}

              {authModal === 'member_register' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700">
                      帳號（英數字皆可，最多 10 碼）*
                    </label>
                    <input
                      type="text"
                      autoFocus
                      required
                      maxLength={10}
                      value={authUsername}
                      onChange={(e) =>
                        setAuthUsername(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 10))
                      }
                      placeholder="例：ccpk01、Ken88、09123456"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700">姓名 *</label>
                    <input
                      type="text"
                      required
                      value={authName}
                      onChange={(e) => setAuthName(e.target.value)}
                      placeholder="請輸入您的姓名"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                    />
                  </div>
                </>
              )}

              {authModal === 'member_register' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">選擇報名類別 *</label>
                  <div className="mt-1.5 grid grid-cols-3 gap-2">
                    {[
                      {
                        key: 'quarterly' as PlanType,
                        title: '季打',
                        sub: `${formatMoney(state.planMetrics.quarterly.price)} / ${state.planMetrics.quarterly.totalSessions}次`,
                      },
                      {
                        key: 'monthly' as PlanType,
                        title: '月打',
                        sub: `${formatMoney(state.planMetrics.monthly.price)} / ${state.planMetrics.monthly.totalSessions}次`,
                      },
                      {
                        key: 'dropin' as PlanType,
                        title: '零打',
                        sub: `${formatMoney(state.planMetrics.dropin.price)} / 次`,
                      },
                    ].map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        onClick={() => setAuthPlanType(opt.key)}
                        className={`rounded-xl border p-2.5 text-center transition cursor-pointer ${authPlanType === opt.key
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-500'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                          }`}
                      >
                        <div className="text-sm font-bold">{opt.title}</div>
                        <div className="mt-0.5 text-[11px] opacity-80">{opt.sub}</div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {authModal === 'admin_login'
                    ? '管理者密碼'
                    : authModal === 'member_register'
                      ? '自訂 4 碼數字密碼 *'
                      : '個人 4 碼數字密碼'}
                </label>
                <input
                  type="password"
                  inputMode={authModal === 'admin_login' ? 'text' : 'numeric'}
                  maxLength={authModal === 'admin_login' ? undefined : 4}
                  autoFocus={authModal === 'admin_login'}
                  required
                  value={authPassword}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (authModal === 'admin_login') {
                      setAuthPassword(val);
                    } else {
                      setAuthPassword(val.replace(/\D/g, '').slice(0, 4));
                    }
                  }}
                  placeholder={
                    authModal === 'admin_login'
                      ? '請輸入管理者密碼'
                      : '請輸入 4 碼數字（例如 0815）'
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              {authError && (
                <div className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {authError}
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAuthModal(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={authSubmitting}
                  className={`rounded-xl px-5 py-2 text-sm font-semibold text-white disabled:opacity-50 cursor-pointer ${authModal === 'admin_login'
                    ? 'bg-slate-900 hover:bg-slate-800'
                    : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                >
                  {authSubmitting
                    ? '處理中...'
                    : authModal === 'member_register'
                      ? '完成註冊'
                      : '登入'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Member Change Password Modal */}
      {showMemberPwModal && state.currentMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <KeyRound className="h-5 w-5 text-emerald-600" />
                修改個人密碼
              </h3>
              <button
                onClick={() => setShowMemberPwModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              團員：{state.currentMember.name}（請輸入 4 碼數字）
            </p>
            <form onSubmit={handleMemberChangePassword} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">目前 4 碼密碼</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={memCurPw}
                  onChange={(e) => setMemCurPw(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">新密碼（4 碼數字）</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={memNewPw}
                  onChange={(e) => setMemNewPw(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">確認新密碼（4 碼數字）</label>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={memConfirmPw}
                  onChange={(e) => setMemConfirmPw(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMemberPwModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={pwSubmitting}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  更新密碼
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 px-1 py-1.5 backdrop-blur-sm lg:hidden">
        {(() => {
          const mobileItems = [
            { key: 'wednesday' as TabKey, label: '報名表', icon: CalendarCheck },
            { key: 'dashboard' as TabKey, label: '總覽', icon: LayoutDashboard },
            { key: 'shuttles' as TabKey, label: '羽球庫存', icon: ShuttlecockIcon },
            ...(messageBoardEnabled || state.isAdmin
              ? [{ key: 'messages' as TabKey, label: '留言板', icon: MessageSquare }]
              : []),
            { key: 'members' as TabKey, label: '團員', icon: Users },
          ];
          return (
            <div
              className={`mx-auto grid max-w-lg gap-0.5 ${mobileItems.length === 5 ? 'grid-cols-5' : 'grid-cols-4'
                }`}
            >
              {mobileItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    onClick={() => handleNavigate(item.key)}
                    className={`flex flex-col items-center justify-center rounded-xl py-1 text-[11px] font-semibold transition cursor-pointer ${active
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'text-slate-500 hover:text-slate-800'
                      }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span className="mt-0.5 whitespace-nowrap">{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })()}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed inset-x-3 bottom-20 z-50 mx-auto max-w-sm sm:inset-x-auto sm:right-4 sm:bottom-4">
          <div
            className={`flex items-center gap-2.5 rounded-xl px-4 py-3 text-sm font-medium text-white shadow-lg ${toast.type === 'error' ? 'bg-rose-600' : 'bg-slate-900'
              }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
            )}
            <span>{toast.msg}</span>
          </div>
        </div>
      )}
    </div>
  );
}
