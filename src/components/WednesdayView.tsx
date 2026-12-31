import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  UserPlus,
  CheckCircle2,
  CalendarOff,
  XCircle,
  Trash2,
  RefreshCw,
  DollarSign,
  MapPin,
  Clock,
  Building2,
} from 'lucide-react';
import { AppState, TimeSlot } from '../types';
import {
  apiRequest,
  addDaysToDateStr,
  formatMoney,
  getWeekdayLabel,
  planBadgeClass,
  planLabel,
} from '../api';
import { LeavesView } from './LeavesView';

interface Props {
  state: AppState;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onOpenMemberLogin: () => void;
  onOpenMemberRegister: () => void;
}

export const WednesdayView: React.FC<Props> = ({
  state,
  selectedDate,
  onSelectDate,
  onStateChange,
  notify,
  onOpenMemberLogin,
  onOpenMemberRegister,
}) => {
  const { sessions, members, settings, isAdmin, currentMember } = state;
  const currentSession = sessions.find((s) => s.date === selectedDate) || null;

  const [subTab, setSubTab] = useState<'signup' | 'leave'>('signup');

  // Quick registration state
  const [regName, setRegName] = useState(currentMember?.name || '');
  const [regPlan, setRegPlan] = useState<'dropin' | 'quarterly' | 'monthly'>('dropin');
  const [regFirstHour, setRegFirstHour] = useState(true);
  const [regSecondHour, setRegSecondHour] = useState(true);
  const [regNote, setRegNote] = useState('');
  const [regDropinPaid, setRegDropinPaid] = useState(false);
  const [busy, setBusy] = useState(false);

  const oneHourEnabled = Boolean(settings.oneHourPricing?.enabled);
  const selectedTimeSlot: TimeSlot = !oneHourEnabled
    ? 'full'
    : regFirstHour && regSecondHour
      ? 'full'
      : regFirstHour
        ? 'first_hour'
        : 'second_hour';

  const currentDropinPricePreview =
    oneHourEnabled && selectedTimeSlot !== 'full'
      ? settings.oneHourPricing.plans.dropin.price
      : settings.plans.dropin.price;

  const toggleFirstHour = (checked: boolean) => {
    if (!checked && !regSecondHour) return; // at least one hour must stay checked
    setRegFirstHour(checked);
  };

  const toggleSecondHour = (checked: boolean) => {
    if (!checked && !regFirstHour) return; // at least one hour must stay checked
    setRegSecondHour(checked);
  };

  useEffect(() => {
    if (currentMember && !regName) {
      setRegName(currentMember.name);
      setRegPlan(currentMember.planType);
    }
  }, [currentMember, regName]);

  const ensureSession = async (date: string) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/sessions/ensure', {
        method: 'POST',
        body: { date },
      });
      onStateChange(next);
      notify(`已建立 ${date} 報名表並自動帶入季打/月打固定成員`);
    } catch (e: unknown) {
      notify(e instanceof Error ? e.message : '操作失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickCourtCount = async (count: 1 | 2) => {
    if (!currentSession || !isAdmin) return;
    const newFee = count * currentSession.courtHourlyRate * currentSession.courtHours;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}`, {
        method: 'PUT',
        body: {
          courtCount: count,
          courtFee: newFee,
        },
      });
      onStateChange(next);
      notify(`已切換為租用 ${count} 面場地（場地費 ${formatMoney(newFee)}）`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!regName.trim()) {
      notify('請輸入報名姓名', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}/register`, {
        method: 'POST',
        body: {
          name: regName.trim(),
          planType: regPlan,
          timeSlot: selectedTimeSlot,
          note: regNote.trim(),
          dropinPaid: regDropinPaid,
        },
      });
      onStateChange(next);
      setRegName(currentMember ? currentMember.name : '');
      setRegNote('');
      setRegDropinPaid(false);
      setRegFirstHour(true);
      setRegSecondHour(true);
      const slotLabel =
        selectedTimeSlot === 'first_hour'
          ? '（前一小時）'
          : selectedTimeSlot === 'second_hour'
            ? '（後一小時）'
            : '';
      notify(`已成功為「${regName.trim()}」登記 ${selectedDate} 打球${slotLabel}！`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '報名失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleTimeSlotChange = async (regId: string, timeSlot: TimeSlot) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${selectedDate}/registrations/${regId}`,
        {
          method: 'PUT',
          body: { timeSlot },
        }
      );
      onStateChange(next);
      const label =
        timeSlot === 'first_hour'
          ? '前一小時'
          : timeSlot === 'second_hour'
            ? '後一小時'
            : '全程 2 小時';
      notify(`已更新打球時段為「${label}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新時段失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    regId: string,
    status: 'attending' | 'leave' | 'absent' | 'cancelled',
    memberName: string
  ) => {
    let leaveReason = '';
    if (status === 'leave') {
      const prompted = window.prompt(
        `請輸入「${memberName}」在 ${selectedDate} 的請假原因（可留空）：`,
        '臨時有事'
      );
      if (prompted === null) return;
      leaveReason = prompted;
    }
    if (status === 'cancelled') {
      if (
        !window.confirm(
          `確定要取消「${memberName}」本場零打報名嗎？（取消後將對一般球友隱藏，僅管理者保留紀錄）`
        )
      ) {
        return;
      }
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${selectedDate}/registrations/${regId}`,
        {
          method: 'PUT',
          body: { status, leaveReason },
        }
      );
      onStateChange(next);
      notify(
        status === 'leave'
          ? `已為 ${memberName} 登記請假，符合額度者將自動展延下次收費日！`
          : status === 'cancelled'
            ? `已取消 ${memberName} 本場零打報名`
            : `已更新 ${memberName} 狀態`
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleDropinPaid = async (regId: string, paid: boolean) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${selectedDate}/registrations/${regId}`,
        {
          method: 'PUT',
          body: { dropinPaid: paid },
        }
      );
      onStateChange(next);
      notify(paid ? '已標記零打收款（計入買球公費）' : '已改為未收款');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveReg = async (regId: string) => {
    if (!window.confirm('確定要從本週名單移除此筆報名嗎？')) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${selectedDate}/registrations/${regId}`,
        { method: 'DELETE' }
      );
      onStateChange(next);
      notify('已移除報名紀錄');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSyncMembers = async () => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}/sync-members`, {
        method: 'POST',
      });
      onStateChange(next);
      notify('已補齊所有活躍季打/月打成員');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '同步失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const attendingRegs = currentSession?.registrations.filter((r) => r.status === 'attending') || [];
  const leaveRegs = currentSession?.registrations.filter((r) => r.status === 'leave') || [];
  const cancelledRegs =
    currentSession?.registrations.filter((r) => r.status === 'cancelled') || [];
  const firstHourCount = attendingRegs.filter(
    (r) => !r.timeSlot || r.timeSlot === 'full' || r.timeSlot === 'first_hour'
  ).length;
  const secondHourCount = attendingRegs.filter(
    (r) => !r.timeSlot || r.timeSlot === 'full' || r.timeSlot === 'second_hour'
  ).length;

  return (
    <div className="space-y-5">
      {/* Mode Switcher: 報名打球 vs 請假與展延 */}
      <div className="grid grid-cols-2 gap-2 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setSubTab('signup')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition cursor-pointer ${
            subTab === 'signup'
              ? 'bg-emerald-600 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <UserPlus className="h-4 w-4" />
          報名打球
        </button>
        <button
          type="button"
          onClick={() => setSubTab('leave')}
          className={`inline-flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition cursor-pointer ${
            subTab === 'leave'
              ? 'bg-amber-500 text-white shadow-xs'
              : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
          }`}
        >
          <CalendarOff className="h-4 w-4" />
          請假與展延
        </button>
      </div>

      {subTab === 'leave' ? (
        <LeavesView
          state={state}
          onStateChange={onStateChange}
          notify={notify}
          onOpenMemberLogin={onOpenMemberLogin}
          onOpenMemberRegister={onOpenMemberRegister}
        />
      ) : (
        <>
          {/* Date Navigation Bar */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="text-xl font-bold text-slate-900">{settings.clubName} 報名表</h2>
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5 text-emerald-600" />
                  {settings.playTime}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                  {currentSession?.courtNote || settings.location}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() => onSelectDate(addDaysToDateStr(selectedDate, -7))}
                className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:flex-none sm:text-sm cursor-pointer"
              >
                <ChevronLeft className="h-4 w-4" />
                上週三
              </button>

              <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5">
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => e.target.value && onSelectDate(e.target.value)}
                  className="bg-transparent text-xs font-bold text-emerald-900 outline-none sm:text-sm"
                />
                <span className="whitespace-nowrap rounded-md bg-emerald-600 px-1.5 py-0.5 text-xs font-semibold text-white">
                  {getWeekdayLabel(selectedDate)}
                </span>
              </div>

              <button
                onClick={() => onSelectDate(addDaysToDateStr(selectedDate, 7))}
                className="inline-flex flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 sm:flex-none sm:text-sm cursor-pointer"
              >
                下週三
                <ChevronRight className="h-4 w-4" />
              </button>

              <button
                onClick={() => onSelectDate(state.nearestWednesday)}
                className="w-full whitespace-nowrap rounded-xl border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 sm:w-auto cursor-pointer"
              >
                回到本週三
              </button>
            </div>
          </div>

          {/* Existing Sessions Pills */}
          {sessions.length > 0 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <span className="shrink-0 text-xs font-medium text-slate-500">已建立場次：</span>
              {sessions.map((s) => (
                <button
                  key={s.id}
                  onClick={() => onSelectDate(s.date)}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    s.date === selectedDate
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
                  }`}
                >
                  {s.date} ({s.courtCount}面・
                  {s.registrations.filter((r) => r.status === 'attending').length}人)
                </button>
              ))}
            </div>
          )}

          {!currentSession ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
              <p className="text-lg font-semibold text-slate-800">
                {selectedDate}（{getWeekdayLabel(selectedDate)}）尚未建立報名名單
              </p>
              <p className="mt-1 text-sm text-slate-500">
                點擊下方按鈕即可開啟此週三報名表，並自動帶入所有活躍的季打、月打固定成員！
              </p>
              <button
                disabled={busy}
                onClick={() => ensureSession(selectedDate)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <UserPlus className="h-4 w-4" />
                開啟 {selectedDate} 報名表
              </button>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Compact Court Status Strip */}
              <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                    <Building2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold text-slate-900">
                      本場租用 {currentSession.courtCount} 面場地
                    </div>
                    <div className="text-xs text-slate-500">
                      出席 {attendingRegs.length} 人 ・ 請假 {leaveRegs.length} 人
                      {isAdmin && cancelledRegs.length > 0 && (
                        <span className="ml-1.5 text-slate-400">
                          ・ 零打取消 {cancelledRegs.length} 人
                        </span>
                      )}
                      {oneHourEnabled && (
                        <span className="ml-1.5 font-medium text-emerald-700">
                          （前1小時 {firstHourCount} 人 ・ 後1小時 {secondHourCount} 人）
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {isAdmin && (
                  <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:inline-flex sm:w-auto">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickCourtCount(1)}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        currentSession.courtCount === 1
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      1 面 ({formatMoney(currentSession.courtHourlyRate * currentSession.courtHours)})
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleQuickCourtCount(2)}
                      className={`whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-bold transition cursor-pointer ${
                        currentSession.courtCount === 2
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      2 面 (
                      {formatMoney(2 * currentSession.courtHourlyRate * currentSession.courtHours)})
                    </button>
                  </div>
                )}
              </div>

              {/* Quick Signup Card */}
              <form
                onSubmit={handleRegister}
                className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-base font-bold text-emerald-950">
                    <UserPlus className="h-4 w-4 text-emerald-700" />
                    快速人名註冊 / 零打報名（{selectedDate}）
                  </h3>
                  <span className="text-xs font-medium text-emerald-700">
                    零打：{formatMoney(currentDropinPricePreview)} / 次
                    {oneHourEnabled && selectedTimeSlot !== 'full' && '（1小時）'}
                  </span>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <input
                      type="text"
                      list="club-members-datalist"
                      placeholder="輸入球友姓名"
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
                    />
                    <datalist id="club-members-datalist">
                      {members.map((m) => (
                        <option key={m.id} value={m.name} />
                      ))}
                    </datalist>
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      value={regPlan}
                      onChange={(e) =>
                        setRegPlan(e.target.value as 'dropin' | 'quarterly' | 'monthly')
                      }
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    >
                      <option value="dropin">
                        零打 ({formatMoney(currentDropinPricePreview)})
                      </option>
                      <option value="quarterly">季打團員</option>
                      <option value="monthly">月打團員</option>
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      placeholder="備註（選填）"
                      value={regNote}
                      onChange={(e) => setRegNote(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-emerald-500"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      disabled={busy}
                      className="w-full rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                    >
                      報名
                    </button>
                  </div>
                </div>

                {oneHourEnabled && (
                  <div className="mt-3 flex flex-wrap items-center gap-2.5 rounded-xl border border-emerald-200/80 bg-white/90 px-3.5 py-2.5 text-xs">
                    <span className="font-bold text-slate-700">選擇打球時段：</span>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:border-emerald-300">
                      <input
                        type="checkbox"
                        checked={regFirstHour}
                        onChange={(e) => toggleFirstHour(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                      />
                      前一小時
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 font-semibold text-slate-800 hover:border-emerald-300">
                      <input
                        type="checkbox"
                        checked={regSecondHour}
                        onChange={(e) => toggleSecondHour(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-600"
                      />
                      後一小時
                    </label>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-emerald-800">
                      {selectedTimeSlot === 'full'
                        ? '目前：全程 2 小時'
                        : selectedTimeSlot === 'first_hour'
                          ? '目前：只打前一小時'
                          : '目前：只打後一小時'}
                    </span>
                  </div>
                )}

                {isAdmin && regPlan === 'dropin' && (
                  <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-emerald-900">
                    <input
                      type="checkbox"
                      checked={regDropinPaid}
                      onChange={(e) => setRegDropinPaid(e.target.checked)}
                      className="rounded border-emerald-400 text-emerald-600"
                    />
                    現場已收零打費 {formatMoney(currentDropinPricePreview)}
                  </label>
                )}
              </form>

              {/* Roster List */}
              <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">本場次名單</h3>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                      出席 {attendingRegs.length} 人
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                      請假 {leaveRegs.length} 人
                    </span>
                    {isAdmin && cancelledRegs.length > 0 && (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                        已取消 {cancelledRegs.length} 人（僅管理可見）
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {!isAdmin && !currentMember && (
                      <button
                        onClick={onOpenMemberLogin}
                        className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                      >
                        團員登入以自行請假
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        disabled={busy}
                        onClick={handleSyncMembers}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        補齊季/月打名單
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-100">
                  {currentSession.registrations.length === 0 ? (
                    <div className="p-8 text-center text-sm text-slate-500">
                      尚無人報名，請使用上方表單輸入名字報名！
                    </div>
                  ) : (
                    currentSession.registrations.map((reg, idx) => {
                      const memberInfo = reg.memberId
                        ? members.find((m) => m.id === reg.memberId)
                        : null;
                      const isSelf = Boolean(
                        currentMember && reg.memberId && currentMember.id === reg.memberId
                      );
                      const canToggleStatus = isAdmin || isSelf;

                      return (
                        <div
                          key={reg.id}
                          className={`flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between ${
                            reg.status === 'cancelled'
                              ? 'bg-slate-100/80 opacity-65'
                              : isSelf
                                ? 'bg-sky-50/50'
                                : reg.status === 'leave'
                                  ? 'bg-amber-50/40'
                                  : reg.status === 'absent'
                                    ? 'bg-slate-50/70 opacity-70'
                                    : ''
                          }`}
                        >
                          <div className="flex items-start gap-3">
                            <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600">
                              {idx + 1}
                            </span>
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`font-semibold text-slate-900 ${
                                    reg.status === 'cancelled' ? 'line-through text-slate-500' : ''
                                  }`}
                                >
                                  {reg.name}
                                  {isSelf && (
                                    <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                                      本人
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${planBadgeClass(
                                    reg.planType
                                  )}`}
                                >
                                  {planLabel(reg.planType)}
                                </span>
                                {reg.status === 'cancelled' && (
                                  <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                                    已取消（僅管理者可見）
                                  </span>
                                )}
                                {(oneHourEnabled || (reg.timeSlot && reg.timeSlot !== 'full')) && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      reg.timeSlot === 'first_hour'
                                        ? 'bg-indigo-100 text-indigo-800'
                                        : reg.timeSlot === 'second_hour'
                                          ? 'bg-cyan-100 text-cyan-800'
                                          : 'bg-slate-100 text-slate-600'
                                    }`}
                                  >
                                    {reg.timeSlot === 'first_hour'
                                      ? '前一小時'
                                      : reg.timeSlot === 'second_hour'
                                        ? '後一小時'
                                        : '全程2hr'}
                                  </span>
                                )}
                                {isAdmin && reg.planType === 'dropin' && reg.status !== 'cancelled' && (
                                  <span
                                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                                      reg.dropinPaid
                                        ? 'bg-emerald-100 text-emerald-800'
                                        : 'bg-rose-100 text-rose-700'
                                    }`}
                                  >
                                    {formatMoney(reg.dropinFee)} {reg.dropinPaid ? '已收' : '未收'}
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                                {(isAdmin || isSelf) &&
                                  memberInfo &&
                                  memberInfo.planType !== 'dropin' && (
                                    <>
                                      <span>
                                        請假額度：{memberInfo.extendedWeeks}/
                                        {memberInfo.cycleMaxLeaves} 次
                                      </span>
                                      {memberInfo.nextPaymentDate && (
                                        <span>下次收費：{memberInfo.nextPaymentDate}</span>
                                      )}
                                    </>
                                  )}
                                {reg.note && <span className="text-slate-600">備註：{reg.note}</span>}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {canToggleStatus && oneHourEnabled && reg.status === 'attending' && (
                              <select
                                disabled={busy}
                                value={reg.timeSlot || 'full'}
                                onChange={(e) =>
                                  handleTimeSlotChange(reg.id, e.target.value as TimeSlot)
                                }
                                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 outline-none focus:border-emerald-500"
                              >
                                <option value="full">全程 2 小時</option>
                                <option value="first_hour">前一小時</option>
                                <option value="second_hour">後一小時</option>
                              </select>
                            )}

                            {canToggleStatus ? (
                              <>
                                <button
                                  disabled={busy}
                                  onClick={() => handleStatusChange(reg.id, 'attending', reg.name)}
                                  className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                    reg.status === 'attending'
                                      ? 'bg-emerald-600 text-white shadow-xs'
                                      : 'border border-slate-200 bg-white text-slate-600 hover:bg-emerald-50'
                                  }`}
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  出席
                                </button>

                                {reg.planType === 'dropin' ? (
                                  <button
                                    disabled={busy}
                                    onClick={() =>
                                      handleStatusChange(reg.id, 'cancelled', reg.name)
                                    }
                                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                      reg.status === 'cancelled'
                                        ? 'bg-rose-600 text-white shadow-xs'
                                        : 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                    }`}
                                  >
                                    <XCircle className="h-3.5 w-3.5" />
                                    取消報名
                                  </button>
                                ) : (
                                  <button
                                    disabled={busy}
                                    onClick={() => handleStatusChange(reg.id, 'leave', reg.name)}
                                    className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                      reg.status === 'leave'
                                        ? 'bg-amber-500 text-white shadow-xs'
                                        : 'border border-slate-200 bg-white text-slate-600 hover:bg-amber-50'
                                    }`}
                                  >
                                    <CalendarOff className="h-3.5 w-3.5" />
                                    請假
                                  </button>
                                )}
                              </>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold ${
                                  reg.status === 'attending'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : reg.status === 'leave'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {reg.status === 'attending'
                                  ? '出席'
                                  : reg.status === 'leave'
                                    ? '請假'
                                    : '未到'}
                              </span>
                            )}

                            {isAdmin && (
                              <button
                                disabled={busy}
                                onClick={() => handleStatusChange(reg.id, 'absent', reg.name)}
                                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                                  reg.status === 'absent'
                                    ? 'bg-slate-600 text-white'
                                    : 'border border-slate-200 bg-white text-slate-500 hover:bg-slate-100'
                                }`}
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                未到
                              </button>
                            )}

                            {isAdmin && reg.planType === 'dropin' && reg.status === 'attending' && (
                              <button
                                disabled={busy}
                                onClick={() => handleToggleDropinPaid(reg.id, !reg.dropinPaid)}
                                className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                  reg.dropinPaid
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                }`}
                              >
                                <DollarSign className="h-3.5 w-3.5" />
                                {reg.dropinPaid ? '已收款' : '標記收款'}
                              </button>
                            )}

                            {isAdmin && (
                              <button
                                disabled={busy}
                                onClick={() => handleRemoveReg(reg.id)}
                                title="移除"
                                className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
