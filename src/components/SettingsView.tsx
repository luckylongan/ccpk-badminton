import React, { useState } from 'react';
import {
  Sliders,
  KeyRound,
  Download,
  Upload,
  RotateCcw,
  Save,
  Calculator,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
  EyeOff,
} from 'lucide-react';
import { AppState, ClubSettings } from '../types';
import { apiRequest, formatMoney, setStoredToken } from '../api';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onRequireLogin: () => void;
}

export const SettingsView: React.FC<Props> = ({
  state,
  onStateChange,
  notify,
  onRequireLogin,
}) => {
  const [form, setForm] = useState<ClubSettings>(state.settings);
  const [applyToExisting, setApplyToExisting] = useState(true);
  const [expandOneHour, setExpandOneHour] = useState(false);
  const [busy, setBusy] = useState(false);

  // Password form
  const [curPw, setCurPw] = useState('');
  const [newPw, setNewPw] = useState('');
  const [confirmPw, setConfirmPw] = useState('');

  if (!state.isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">後台設定需管理者登入</h2>
        <p className="mt-1 text-sm text-slate-500">
          請先登入管理者帳號，即可修改費率、頻率、場地基準與變更密碼。
        </p>
        <button
          onClick={onRequireLogin}
          className="mt-5 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
        >
          立即登入管理者
        </button>
      </div>
    );
  }

  // Live preview calculations (2-hour active plan)
  const singleCourtFee = form.court.hourlyRate * form.court.hoursPerSession;
  const sharePerPerson = Math.floor(singleCourtFee / Math.max(1, form.court.playersPerCourt));

  const qTotal = form.plans.quarterly.months * form.plans.quarterly.sessionsPerMonth;
  const qBaseCourt = sharePerPerson * qTotal;
  const qPerSession = qTotal > 0 ? Math.floor(form.plans.quarterly.price / qTotal) : 0;
  const qSurplus = form.plans.quarterly.price - qBaseCourt;

  const mTotal = form.plans.monthly.months * form.plans.monthly.sessionsPerMonth;
  const mBaseCourt = sharePerPerson * mTotal;
  const mPerSession = mTotal > 0 ? Math.floor(form.plans.monthly.price / mTotal) : 0;
  const mSurplus = form.plans.monthly.price - mBaseCourt;

  const dSurplus = form.plans.dropin.price - sharePerPerson;

  // Live preview calculations (1-hour reserved plan - hidden by default)
  const oh = form.oneHourPricing;
  const ohCourtFee = oh.court.hourlyRate * oh.court.hoursPerSession;
  const ohShare = Math.floor(ohCourtFee / Math.max(1, oh.court.playersPerCourt));
  const ohQTotal = oh.plans.quarterly.months * oh.plans.quarterly.sessionsPerMonth;
  const ohQBase = ohShare * ohQTotal;
  const ohQPer = ohQTotal > 0 ? Math.floor(oh.plans.quarterly.price / ohQTotal) : 0;
  const ohMTotal = oh.plans.monthly.months * oh.plans.monthly.sessionsPerMonth;
  const ohMBase = ohShare * ohMTotal;
  const ohMPer = ohMTotal > 0 ? Math.floor(oh.plans.monthly.price / ohMTotal) : 0;

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/settings', {
        method: 'PUT',
        body: {
          ...form,
          applyMaxLeavesToExisting: applyToExisting,
        },
      });
      onStateChange(next);
      setForm(next.settings);
      notify('後台費率、頻率與社團設定已成功儲存！');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '儲存失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPw !== confirmPw) {
      notify('兩次輸入的新密碼不一致', 'error');
      return;
    }
    if (newPw.length < 4) {
      notify('新密碼至少需 4 個字元', 'error');
      return;
    }
    setBusy(true);
    try {
      const res = await apiRequest<{ ok: boolean; token?: string }>('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword: curPw, newPassword: newPw },
      });
      if (res.token) setStoredToken(res.token);
      setCurPw('');
      setNewPw('');
      setConfirmPw('');
      notify('管理者密碼已成功更新！');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '密碼變更失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleExportBackup = async () => {
    try {
      const data = await apiRequest<unknown>('/api/backup/export');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ccpk-badminton-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify('已下載社團資料 JSON 備份檔');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '匯出失敗', 'error');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const next = await apiRequest<AppState>('/api/backup/import', {
        method: 'POST',
        body: parsed,
      });
      onStateChange(next);
      setForm(next.settings);
      notify('已成功還原備份資料！');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '匯入失敗，請確認檔案格式', 'error');
    } finally {
      e.target.value = '';
    }
  };

  const handleResetDemo = async () => {
    if (!window.confirm('確定要重設為初始範例資料嗎？（管理者密碼會保留，但現有帳目與團員會被覆蓋）')) {
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/backup/reset', { method: 'POST' });
      onStateChange(next);
      setForm(next.settings);
      notify('已重設為預設範例資料');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '重設失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">管理者後台參數設定</h2>
        <p className="mt-1 text-sm text-slate-500">
          季打、月打、零打的所有價錢、頻率、請假上限與場地基準皆可於此即時修正。
        </p>
      </div>

      <form onSubmit={handleSaveSettings} className="space-y-6">
        {/* Club Info & Court Base */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Sliders className="h-4 w-4 text-emerald-600" />
              社團基本資訊
            </h3>
            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">社團名稱</label>
                <input
                  type="text"
                  value={form.clubName}
                  onChange={(e) => setForm({ ...form, clubName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">固定打球時間</label>
                <input
                  type="text"
                  value={form.playTime}
                  onChange={(e) => setForm({ ...form, playTime: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">打球地點</label>
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm"
                />
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={form.messageBoardEnabled !== false}
                  onChange={(e) =>
                    setForm({ ...form, messageBoardEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600"
                />
                開啟留言板功能（取消勾選即關閉留言板，一般球友將隱藏分頁且無法留言）
              </label>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <Calculator className="h-4 w-4 text-emerald-600" />
              目前啟用：2 小時場地費基準設定
            </h3>
            <div className="mt-4 grid grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  場地每小時費用 ($)
                </label>
                <input
                  type="number"
                  min={0}
                  value={form.court.hourlyRate}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      court: { ...form.court, hourlyRate: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">每次租借時數</label>
                <input
                  type="number"
                  min={0.5}
                  step={0.5}
                  value={form.court.hoursPerSession}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      court: { ...form.court, hoursPerSession: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  每面場地分攤人數
                </label>
                <input
                  type="number"
                  min={1}
                  value={form.court.playersPerCourt}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      court: { ...form.court, playersPerCourt: Number(e.target.value) },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  每次預設租幾面場（1 或 2）
                </label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  {[1, 2].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() =>
                        setForm({
                          ...form,
                          court: { ...form.court, defaultCourts: num },
                        })
                      }
                      className={`rounded-xl border py-2 text-xs font-bold cursor-pointer ${
                        form.court.defaultCourts === num
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {num} 面場地
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <div className="mt-4 rounded-xl bg-slate-50 p-3 text-xs text-slate-700">
              即時算式：單面場地 {form.court.hourlyRate} × {form.court.hoursPerSession} ={' '}
              <strong>{formatMoney(singleCourtFee)}</strong>（2面{' '}
              <strong>{formatMoney(singleCourtFee * 2)}</strong>）｜ {singleCourtFee} ÷{' '}
              {form.court.playersPerCourt} 人 = <strong>{formatMoney(sharePerPerson)} / 人次</strong>
            </div>
          </div>
        </div>

        {/* 3 Plans Editable Settings (2-Hour Active) */}
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          {/* Quarterly */}
          <div className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-xs font-bold text-emerald-800">
                季打設定（2小時）
              </span>
              <span className="text-xs text-slate-500">預收制</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">週期月數</label>
                <input
                  type="number"
                  min={1}
                  value={form.plans.quarterly.months}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        quarterly: { ...form.plans.quarterly, months: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">每月次數</label>
                <input
                  type="number"
                  min={1}
                  value={form.plans.quarterly.sessionsPerMonth}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        quarterly: {
                          ...form.plans.quarterly,
                          sessionsPerMonth: Number(e.target.value),
                        },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">每季收費 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={form.plans.quarterly.price}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        quarterly: { ...form.plans.quarterly, price: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-emerald-300 bg-emerald-50/40 px-3 py-1.5 text-sm font-bold text-emerald-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">最多請假次數</label>
                <input
                  type="number"
                  min={0}
                  value={form.plans.quarterly.maxLeaves}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        quarterly: { ...form.plans.quarterly, maxLeaves: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
            </div>
            <div className="mt-4 space-y-1 rounded-xl bg-emerald-50/70 p-3 text-xs text-emerald-900">
              <div>
                • {form.plans.quarterly.months} 個月 × {form.plans.quarterly.sessionsPerMonth} ={' '}
                <strong>{qTotal} 次</strong>，純場地約 <strong>{formatMoney(qBaseCourt)}</strong>
              </div>
              <div>
                • 預收 <strong>{formatMoney(form.plans.quarterly.price)}</strong>（每次約{' '}
                <strong>{formatMoney(qPerSession)}</strong> 含球）
              </div>
              <div>
                • 每季多收 <strong>+{formatMoney(qSurplus)}</strong> 歸入買球公費
              </div>
              <div>• 最多請假 {form.plans.quarterly.maxLeaves} 次，自動展延下次收費日</div>
            </div>
          </div>

          {/* Monthly */}
          <div className="rounded-2xl border border-sky-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-sky-100 px-3 py-0.5 text-xs font-bold text-sky-800">
                月打設定（2小時）
              </span>
              <span className="text-xs text-slate-500">預收制</span>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">週期月數</label>
                <input
                  type="number"
                  min={1}
                  value={form.plans.monthly.months}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        monthly: { ...form.plans.monthly, months: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">每月次數</label>
                <input
                  type="number"
                  min={1}
                  value={form.plans.monthly.sessionsPerMonth}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        monthly: {
                          ...form.plans.monthly,
                          sessionsPerMonth: Number(e.target.value),
                        },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">每月收費 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={form.plans.monthly.price}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        monthly: { ...form.plans.monthly, price: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-sky-300 bg-sky-50/40 px-3 py-1.5 text-sm font-bold text-sky-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">最多請假次數</label>
                <input
                  type="number"
                  min={0}
                  value={form.plans.monthly.maxLeaves}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        monthly: { ...form.plans.monthly, maxLeaves: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold"
                />
              </div>
            </div>
            <div className="mt-4 space-y-1 rounded-xl bg-sky-50/70 p-3 text-xs text-sky-900">
              <div>
                • {form.plans.monthly.months} 個月 × {form.plans.monthly.sessionsPerMonth} ={' '}
                <strong>{mTotal} 次</strong>，純場地約 <strong>{formatMoney(mBaseCourt)}</strong>
              </div>
              <div>
                • 預收 <strong>{formatMoney(form.plans.monthly.price)}</strong>（每次約{' '}
                <strong>{formatMoney(mPerSession)}</strong> 含球）
              </div>
              <div>
                • 每月多收 <strong>+{formatMoney(mSurplus)}</strong> 歸入買球公費
              </div>
              <div>• 最多請假 {form.plans.monthly.maxLeaves} 次，自動展延下次收費日</div>
            </div>
          </div>

          {/* Drop-in */}
          <div className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-amber-100 px-3 py-0.5 text-xs font-bold text-amber-800">
                零打設定（2小時）
              </span>
              <span className="text-xs text-slate-500">單次收費</span>
            </div>
            <div className="mt-4 space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">每次零打收費 ($)</label>
                <input
                  type="number"
                  min={0}
                  value={form.plans.dropin.price}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      plans: {
                        ...form.plans,
                        dropin: { ...form.plans.dropin, price: Number(e.target.value) },
                      },
                    })
                  }
                  className="mt-1 w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3 py-2 text-base font-bold text-amber-900"
                />
              </div>
            </div>
            <div className="mt-4 space-y-1 rounded-xl bg-amber-50/70 p-3 text-xs text-amber-900">
              <div>
                • 單次收費：<strong>{formatMoney(form.plans.dropin.price)}</strong>
              </div>
              <div>• 場地均攤參考：{formatMoney(sharePerPerson)} / 次</div>
              <div>
                • 多收 <strong>+{formatMoney(dSurplus)}</strong> / 次，全數作為買球公費！
              </div>
            </div>
          </div>
        </div>

        {/* Hidden / Reserved 1-Hour Pricing Plan */}
        <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/80 p-5">
          <button
            type="button"
            onClick={() => setExpandOneHour(!expandOneHour)}
            className="flex w-full items-center justify-between text-left cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <EyeOff className="h-4 w-4 text-slate-500" />
              <div>
                <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
                  <span>1 小時計費方案（預留功能）</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      oh.enabled
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {oh.enabled ? '已顯示啟用' : '目前已隱藏停用'}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  預設隱藏不在前台顯示，需要時可展開預先設定 1 小時場地與季打／月打／零打價格。
                </p>
              </div>
            </div>
            {expandOneHour ? (
              <ChevronUp className="h-5 w-5 text-slate-500" />
            ) : (
              <ChevronDown className="h-5 w-5 text-slate-500" />
            )}
          </button>

          {expandOneHour && (
            <div className="mt-5 space-y-4 border-t border-slate-200 pt-4">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={oh.enabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      oneHourPricing: { ...oh, enabled: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300 text-emerald-600"
                />
                啟用 1 小時計費方案（開啟後將於總覽顯示 1 小時費率，並在報名表開放勾選「前一小時／後一小時」）
              </label>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-bold text-slate-700">1 小時場地基準</div>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <label className="text-slate-500">每小時費用 ($)</label>
                      <input
                        type="number"
                        value={oh.court.hourlyRate}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            oneHourPricing: {
                              ...oh,
                              court: { ...oh.court, hourlyRate: Number(e.target.value) },
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1 font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-slate-500">分攤人數</label>
                      <input
                        type="number"
                        value={oh.court.playersPerCourt}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            oneHourPricing: {
                              ...oh,
                              court: { ...oh.court, playersPerCourt: Number(e.target.value) },
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1 font-bold"
                      />
                    </div>
                    <div className="text-slate-500">
                      單面 {formatMoney(ohCourtFee)} ÷ {oh.court.playersPerCourt} ={' '}
                      <strong>{formatMoney(ohShare)}/次</strong>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-white p-4">
                  <div className="text-xs font-bold text-emerald-800">季打 (1小時)</div>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <label className="text-slate-500">每季收費 ($)</label>
                      <input
                        type="number"
                        value={oh.plans.quarterly.price}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            oneHourPricing: {
                              ...oh,
                              plans: {
                                ...oh.plans,
                                quarterly: { ...oh.plans.quarterly, price: Number(e.target.value) },
                              },
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1 font-bold"
                      />
                    </div>
                    <div className="text-slate-500">
                      {ohQTotal} 次場地約 {formatMoney(ohQBase)} ・ 每次約 {formatMoney(ohQPer)} 含球
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-sky-200 bg-white p-4">
                  <div className="text-xs font-bold text-sky-800">月打 (1小時)</div>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <label className="text-slate-500">每月收費 ($)</label>
                      <input
                        type="number"
                        value={oh.plans.monthly.price}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            oneHourPricing: {
                              ...oh,
                              plans: {
                                ...oh.plans,
                                monthly: { ...oh.plans.monthly, price: Number(e.target.value) },
                              },
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1 font-bold"
                      />
                    </div>
                    <div className="text-slate-500">
                      {ohMTotal} 次場地約 {formatMoney(ohMBase)} ・ 每次約 {formatMoney(ohMPer)} 含球
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-amber-200 bg-white p-4">
                  <div className="text-xs font-bold text-amber-800">零打 (1小時)</div>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <label className="text-slate-500">單次收費 ($)</label>
                      <input
                        type="number"
                        value={oh.plans.dropin.price}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            oneHourPricing: {
                              ...oh,
                              plans: {
                                ...oh.plans,
                                dropin: { ...oh.plans.dropin, price: Number(e.target.value) },
                              },
                            },
                          })
                        }
                        className="mt-0.5 w-full rounded-lg border border-slate-200 px-2.5 py-1 font-bold"
                      />
                    </div>
                    <div className="text-slate-500">
                      預估公費 +{formatMoney(oh.plans.dropin.price - ohShare)} / 次
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={applyToExisting}
              onChange={(e) => setApplyToExisting(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600"
            />
            同步將新的週期次數與請假上限套用至現有季打/月打團員
          </label>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <Save className="h-4 w-4" />
            儲存所有費率與參數設定
          </button>
        </div>
      </form>

      {/* Password & Data Management */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={handleChangePassword}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <KeyRound className="h-4 w-4 text-emerald-600" />
            變更管理者密碼
          </h3>
          <p className="mt-1 text-xs text-slate-500">定期更新密碼以保護公費帳本與後台設定安全</p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">目前密碼</label>
              <input
                type="password"
                required
                value={curPw}
                onChange={(e) => setCurPw(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700">新密碼</label>
                <input
                  type="password"
                  required
                  value={newPw}
                  onChange={(e) => setNewPw(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">確認新密碼</label>
                <input
                  type="password"
                  required
                  value={confirmPw}
                  onChange={(e) => setConfirmPw(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-xl bg-slate-900 px-5 py-2 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              更新管理者密碼
            </button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-slate-900">資料備份與還原</h3>
          <p className="mt-1 text-xs text-slate-500">
            所有資料皆已自動存檔於伺服器本地 JSON 資料庫，可隨時匯出備份或匯入還原。
          </p>
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <Download className="h-4 w-4 text-emerald-600" />
              匯出 JSON 備份
            </button>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-4 w-4 text-sky-600" />
              匯入備份檔還原
              <input type="file" accept=".json" onChange={handleImportBackup} className="hidden" />
            </label>

            <button
              type="button"
              disabled={busy}
              onClick={handleResetDemo}
              className="inline-flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              重設範例資料
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
