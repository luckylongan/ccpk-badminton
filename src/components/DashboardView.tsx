import React, { useEffect, useState } from 'react';
import {
  Calendar,
  Wallet,
  Users,
  AlertTriangle,
  ArrowRight,
  Clock,
  MapPin,
  TrendingUp,
  Edit3,
  Check,
  X,
  Building2,
  Trash2,
} from 'lucide-react';
import { AppState, TabKey } from '../types';
import { apiRequest, formatMoney, planBadgeClass, planLabel } from '../api';
import { ShuttlecockIcon } from './ShuttlecockIcon';

interface Props {
  state: AppState;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  onNavigate: (tab: TabKey, date?: string) => void;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const DashboardView: React.FC<Props> = ({
  state,
  selectedDate,
  onSelectDate,
  onNavigate,
  onStateChange,
  notify,
}) => {
  const {
    settings,
    planMetrics,
    oneHourMetrics,
    members,
    sessions,
    shuttleTypes,
    financials,
    nearestWednesday,
    isAdmin,
  } = state;

  // Admin-only inline editing for default club location & play time
  const [editingLocation, setEditingLocation] = useState(false);
  const [locationDraft, setLocationDraft] = useState(settings.location);
  const [savingLocation, setSavingLocation] = useState(false);

  const [editingPlayTime, setEditingPlayTime] = useState(false);
  const [playTimeDraft, setPlayTimeDraft] = useState(settings.playTime);
  const [savingPlayTime, setSavingPlayTime] = useState(false);

  // Active session details moved from Registration page into Overview
  const activeSession =
    sessions.find((s) => s.date === selectedDate) ||
    sessions.find((s) => s.date === nearestWednesday) ||
    sessions[0] ||
    null;

  const [courtCount, setCourtCount] = useState(1);
  const [courtHourlyRate, setCourtHourlyRate] = useState(settings.court.hourlyRate);
  const [courtHours, setCourtHours] = useState(settings.court.hoursPerSession);
  const [courtFee, setCourtFee] = useState(
    settings.court.hourlyRate * settings.court.hoursPerSession
  );
  const [courtPaid, setCourtPaid] = useState(false);
  const [courtNote, setCourtNote] = useState('');
  const [sessionNotes, setSessionNotes] = useState('');
  const [selectedShuttleId, setSelectedShuttleId] = useState(shuttleTypes[0]?.id || '');
  const [shuttleQty, setShuttleQty] = useState(4);
  const [shuttleNote, setShuttleNote] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (activeSession) {
      setCourtCount(activeSession.courtCount);
      setCourtHourlyRate(activeSession.courtHourlyRate);
      setCourtHours(activeSession.courtHours);
      setCourtFee(activeSession.courtFee);
      setCourtPaid(activeSession.courtPaid);
      setCourtNote(activeSession.courtNote || '');
      setSessionNotes(activeSession.notes || '');
    }
  }, [activeSession]);

  useEffect(() => {
    if (!selectedShuttleId && shuttleTypes.length > 0) {
      setSelectedShuttleId(shuttleTypes[0].id);
    }
  }, [shuttleTypes, selectedShuttleId]);

  const handleSavePlayTime = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!playTimeDraft.trim()) {
      notify('請輸入打球時間', 'error');
      return;
    }
    setSavingPlayTime(true);
    try {
      const next = await apiRequest<AppState>('/api/play-time', {
        method: 'PUT',
        body: { playTime: playTimeDraft.trim() },
      });
      onStateChange(next);
      setEditingPlayTime(false);
      notify(`已更新打球時間為「${playTimeDraft.trim()}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新時間失敗', 'error');
    } finally {
      setSavingPlayTime(false);
    }
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locationDraft.trim()) {
      notify('請輸入打球地點', 'error');
      return;
    }
    setSavingLocation(true);
    try {
      const next = await apiRequest<AppState>('/api/location', {
        method: 'PUT',
        body: { location: locationDraft.trim() },
      });
      onStateChange(next);
      setEditingLocation(false);
      notify(`已更新打球地點為「${locationDraft.trim()}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新地點失敗', 'error');
    } finally {
      setSavingLocation(false);
    }
  };

  const handleSaveCourt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${activeSession.date}`, {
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
      notify(`已儲存 ${activeSession.date} 場地費與地點設定`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '儲存失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddShuttleUsage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    if (!selectedShuttleId || shuttleQty <= 0) {
      notify('請選擇羽球種類並輸入大於 0 的顆數', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${activeSession.date}/shuttle-usage`,
        {
          method: 'POST',
          body: {
            shuttleTypeId: selectedShuttleId,
            quantity: shuttleQty,
            note: shuttleNote,
          },
        }
      );
      onStateChange(next);
      setShuttleNote('');
      notify(`已紀錄 ${activeSession.date} 使用 ${shuttleQty} 顆羽球並扣除庫存`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '新增失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteShuttleUsage = async (usageId: string) => {
    if (!activeSession) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(
        `/api/sessions/${activeSession.date}/shuttle-usage/${usageId}`,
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

  const upcomingSession =
    sessions.find((s) => s.date === nearestWednesday) || sessions[0] || null;
  const upcomingAttending = upcomingSession
    ? upcomingSession.registrations.filter((r) => r.status === 'attending').length
    : 0;
  const upcomingLeaves = upcomingSession
    ? upcomingSession.registrations.filter((r) => r.status === 'leave').length
    : 0;
  const upcomingCourtCount = upcomingSession?.courtCount || settings.court.defaultCourts;
  const upcomingCapacity = upcomingCourtCount * settings.court.playersPerCourt;

  const totalStock = shuttleTypes.reduce((sum, s) => sum + Math.max(0, s.currentStock), 0);
  const lowStockTypes = shuttleTypes.filter((s) => s.isLowStock);

  const unpaidMembers = isAdmin
    ? members.filter((m) => m.active && m.planType !== 'dropin' && !m.paidCurrentCycle)
    : [];

  const recentSessions = [...sessions].slice(0, 6).reverse();
  const maxShuttlesInRecent = Math.max(
    1,
    ...recentSessions.map((s) => s.shuttleUsage.reduce((acc, u) => acc + u.quantity, 0))
  );

  // Active session computed metrics
  const activeAttendingCount =
    activeSession?.registrations.filter((r) => r.status === 'attending').length || 0;
  const activeShuttleCount =
    activeSession?.shuttleUsage.reduce((s, u) => s + u.quantity, 0) || 0;
  const activeShuttleCost = Math.round(
    activeSession?.shuttleUsage.reduce((s, u) => s + u.quantity * u.unitPriceSnapshot, 0) || 0
  );
  const activeDropinCollected =
    activeSession?.registrations
      .filter((r) => r.planType === 'dropin' && r.status === 'attending' && r.dropinPaid)
      .reduce((s, r) => s + r.dropinFee, 0) || 0;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-court-banner relative overflow-hidden rounded-2xl p-4 text-white shadow-lg sm:p-6">
        <div className="relative z-10 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <div className="inline-flex flex-wrap items-center gap-1.5 rounded-full border border-white/25 bg-emerald-950/35 px-3 py-1 text-xs font-semibold text-white">
              <Calendar className="h-3.5 w-3.5 shrink-0" />
              <span>每週三固定羽球</span>
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-[11px] font-bold text-white">
                本週 {upcomingCourtCount} 面場地
              </span>
            </div>
            <h2 className="mt-2.5 text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {settings.clubName}
            </h2>
            <div className="mt-2 flex flex-col gap-1.5 text-sm font-medium text-emerald-50 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4">
              {/* Play Time (Admin only edit) */}
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <Clock className="h-4 w-4 shrink-0" />
                {isAdmin && editingPlayTime ? (
                  <form
                    onSubmit={handleSavePlayTime}
                    className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={playTimeDraft}
                      onChange={(e) => setPlayTimeDraft(e.target.value)}
                      placeholder="例：每週三 19:00 - 21:00"
                      className="min-w-0 flex-1 rounded-lg border border-white/40 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-300 sm:w-52 sm:flex-none"
                    />
                    <button
                      type="submit"
                      disabled={savingPlayTime}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      儲存
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPlayTime(false);
                        setPlayTimeDraft(settings.playTime);
                      }}
                      className="rounded-lg border border-white/30 bg-emerald-950/40 p-1 text-white hover:bg-emerald-950/60 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="break-words">{settings.playTime}</span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setPlayTimeDraft(settings.playTime);
                          setEditingPlayTime(true);
                        }}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-white/30 bg-emerald-950/35 px-2 py-0.5 text-xs font-semibold text-white transition hover:bg-emerald-950/55 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        更新時間
                      </button>
                    )}
                  </>
                )}
              </span>

              {/* Location (Admin only edit) */}
              <span className="inline-flex flex-wrap items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0" />
                {isAdmin && editingLocation ? (
                  <form
                    onSubmit={handleSaveLocation}
                    className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto"
                  >
                    <input
                      type="text"
                      autoFocus
                      value={locationDraft}
                      onChange={(e) => setLocationDraft(e.target.value)}
                      placeholder="輸入打球地點"
                      className="min-w-0 flex-1 rounded-lg border border-white/40 bg-white px-2.5 py-1 text-xs font-medium text-slate-900 outline-none focus:ring-2 focus:ring-emerald-300 sm:w-52 sm:flex-none"
                    />
                    <button
                      type="submit"
                      disabled={savingLocation}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-white px-2.5 py-1 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                    >
                      <Check className="h-3.5 w-3.5" />
                      儲存
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingLocation(false);
                        setLocationDraft(settings.location);
                      }}
                      className="rounded-lg border border-white/30 bg-emerald-950/40 p-1 text-white hover:bg-emerald-950/60 cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </form>
                ) : (
                  <>
                    <span className="break-words">{settings.location}</span>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setLocationDraft(settings.location);
                          setEditingLocation(true);
                        }}
                        className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-white/30 bg-emerald-950/35 px-2 py-0.5 text-xs font-semibold text-white transition hover:bg-emerald-950/55 cursor-pointer"
                      >
                        <Edit3 className="h-3 w-3" />
                        更新地點
                      </button>
                    )}
                  </>
                )}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              onClick={() => onNavigate('wednesday', nearestWednesday)}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-emerald-900 shadow-sm transition hover:bg-emerald-50 sm:w-auto cursor-pointer"
            >
              <span>前往本週三 ({nearestWednesday}) 報名 / 請假</span>
              <ArrowRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>
      </div>

      {/* KPI Cards (NO 團員自助服務 card) */}
      <div
        className={`grid grid-cols-1 gap-4 sm:grid-cols-2 ${
          isAdmin ? 'lg:grid-cols-4' : 'lg:grid-cols-3'
        }`}
      >
        <div
          onClick={() => onNavigate('wednesday', nearestWednesday)}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">本週三出席人數</span>
            <div className="rounded-xl bg-emerald-50 p-2 text-emerald-600">
              <Users className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{upcomingAttending}</span>
            <span className="text-sm text-slate-500">
              / {upcomingCapacity} 人（{upcomingCourtCount}面場）
            </span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            日期 {upcomingSession?.date || nearestWednesday} ・ 請假 {upcomingLeaves} 人
          </p>
        </div>

        {isAdmin && financials && (
          <div
            onClick={() => onNavigate('finance')}
            className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">買球公費結餘（管理）</span>
              <div className="rounded-xl bg-teal-50 p-2 text-teal-600">
                <Wallet className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span
                className={`text-3xl font-bold ${
                  financials.publicFundBalance >= 0 ? 'text-teal-700' : 'text-rose-600'
                }`}
              >
                {formatMoney(financials.publicFundBalance)}
              </span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              總收 {formatMoney(financials.totalIncome)} − 場租 {formatMoney(financials.paidCourtFees)} − 買球 {formatMoney(financials.shuttlePurchaseExpense)}
            </p>
          </div>
        )}

        <div
          onClick={() => onNavigate('shuttles')}
          className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
        >
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium text-slate-500">羽毛球現有庫存</span>
            <div className="rounded-xl bg-sky-50 p-2 text-sky-600">
              <ShuttlecockIcon className="h-5 w-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-3xl font-bold text-slate-900">{totalStock}</span>
            <span className="text-sm text-slate-500">顆（約 {(totalStock / 12).toFixed(1)} 桶）</span>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">
            共 {shuttleTypes.length} 種球款
            {lowStockTypes.length > 0 && (
              <span className="ml-1.5 font-medium text-amber-600">
                ・{lowStockTypes.length} 款低庫存
              </span>
            )}
          </p>
        </div>

        {isAdmin && financials ? (
          <div
            onClick={() => onNavigate('members')}
            className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">團員與待收團費</span>
              <div className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <AlertTriangle className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">{unpaidMembers.length}</span>
              <span className="text-sm text-slate-500">人尚未繳費</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              活躍團員 {members.filter((m) => m.active).length} 人 ・ 零打待收{' '}
              {formatMoney(financials.dropinIncomePending)}
            </p>
          </div>
        ) : (
          <div
            onClick={() => onNavigate('members')}
            className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-emerald-300 hover:shadow"
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-500">社團活躍團員</span>
              <div className="rounded-xl bg-amber-50 p-2 text-amber-600">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3 flex items-baseline gap-2">
              <span className="text-3xl font-bold text-slate-900">
                {members.filter((m) => m.active).length}
              </span>
              <span className="text-sm text-slate-500">位球友</span>
            </div>
            <p className="mt-1.5 text-xs text-slate-500">
              季打 {members.filter((m) => m.active && m.planType === 'quarterly').length} ・ 月打{' '}
              {members.filter((m) => m.active && m.planType === 'monthly').length} ・ 零打{' '}
              {members.filter((m) => m.active && m.planType === 'dropin').length}
            </p>
          </div>
        )}
      </div>

      {/* Session Details (Moved from Registration page: Summary, Shuttle Usage, Court Fee) */}
      {activeSession && (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h3 className="text-lg font-bold text-slate-900">場次用球與場地資訊</h3>
              <p className="text-xs text-slate-500">
                選擇場次即可查看該週三用球紀錄、場地資訊與結算摘要
              </p>
            </div>
            <select
              value={activeSession.date}
              onChange={(e) => onSelectDate(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500"
            >
              {sessions.map((s) => (
                <option key={s.id} value={s.date}>
                  {s.date}（{s.courtCount}面場・
                  {s.registrations.filter((r) => r.status === 'attending').length}人出席）
                </option>
              ))}
            </select>
          </div>

          <div
            className={`mt-5 grid grid-cols-1 gap-5 ${
              isAdmin ? 'lg:grid-cols-3' : 'lg:grid-cols-2'
            }`}
          >
            {/* Card 1: Session Summary */}
            <div className="rounded-2xl bg-slate-900 p-5 text-white">
              <div className="text-xs font-medium text-slate-400">
                {activeSession.date} {isAdmin ? '場次結算摘要（管理者）' : '場次資訊'}
              </div>
              {isAdmin ? (
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">
                      租場地費 ({activeSession.courtCount}面)
                    </div>
                    <div className="mt-1 text-lg font-bold">
                      {formatMoney(activeSession.courtFee)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">用球消耗</div>
                    <div className="mt-1 text-lg font-bold">
                      {activeShuttleCount} 顆 ({formatMoney(activeShuttleCost)})
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">零打實收</div>
                    <div className="mt-1 text-lg font-bold text-emerald-300">
                      +{formatMoney(activeDropinCollected)}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">人均場地成本</div>
                    <div className="mt-1 text-lg font-bold">
                      {activeAttendingCount > 0
                        ? formatMoney(Math.round(activeSession.courtFee / activeAttendingCount))
                        : '$0'}
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">租用場地</div>
                    <div className="mt-1 text-lg font-bold">{activeSession.courtCount} 面場地</div>
                  </div>
                  <div className="rounded-xl bg-white/10 p-3">
                    <div className="text-xs text-slate-300">本次用球</div>
                    <div className="mt-1 text-lg font-bold">{activeShuttleCount} 顆</div>
                  </div>
                </div>
              )}
              {(activeSession.courtNote || activeSession.notes) && (
                <div className="mt-3 space-y-1 text-xs text-emerald-200">
                  {activeSession.courtNote && <div>場地：{activeSession.courtNote}</div>}
                  {activeSession.notes && <div>公告：{activeSession.notes}</div>}
                </div>
              )}
            </div>

            {/* Card 2: Shuttle Usage */}
            <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
              <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                <ShuttlecockIcon className="h-4 w-4 text-sky-600" />
                {activeSession.date} 用球紀錄
              </h4>

              <div className="mt-3 space-y-2">
                {activeSession.shuttleUsage.length === 0 ? (
                  <p className="rounded-xl bg-white p-3 text-center text-xs text-slate-500">
                    尚未紀錄本場用球數量
                  </p>
                ) : (
                  activeSession.shuttleUsage.map((u) => {
                    const st = shuttleTypes.find((t) => t.id === u.shuttleTypeId);
                    return (
                      <div
                        key={u.id}
                        className="flex items-center justify-between rounded-xl border border-slate-100 bg-white px-3 py-2 text-xs"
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
                  className="mt-3 space-y-2 border-t border-slate-200 pt-3"
                >
                  <select
                    value={selectedShuttleId}
                    onChange={(e) => setSelectedShuttleId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs outline-none focus:border-emerald-500"
                  >
                    {shuttleTypes.length === 0 ? (
                      <option value="">請先至「羽球庫存」新增球種</option>
                    ) : (
                      shuttleTypes.map((st) => (
                        <option key={st.id} value={st.id}>
                          {st.name}（{formatMoney(st.unitPrice)}/顆｜庫存 {st.currentStock} 顆）
                        </option>
                      ))
                    )}
                  </select>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="number"
                      min={1}
                      value={shuttleQty}
                      onChange={(e) => setShuttleQty(Number(e.target.value))}
                      className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                    <input
                      type="text"
                      placeholder="備註"
                      value={shuttleNote}
                      onChange={(e) => setShuttleNote(e.target.value)}
                      className="col-span-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={busy || shuttleTypes.length === 0}
                    className="w-full rounded-xl bg-sky-600 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 cursor-pointer"
                  >
                    + 新增用球紀錄
                  </button>
                </form>
              )}
            </div>

            {/* Card 3: Court Rental Fee & Session Location (Admin Only) */}
            {isAdmin && (
              <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                <h4 className="flex items-center gap-2 text-sm font-bold text-slate-900">
                  <Building2 className="h-4 w-4 text-emerald-600" />
                  {activeSession.date} 場地費與地點設定
                </h4>
                <form onSubmit={handleSaveCourt} className="mt-3 space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {[1, 2].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => {
                          setCourtCount(num);
                          setCourtFee(num * courtHourlyRate * courtHours);
                        }}
                        className={`rounded-xl border py-1.5 text-xs font-bold transition cursor-pointer ${
                          courtCount === num
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {num} 面 ({formatMoney(num * courtHourlyRate * courtHours)})
                      </button>
                    ))}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">時薪($)</label>
                      <input
                        type="number"
                        min={0}
                        value={courtHourlyRate}
                        onChange={(e) => {
                          const v = Number(e.target.value);
                          setCourtHourlyRate(v);
                          setCourtFee(courtCount * v * courtHours);
                        }}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">時數</label>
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
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">總場租($)</label>
                      <input
                        type="number"
                        min={0}
                        value={courtFee}
                        onChange={(e) => setCourtFee(Number(e.target.value))}
                        className="mt-0.5 w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={courtNote}
                    onChange={(e) => setCourtNote(e.target.value)}
                    placeholder="本場場地地點 / 編號"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <input
                    type="text"
                    value={sessionNotes}
                    onChange={(e) => setSessionNotes(e.target.value)}
                    placeholder="本場公告備註"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs"
                  />
                  <label className="flex items-center gap-2 text-xs text-slate-700">
                    <input
                      type="checkbox"
                      checked={courtPaid}
                      onChange={(e) => setCourtPaid(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    已支付場地費（計入公費支出）
                  </label>
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-xl bg-emerald-600 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                  >
                    儲存場地設定
                  </button>
                </form>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pricing Plans Breakdown (2-hour active plan) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-lg font-bold text-slate-900">
              打球收費制度（每次 {settings.court.hoursPerSession} 小時）
            </h3>
            <p className="text-sm text-slate-500">
              單面場地：{formatMoney(settings.court.hourlyRate)} × {settings.court.hoursPerSession} 小時 = {formatMoney(planMetrics.singleCourtFee)}，以 {settings.court.playersPerCourt} 人分攤約 {formatMoney(planMetrics.courtSharePerPerson)}/次；多收金額全數納入買球公費。
            </p>
          </div>
          {isAdmin && (
            <button
              onClick={() => onNavigate('settings')}
              className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
            >
              後台調整價格與頻率 →
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Quarterly */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="flex items-center justify-between">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${planBadgeClass(
                  'quarterly'
                )}`}
              >
                {planMetrics.quarterly.label}
              </span>
              <span className="text-xs font-medium text-emerald-700">
                最多請假 {planMetrics.quarterly.maxLeaves} 次（自動展延）
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900">
                {formatMoney(planMetrics.quarterly.price)}
              </span>
              <span className="text-xs text-slate-500">
                / {planMetrics.quarterly.months} 個月 ({planMetrics.quarterly.totalSessions} 次)
              </span>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-600">
              <li>• 每次平均：{formatMoney(planMetrics.quarterly.perSessionPrice)}（含球費）</li>
              <li>
                • 場地基準：{planMetrics.quarterly.months} 月 ×{' '}
                {planMetrics.quarterly.sessionsPerMonth} 次 ×{' '}
                {formatMoney(planMetrics.courtSharePerPerson)} ={' '}
                {formatMoney(planMetrics.quarterly.baseCourtTotal)}
              </li>
              <li className="font-medium text-emerald-700">
                • 多收公費：+{formatMoney(planMetrics.quarterly.estimatedSurplus)} / 季（買球基金）
              </li>
            </ul>
          </div>

          {/* Monthly */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/40 p-4">
            <div className="flex items-center justify-between">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${planBadgeClass(
                  'monthly'
                )}`}
              >
                {planMetrics.monthly.label}
              </span>
              <span className="text-xs font-medium text-sky-700">
                最多請假 {planMetrics.monthly.maxLeaves} 次（自動展延）
              </span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900">
                {formatMoney(planMetrics.monthly.price)}
              </span>
              <span className="text-xs text-slate-500">
                / {planMetrics.monthly.months} 個月 ({planMetrics.monthly.totalSessions} 次)
              </span>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-600">
              <li>• 每次平均：{formatMoney(planMetrics.monthly.perSessionPrice)}（含球費）</li>
              <li>
                • 場地基準：{planMetrics.monthly.months} 月 ×{' '}
                {planMetrics.monthly.sessionsPerMonth} 次 ×{' '}
                {formatMoney(planMetrics.courtSharePerPerson)} ={' '}
                {formatMoney(planMetrics.monthly.baseCourtTotal)}
              </li>
              <li className="font-medium text-sky-700">
                • 多收公費：+{formatMoney(planMetrics.monthly.estimatedSurplus)} / 月（買球基金）
              </li>
            </ul>
          </div>

          {/* Drop-in */}
          <div className="rounded-xl border border-amber-200 bg-amber-50/40 p-4">
            <div className="flex items-center justify-between">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${planBadgeClass(
                  'dropin'
                )}`}
              >
                {planMetrics.dropin.label}
              </span>
              <span className="text-xs font-medium text-amber-700">單次彈性報名</span>
            </div>
            <div className="mt-3 flex items-baseline gap-1.5">
              <span className="text-2xl font-bold text-slate-900">
                {formatMoney(planMetrics.dropin.price)}
              </span>
              <span className="text-xs text-slate-500">/ 次</span>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-600">
              <li>• 當日現場或轉帳繳交</li>
              <li>• 場地均攤參考：{formatMoney(planMetrics.courtSharePerPerson)} / 次</li>
              <li className="font-medium text-amber-700">
                • 多收公費：+{formatMoney(planMetrics.dropin.estimatedSurplus)} / 次（買球基金）
              </li>
            </ul>
          </div>
        </div>

        {/* Hidden 1-hour pricing plan: only shown if admin explicitly enables it */}
        {settings.oneHourPricing?.enabled && oneHourMetrics && (
          <div className="mt-6 border-t border-slate-100 pt-5">
            <h4 className="text-sm font-bold text-slate-800">
              1 小時計費方案（場地 {formatMoney(settings.oneHourPricing.court.hourlyRate)} × 1 小時 ={' '}
              {formatMoney(oneHourMetrics.singleCourtFee)}）
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-3 text-xs md:grid-cols-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-emerald-800">{oneHourMetrics.quarterly.label}</div>
                <div className="mt-1 text-base font-bold">
                  {formatMoney(oneHourMetrics.quarterly.price)} /{' '}
                  {oneHourMetrics.quarterly.totalSessions}次
                </div>
                <div className="text-slate-500">
                  每次約 {formatMoney(oneHourMetrics.quarterly.perSessionPrice)} 含球
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-sky-800">{oneHourMetrics.monthly.label}</div>
                <div className="mt-1 text-base font-bold">
                  {formatMoney(oneHourMetrics.monthly.price)} /{' '}
                  {oneHourMetrics.monthly.totalSessions}次
                </div>
                <div className="text-slate-500">
                  每次約 {formatMoney(oneHourMetrics.monthly.perSessionPrice)} 含球
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <div className="font-bold text-amber-800">{oneHourMetrics.dropin.label}</div>
                <div className="mt-1 text-base font-bold">
                  {formatMoney(oneHourMetrics.dropin.price)} / 次
                </div>
                <div className="text-slate-500">多收全數歸買球公費</div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 2 columns: Recent Sessions & Shuttle Stock */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <TrendingUp className="h-4 w-4 text-emerald-600" />
              近期場次出席與用球
            </h3>
            <button
              onClick={() => onNavigate('wednesday')}
              className="text-xs font-medium text-emerald-600 hover:underline cursor-pointer"
            >
              前往報名表
            </button>
          </div>
          {recentSessions.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">尚無場次紀錄</p>
          ) : (
            <div className="mt-4 space-y-3">
              {recentSessions.map((s) => {
                const used = s.shuttleUsage.reduce((sum, u) => sum + u.quantity, 0);
                const usedCost = Math.round(
                  s.shuttleUsage.reduce((sum, u) => sum + u.quantity * u.unitPriceSnapshot, 0)
                );
                const attending = s.registrations.filter((r) => r.status === 'attending').length;
                const widthPct = Math.max(8, Math.round((used / maxShuttlesInRecent) * 100));
                return (
                  <div
                    key={s.id}
                    onClick={() => onSelectDate(s.date)}
                    className="cursor-pointer rounded-xl border border-slate-100 p-3 transition hover:bg-slate-50"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-800">
                        {s.date} ・ {s.courtCount} 面場 ・ {attending} 人出席
                      </span>
                      <span className="text-slate-600">
                        用球 <strong>{used}</strong> 顆
                        {isAdmin && ` (${formatMoney(usedCost)}) ・ 場地 ${formatMoney(s.courtFee)}`}
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-emerald-500 transition-all"
                        style={{ width: `${used === 0 ? 0 : widthPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShuttlecockIcon className="h-4 w-4 text-sky-600" />
              各款羽毛球庫存
            </h3>
            <button
              onClick={() => onNavigate('shuttles')}
              className="text-xs font-medium text-emerald-600 hover:underline cursor-pointer"
            >
              {isAdmin ? '管理買球與庫存' : '查看庫存明細'}
            </button>
          </div>
          {shuttleTypes.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">尚未建立羽球種類</p>
          ) : (
            <div className="mt-4 space-y-3">
              {shuttleTypes.map((st) => (
                <div
                  key={st.id}
                  className="flex items-center justify-between rounded-xl border border-slate-100 p-3"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-800">{st.name}</span>
                      {st.isLowStock && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          低庫存
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {isAdmin
                        ? `每桶 ${formatMoney(st.tubePrice)} (${st.perTube} 顆) ・ 單顆 ${formatMoney(st.unitPrice)}`
                        : st.note || `每桶 ${st.perTube} 顆`}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-lg font-bold text-slate-900">{st.currentStock} 顆</div>
                    <div className="text-xs text-slate-500">約 {st.currentTubes} 桶</div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {isAdmin && unpaidMembers.length > 0 && (
            <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
              <div className="text-xs font-semibold text-amber-900">
                待繳團費提醒（管理者檢視）：
              </div>
              <div className="mt-1 flex flex-wrap gap-1.5">
                {unpaidMembers.map((m) => (
                  <span
                    key={m.id}
                    className="rounded-md bg-white px-2 py-0.5 text-xs font-medium text-amber-800 shadow-xs"
                  >
                    {m.name} ({planLabel(m.planType)})
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
