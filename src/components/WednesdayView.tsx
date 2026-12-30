import React, { useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  UserPlus,
  CheckCircle2,
  CalendarOff,
  XCircle,
  Feather,
  Building2,
  Trash2,
  RefreshCw,
  DollarSign,
  MapPin,
  Edit3,
  Check,
  X,
} from 'lucide-react';
import { AppState } from '../types';
import {
  apiRequest,
  addDaysToDateStr,
  formatMoney,
  getWeekdayLabel,
  planBadgeClass,
  planLabel,
} from '../api';

interface Props {
  state: AppState;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onOpenMemberLogin: () => void;
}

export const WednesdayView: React.FC<Props> = ({
  state,
  selectedDate,
  onSelectDate,
  onStateChange,
  notify,
  onOpenMemberLogin,
}) => {
  const { sessions, members, shuttleTypes, settings, isAdmin, currentMember } = state;
  const currentSession = sessions.find((s) => s.date === selectedDate) || null;

  // Quick registration state
  const [regName, setRegName] = useState(currentMember?.name || '');
  const [regPlan, setRegPlan] = useState<'dropin' | 'quarterly' | 'monthly'>('dropin');
  const [regNote, setRegNote] = useState('');
  const [regDropinPaid, setRegDropinPaid] = useState(false);

  // Court edit state
  const [courtCount, setCourtCount] = useState(1);
  const [courtHourlyRate, setCourtHourlyRate] = useState(settings.court.hourlyRate);
  const [courtHours, setCourtHours] = useState(settings.court.hoursPerSession);
  const [courtFee, setCourtFee] = useState(settings.court.hourlyRate * settings.court.hoursPerSession);
  const [courtPaid, setCourtPaid] = useState(false);
  const [courtNote, setCourtNote] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');

  // Shuttle usage form
  const [selectedShuttleId, setSelectedShuttleId] = useState(shuttleTypes[0]?.id || '');
  const [shuttleQty, setShuttleQty] = useState(4);
  const [shuttleNote, setShuttleNote] = useState('');
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationDraft, setLocationDraft] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (currentMember && !regName) {
      setRegName(currentMember.name);
      setRegPlan(currentMember.planType);
    }
  }, [currentMember]);

  useEffect(() => {
    if (currentSession) {
      setCourtCount(currentSession.courtCount);
      setCourtHourlyRate(currentSession.courtHourlyRate);
      setCourtHours(currentSession.courtHours);
      setCourtFee(currentSession.courtFee);
      setCourtPaid(currentSession.courtPaid);
      setCourtNote(currentSession.courtNote || '');
      setLocationDraft(currentSession.courtNote || settings.location || '');
      setEditingLocation(false);
      setSessionNotes(currentSession.notes || '');
    }
  }, [currentSession, settings.location]);

  useEffect(() => {
    if (!selectedShuttleId && shuttleTypes.length > 0) {
      setSelectedShuttleId(shuttleTypes[0].id);
    }
  }, [shuttleTypes, selectedShuttleId]);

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

  const handleSaveSessionLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationDraft.trim()) {
      notify('請輸入場地地點', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}/location`, {
        method: 'PUT',
        body: { location: locationDraft.trim() },
      });
      onStateChange(next);
      setEditingLocation(false);
      notify(`已更新 ${selectedDate} 打球地點為「${locationDraft.trim()}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新地點失敗', 'error');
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
          note: regNote.trim(),
          dropinPaid: regDropinPaid,
        },
      });
      onStateChange(next);
      setRegName(currentMember ? currentMember.name : '');
      setRegNote('');
      setRegDropinPaid(false);
      notify(`已成功為「${regName.trim()}」登記 ${selectedDate} 打球！`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '報名失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleStatusChange = async (
    regId: string,
    status: 'attending' | 'leave' | 'absent',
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

  const handleSaveCourt = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}`, {
        method: 'PUT',
        body: {
          courtCount,
          courtHourlyRate,
          courtHours,
          courtFee,
          courtPaid,
          courtNote,
          notes: sessionNotes,
        },
      });
      onStateChange(next);
      notify('已儲存本週場地設定與備註');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '儲存失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddShuttleUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShuttleId || shuttleQty <= 0) {
      notify('請選擇羽球種類並輸入大於 0 的顆數', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${selectedDate}/shuttle-usage`, {
        method: 'POST',
        body: {
          shuttleTypeId: selectedShuttleId,
          quantity: shuttleQty,
          note: shuttleNote,
        },
      });
      onStateChange(next);
      setShuttleNote('');
      notify(`已紀錄本次使用 ${shuttleQty} 顆羽球並扣除庫存`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '新增失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShuttleUsage = async (usageId: string) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${selectedDate}/shuttle-usage/${usageId}`,
        { method: 'DELETE' }
      );
      onStateChange(next);
      notify('已刪除用球紀錄並回補庫存');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const attendingRegs = currentSession?.registrations.filter((r) => r.status === 'attending') || [];
  const leaveRegs = currentSession?.registrations.filter((r) => r.status === 'leave') || [];
  const sessionCapacity =
    (currentSession?.courtCount || settings.court.defaultCourts) * settings.court.playersPerCourt;
  const sessionShuttleCount =
    currentSession?.shuttleUsage.reduce((s, u) => s + u.quantity, 0) || 0;
  const sessionShuttleCost = Math.round(
    currentSession?.shuttleUsage.reduce((s, u) => s + u.quantity * u.unitPriceSnapshot, 0) || 0
  );
  const sessionDropinCollected =
    currentSession?.registrations
      .filter((r) => r.planType === 'dropin' && r.status === 'attending' && r.dropinPaid)
      .reduce((s, r) => s + r.dropinFee, 0) || 0;

  return (
    <div className="space-y-6">
      {/* Date Navigation Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">每週三打球人名註冊</h2>
          <p className="text-sm text-slate-500">
            支援租用 1 面或 2 面場地；團員登入後可直接點擊自己姓名旁的「請假」自動展延
          </p>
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
              {s.date} ({s.courtCount}面・{s.registrations.filter((r) => r.status === 'attending').length}人)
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
            點擊下方按鈕即可開啟此週三場次，並自動帶入所有活躍的季打、月打固定成員！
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
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          {/* Left 2 columns: Court Switcher + Registration Roster */}
          <div className="space-y-5 xl:col-span-2">
            {/* 1 or 2 Courts Quick Banner */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <div className="text-sm font-bold text-slate-900">
                    本週租用：{currentSession.courtCount} 面場地（建議人數 {sessionCapacity} 人）
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span>
                      目前出席 {attendingRegs.length} 人 ・ 剩餘名額{' '}
                      {Math.max(0, sessionCapacity - attendingRegs.length)} 人
                    </span>
                    <span className="text-slate-300">|</span>
                    <span className="inline-flex items-center gap-1 text-slate-700">
                      <MapPin className="h-3.5 w-3.5 text-emerald-600" />
                      {editingLocation ? (
                        <form
                          onSubmit={handleSaveSessionLocation}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            type="text"
                            autoFocus
                            value={locationDraft}
                            onChange={(e) => setLocationDraft(e.target.value)}
                            placeholder="輸入本場地地點"
                            className="rounded-lg border border-emerald-300 bg-white px-2 py-0.5 text-xs text-slate-900 outline-none focus:ring-2 focus:ring-emerald-100"
                          />
                          <button
                            type="submit"
                            disabled={busy}
                            className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Check className="h-3 w-3" />
                            儲存
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingLocation(false);
                              setLocationDraft(currentSession.courtNote || settings.location || '');
                            }}
                            className="rounded-md border border-slate-200 p-0.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </form>
                      ) : (
                        <>
                          <span className="font-medium">
                            地點：{currentSession.courtNote || settings.location || '未設定'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setLocationDraft(currentSession.courtNote || settings.location || '');
                              setEditingLocation(true);
                            }}
                            className="ml-1 inline-flex items-center gap-0.5 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            更新地點
                          </button>
                        </>
                      )}
                    </span>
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
                    2 面 ({formatMoney(2 * currentSession.courtHourlyRate * currentSession.courtHours)})
                  </button>
                </div>
              )}
            </div>

            {/* Quick Signup Card */}
            <form
              onSubmit={handleRegister}
              className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-base font-bold text-emerald-950">
                  <UserPlus className="h-4 w-4 text-emerald-700" />
                  快速人名註冊 / 零打報名（{selectedDate}）
                </h3>
                <span className="text-xs font-medium text-emerald-700">
                  零打：{formatMoney(settings.plans.dropin.price)} / 次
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
                    <option value="dropin">零打 ({formatMoney(settings.plans.dropin.price)})</option>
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

              {isAdmin && regPlan === 'dropin' && (
                <label className="mt-2.5 inline-flex items-center gap-2 text-xs text-emerald-900">
                  <input
                    type="checkbox"
                    checked={regDropinPaid}
                    onChange={(e) => setRegDropinPaid(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-600"
                  />
                  現場已收零打費 {formatMoney(settings.plans.dropin.price)}
                </label>
              )}
            </form>

            {/* Roster List */}
            <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-3">
                  <h3 className="text-base font-bold text-slate-900">本場次名單</h3>
                  <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                    出席 {attendingRegs.length} / {sessionCapacity} 人
                  </span>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                    請假 {leaveRegs.length} 人
                  </span>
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
                          isSelf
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
                              <span className="font-semibold text-slate-900">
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
                              {isAdmin && reg.planType === 'dropin' && (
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
                              {memberInfo && memberInfo.planType !== 'dropin' && (
                                <>
                                  <span>
                                    請假額度：{memberInfo.extendedWeeks}/{memberInfo.cycleMaxLeaves} 次
                                  </span>
                                  {(isAdmin || isSelf) && memberInfo.nextPaymentDate && (
                                    <span>下次收費：{memberInfo.nextPaymentDate}</span>
                                  )}
                                </>
                              )}
                              {reg.note && <span className="text-slate-600">備註：{reg.note}</span>}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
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

          {/* Right column: Summary, Shuttle Usage & Court Settings */}
          <div className="space-y-5">
            {/* Session Summary (Financial breakdown only shown to Admin) */}
            {isAdmin ? (
              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-sm">
                <div className="text-xs font-medium text-slate-400">
                  {selectedDate} 場次結算摘要（管理者檢視）
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">
                      本次租場地費 ({currentSession.courtCount}面)
                    </div>
                    <div className="mt-1 text-lg font-bold">
                      {formatMoney(currentSession.courtFee)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">本次用球消耗</div>
                    <div className="mt-1 text-lg font-bold">
                      {sessionShuttleCount} 顆 ({formatMoney(sessionShuttleCost)})
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">零打實收</div>
                    <div className="mt-1 text-lg font-bold text-emerald-300">
                      +{formatMoney(sessionDropinCollected)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">人均場地成本</div>
                    <div className="mt-1 text-lg font-bold">
                      {attendingRegs.length > 0
                        ? formatMoney(Math.round(currentSession.courtFee / attendingRegs.length))
                        : '$0'}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-slate-200 bg-slate-900 p-5 text-white shadow-sm">
                <div className="text-xs font-medium text-slate-400">{selectedDate} 場次資訊</div>
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">租用場地</div>
                    <div className="mt-1 text-lg font-bold">{currentSession.courtCount} 面場地</div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">本次用球</div>
                    <div className="mt-1 text-lg font-bold">{sessionShuttleCount} 顆</div>
                  </div>
                </div>
                {currentSession.notes && (
                  <p className="mt-3 text-xs text-emerald-200">公告：{currentSession.notes}</p>
                )}
              </div>
            )}

            {/* Shuttle Usage Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                <Feather className="h-4 w-4 text-sky-600" />
                本次使用羽毛球紀錄
              </h3>

              <div className="mt-3 space-y-2">
                {currentSession.shuttleUsage.length === 0 ? (
                  <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-500">
                    尚未紀錄本場用球數量
                  </p>
                ) : (
                  currentSession.shuttleUsage.map((u) => {
                    const st = shuttleTypes.find((t) => t.id === u.shuttleTypeId);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/70 px-3 py-2.5 text-xs"
                      >
                        <div>
                          <div className="font-semibold text-slate-800">
                            {st?.name || '未知球種'} × {u.quantity} 顆
                          </div>
                          <div className="text-slate-500">
                            {isAdmin && (
                              <>
                                單顆 {formatMoney(u.unitPriceSnapshot)} ・ 小計{' '}
                                <strong className="text-slate-700">
                                  {formatMoney(u.quantity * u.unitPriceSnapshot)}
                                </strong>
                                {u.note ? ' ・ ' : ''}
                              </>
                            )}
                            {u.note}
                          </div>
                        </div>
                        {isAdmin && (
                          <button
                            disabled={busy}
                            onClick={() => handleDeleteShuttleUsage(u.id)}
                            className="rounded-lg p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })
                )}
              </div>

              {isAdmin && (
                <form
                  onSubmit={handleAddShuttleUsage}
                  className="mt-4 space-y-2.5 border-t border-slate-100 pt-4"
                >
                  <div>
                    <label className="block text-xs font-medium text-slate-600">羽球種類</label>
                    <select
                      value={selectedShuttleId}
                      onChange={(e) => setSelectedShuttleId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-emerald-500"
                    >
                      {shuttleTypes.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}（{formatMoney(st.unitPrice)}/顆｜庫存 {st.currentStock} 顆）
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">使用顆數</label>
                      <input
                        type="number"
                        min={1}
                        value={shuttleQty}
                        onChange={(e) => setShuttleQty(Number(e.target.value))}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                    <div className="col-span-2">
                      <label className="block text-xs font-medium text-slate-600">備註</label>
                      <input
                        type="text"
                        placeholder="例：雙打用球"
                        value={shuttleNote}
                        onChange={(e) => setShuttleNote(e.target.value)}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm outline-none focus:border-emerald-500"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    + 新增本次用球紀錄
                  </button>
                </form>
              )}
            </div>

            {/* Court Rental Fee Card (Admin only for full financial editing) */}
            {isAdmin && (
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  本次租場地費用管理
                </h3>

                <form onSubmit={handleSaveCourt} className="mt-3 space-y-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">租借場地數</label>
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      {[1, 2].map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => {
                            setCourtCount(num);
                            setCourtFee(num * courtHourlyRate * courtHours);
                          }}
                          className={`rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                            courtCount === num
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          {num} 面場地 ({formatMoney(num * courtHourlyRate * courtHours)})
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-medium text-slate-600">每小時單價 ($)</label>
                      <input
                        type="number"
                        min={0}
                        value={courtHourlyRate}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCourtHourlyRate(v);
                          setCourtFee(courtCount * v * courtHours);
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600">時數</label>
                      <input
                        type="number"
                        min={0.5}
                        step={0.5}
                        value={courtHours}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCourtHours(v);
                          setCourtFee(courtCount * courtHourlyRate * v);
                        }}
                        className="mt-1 w-full rounded-xl border border-slate-200 px-2.5 py-1.5 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600">
                      總場地費（可手動微調）
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={courtFee}
                      onChange={(e) => setCourtFee(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-bold text-slate-900"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600">場地編號 / 備註</label>
                    <input
                      type="text"
                      value={courtNote}
                      onChange={(e) => setCourtNote(e.target.value)}
                      placeholder="例：3F 第2、第3場地"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-slate-600">場次公告 / 紀錄</label>
                    <input
                      type="text"
                      value={sessionNotes}
                      onChange={(e) => setSessionNotes(e.target.value)}
                      placeholder="例：本週加開第2面場地"
                      className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-1.5 text-sm"
                    />
                  </div>

                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={courtPaid}
                      onChange={(e) => setCourtPaid(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    已支付本次場地費用（計入公費支出）
                  </label>

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    儲存場地費設定
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
