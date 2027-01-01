import React, { useState } from 'react';
import {
  UserPlus,
  CreditCard,
  Trash2,
  Edit3,
  CheckCircle,
  Clock,
  CalendarPlus,
  Receipt,
  X,
  KeyRound,
} from 'lucide-react';
import { AppState, Member, PlanType } from '../types';
import { apiRequest, formatMoney, planBadgeClass, planLabel } from '../api';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const MembersFeesView: React.FC<Props> = ({ state, onStateChange, notify }) => {
  const { members, feePayments, settings, isAdmin, currentMember, nearestWednesday } = state;
  const [filter, setFilter] = useState<'all' | 'quarterly' | 'monthly' | 'dropin' | 'unpaid'>('all');
  const [busy, setBusy] = useState(false);

  // Add/Edit member modal
  const [showMemberModal, setShowMemberModal] = useState(false);
  const [editingMember, setEditingMember] = useState<Member | null>(null);
  const [mUsername, setMUsername] = useState('');
  const [mName, setMName] = useState('');
  const [mPlan, setMPlan] = useState<PlanType>('quarterly');
  const [mNote, setMNote] = useState('');
  const [mStartDate, setMStartDate] = useState(nearestWednesday);
  const [mRecordPayNow, setMRecordPayNow] = useState(true);
  const [mActive, setMActive] = useState(true);
  const [mPassword, setMPassword] = useState('');

  // Quick Admin Reset Member Password modal
  const [resetPwMember, setResetPwMember] = useState<Member | null>(null);
  const [resetNewPin, setResetNewPin] = useState('');

  // Pay/Renew modal
  const [payingMember, setPayingMember] = useState<Member | null>(null);
  const [payAmount, setPayAmount] = useState(2000);
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payIsRenewal, setPayIsRenewal] = useState(false);
  const [payNewStartDate, setPayNewStartDate] = useState('');
  const [payNote, setPayNote] = useState('');

  const openAddModal = () => {
    setEditingMember(null);
    setMUsername('');
    setMName('');
    setMPlan('quarterly');
    setMNote('');
    setMStartDate(nearestWednesday);
    setMRecordPayNow(true);
    setMActive(true);
    setMPassword('');
    setShowMemberModal(true);
  };

  const openEditModal = (m: Member) => {
    setEditingMember(m);
    setMUsername(m.username || '');
    setMName(m.name);
    setMPlan(m.planType);
    setMNote(m.phoneOrNote);
    setMStartDate(m.cycleStartDate || nearestWednesday);
    setMActive(m.active);
    setMPassword('');
    setShowMemberModal(true);
  };

  const openPayModal = (m: Member, renewal: boolean) => {
    setPayingMember(m);
    const defaultAmt =
      m.planType === 'quarterly'
        ? settings.plans.quarterly.price
        : m.planType === 'monthly'
          ? settings.plans.monthly.price
          : settings.plans.dropin.price;
    setPayAmount(defaultAmt);
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayIsRenewal(renewal);
    setPayNewStartDate(m.nextPaymentDate || nearestWednesday);
    setPayNote(renewal ? `續期繳費（自 ${m.nextPaymentDate || nearestWednesday} 起算）` : '本期團費收款');
  };

  const handleSaveMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (mUsername.trim() && !/^[A-Za-z0-9]{1,10}$/.test(mUsername.trim())) {
      notify('帳號僅限英文或數字（大小寫皆可），最多 10 碼', 'error');
      return;
    }
    if (!mName.trim()) {
      notify('請輸入團員姓名', 'error');
      return;
    }
    if (!editingMember && !/^\d{4}$/.test(mPassword.trim())) {
      notify('請為新團員設定 4 碼數字密碼', 'error');
      return;
    }
    if (editingMember && mPassword.trim() !== '' && !/^\d{4}$/.test(mPassword.trim())) {
      notify('新密碼須為 4 碼數字', 'error');
      return;
    }
    setBusy(true);
    try {
      let next: AppState;
      if (editingMember) {
        next = await apiRequest<AppState>(`/api/members/${editingMember.id}`, {
          method: 'PUT',
          body: {
            username: mUsername.trim(),
            name: mName.trim(),
            planType: mPlan,
            phoneOrNote: mNote.trim(),
            cycleStartDate: mPlan === 'dropin' ? null : mStartDate,
            active: mActive,
            newPassword: mPassword.trim() || undefined,
          },
        });
        notify(
          mPassword.trim()
            ? `已更新「${mName.trim()}」資料並修改密碼`
            : `已更新團員「${mName.trim()}」資料`
        );
      } else {
        next = await apiRequest<AppState>('/api/members', {
          method: 'POST',
          body: {
            username: mUsername.trim(),
            name: mName.trim(),
            planType: mPlan,
            phoneOrNote: mNote.trim(),
            cycleStartDate: mPlan === 'dropin' ? null : mStartDate,
            recordPaymentNow: mPlan !== 'dropin' && mRecordPayNow,
            password: mPassword.trim(),
          },
        });
        notify(`已新增團員「${mName.trim()}」`);
      }
      onStateChange(next);
      setShowMemberModal(false);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '儲存失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleQuickResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwMember) return;
    if (!/^\d{4}$/.test(resetNewPin.trim())) {
      notify('請輸入 4 碼數字密碼', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/members/${resetPwMember.id}`, {
        method: 'PUT',
        body: { newPassword: resetNewPin.trim() },
      });
      onStateChange(next);
      notify(`已幫「${resetPwMember.name}」修改登入密碼`);
      setResetPwMember(null);
      setResetNewPin('');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '修改密碼失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingMember) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/members/${payingMember.id}/pay`, {
        method: 'POST',
        body: {
          amount: payAmount,
          date: payDate,
          isRenewal: payIsRenewal,
          newCycleStartDate: payIsRenewal ? payNewStartDate : undefined,
          note: payNote,
        },
      });
      onStateChange(next);
      setPayingMember(null);
      notify(`已記錄「${payingMember.name}」繳費 ${formatMoney(payAmount)}（已納入公費帳本）`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '收款失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteMember = async (m: Member) => {
    if (!window.confirm(`確定要刪除團員「${m.name}」嗎？`)) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/members/${m.id}`, { method: 'DELETE' });
      onStateChange(next);
      notify(`已刪除團員「${m.name}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePayment = async (id: string) => {
    if (!window.confirm('確定要刪除此筆收款紀錄嗎？')) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/fee-payments/${id}`, { method: 'DELETE' });
      onStateChange(next);
      notify('已刪除該筆團費紀錄');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredMembers = members.filter((m) => {
    if (filter === 'all') return true;
    if (filter === 'unpaid' && isAdmin) {
      return m.active && m.planType !== 'dropin' && !m.paidCurrentCycle;
    }
    return m.planType === filter;
  });

  const filterButtons = [
    { key: 'all', label: `全部 (${members.length})` },
    {
      key: 'quarterly',
      label: `季打 (${members.filter((m) => m.planType === 'quarterly').length})`,
    },
    {
      key: 'monthly',
      label: `月打 (${members.filter((m) => m.planType === 'monthly').length})`,
    },
    {
      key: 'dropin',
      label: `零打 (${members.filter((m) => m.planType === 'dropin').length})`,
    },
    ...(isAdmin
      ? [
          {
            key: 'unpaid',
            label: `待繳費 (${
              members.filter((m) => m.active && m.planType !== 'dropin' && !m.paidCurrentCycle)
                .length
            })`,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {isAdmin ? '團員名冊與團費管理' : '團員名單'}
          </h2>
          <p className="text-sm text-slate-500">
            季打預收 {formatMoney(settings.plans.quarterly.price)} / 月打預收{' '}
            {formatMoney(settings.plans.monthly.price)} / 零打{' '}
            {formatMoney(settings.plans.dropin.price)}；請假自動展延下次收費日
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={openAddModal}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
          >
            <UserPlus className="h-4 w-4" />
            新增團員
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {filterButtons.map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key as typeof filter)}
            className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
              filter === t.key
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Members Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs font-semibold text-slate-500">
              <tr>
                <th className="px-5 py-3.5">團員姓名</th>
                <th className="px-4 py-3.5">方案類別</th>
                <th className="px-4 py-3.5">本期起算日</th>
                <th className="px-4 py-3.5">請假 / 展延</th>
                <th className="px-4 py-3.5">下次收錢日期</th>
                {isAdmin && <th className="px-4 py-3.5">繳費狀態</th>}
                {isAdmin && <th className="px-5 py-3.5 text-right">管理操作</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredMembers.map((m) => {
                const isSelf = Boolean(currentMember && currentMember.id === m.id);
                return (
                  <tr
                    key={m.id}
                    className={
                      isSelf
                        ? 'bg-sky-50/50'
                        : !m.active
                          ? 'bg-slate-50 opacity-60'
                          : 'hover:bg-slate-50/60'
                    }
                  >
                    <td className="px-5 py-3.5">
                      <div className="font-semibold text-slate-900">
                        {m.name}
                        {isAdmin && m.username && (
                          <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                            @{m.username}
                          </span>
                        )}
                        {isSelf && (
                          <span className="ml-1.5 rounded bg-sky-100 px-1.5 py-0.5 text-[10px] font-bold text-sky-800">
                            本人
                          </span>
                        )}
                        {!m.active && (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">
                            停用
                          </span>
                        )}
                      </div>
                      {m.phoneOrNote && (
                        <div className="text-xs text-slate-500">{m.phoneOrNote}</div>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${planBadgeClass(
                          m.planType
                        )}`}
                      >
                        {planLabel(m.planType)}
                      </span>
                      {m.planType !== 'dropin' && (
                        <div className="mt-0.5 text-[11px] text-slate-500">
                          {m.cycleSessions} 次 / 期
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-700">
                      {isAdmin || isSelf ? m.cycleStartDate || '—' : '—'}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {m.planType === 'dropin' ? (
                        <span className="text-slate-400">不適用</span>
                      ) : isAdmin || isSelf ? (
                        <div>
                          <span className="font-semibold text-slate-800">
                            {m.extendedWeeks} / {m.cycleMaxLeaves} 次
                          </span>
                          {m.extendedWeeks > 0 && (
                            <div className="text-[11px] font-medium text-emerald-700">
                              已展延 +{m.extendedWeeks} 週
                            </div>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">僅本人可見</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {m.planType === 'dropin' ? (
                        <span className="text-slate-400">單次收費</span>
                      ) : isAdmin || isSelf ? (
                        m.nextPaymentDate ? (
                          <div>
                            <div className="font-bold text-slate-900">{m.nextPaymentDate}</div>
                            {m.extendedWeeks > 0 && m.originalNextPaymentDate && (
                              <div className="text-[11px] text-slate-400 line-through">
                                原 {m.originalNextPaymentDate}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )
                      ) : (
                        <span className="text-slate-400">僅本人可見</span>
                      )}
                    </td>
                    {isAdmin && (
                      <td className="px-4 py-3.5 text-xs">
                        {m.planType === 'dropin' ? (
                          <span className="text-slate-500">依場次結算</span>
                        ) : m.paidCurrentCycle ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                            <CheckCircle className="h-3.5 w-3.5" />
                            已繳費
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 font-semibold text-rose-700">
                            <Clock className="h-3.5 w-3.5" />
                            待繳費
                          </span>
                        )}
                      </td>
                    )}
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {m.planType !== 'dropin' && !m.paidCurrentCycle && (
                            <button
                              onClick={() => openPayModal(m, false)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              收本期費
                            </button>
                          )}
                          {m.planType !== 'dropin' && m.paidCurrentCycle && (
                            <button
                              onClick={() => openPayModal(m, true)}
                              className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CalendarPlus className="h-3.5 w-3.5" />
                              續期收費
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(m)}
                            title="編輯團員／修正方案"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setResetPwMember(m);
                              setResetNewPin('');
                            }}
                            title="幫忘記密碼的團員修改密碼"
                            className="rounded-lg border border-amber-200 bg-amber-50 p-1.5 text-amber-700 hover:bg-amber-100 cursor-pointer"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteMember(m)}
                            title="刪除"
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Personal Fee Payment History: ADMIN ONLY */}
      {isAdmin && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Receipt className="h-4 w-4 text-emerald-600" />
            個人團費收款流水帳（僅管理者可見）
          </h3>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-100 text-slate-500">
                <tr>
                  <th className="py-2.5 pr-4">收款日期</th>
                  <th className="py-2.5 pr-4">團員</th>
                  <th className="py-2.5 pr-4">方案</th>
                  <th className="py-2.5 pr-4">起算日 / 堂數</th>
                  <th className="py-2.5 pr-4">金額</th>
                  <th className="py-2.5 pr-4">備註</th>
                  <th className="py-2.5 text-right">刪除</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {feePayments.map((fp) => (
                  <tr key={fp.id}>
                    <td className="py-2.5 pr-4 text-slate-600">{fp.date}</td>
                    <td className="py-2.5 pr-4 font-semibold text-slate-900">{fp.memberName}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${planBadgeClass(
                          fp.planType
                        )}`}
                      >
                        {planLabel(fp.planType)}
                      </span>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {fp.cycleStartDate || '—'} ({fp.sessionsCount}次)
                    </td>
                    <td className="py-2.5 pr-4 font-bold text-emerald-700">
                      +{formatMoney(fp.amount)}
                    </td>
                    <td className="py-2.5 pr-4 text-slate-500">{fp.note}</td>
                    <td className="py-2.5 text-right">
                      <button
                        disabled={busy}
                        onClick={() => handleDeletePayment(fp.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add/Edit Member Modal */}
      {showMemberModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingMember ? '編輯團員資料' : '新增團員'}
              </h3>
              <button
                onClick={() => setShowMemberModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMember} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  帳號（英數字皆可，最多 10 碼，不可重複）
                </label>
                <input
                  type="text"
                  maxLength={10}
                  value={mUsername}
                  onChange={(e) =>
                    setMUsername(e.target.value.replace(/[^A-Za-z0-9]/g, '').slice(0, 10))
                  }
                  placeholder="例：ccpk01（選填）"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">姓名 *</label>
                <input
                  type="text"
                  required
                  value={mName}
                  onChange={(e) => setMName(e.target.value)}
                  placeholder="輸入團員姓名"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">打球類別</label>
                <select
                  value={mPlan}
                  onChange={(e) => setMPlan(e.target.value as PlanType)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                >
                  <option value="quarterly">
                    季打（{formatMoney(settings.plans.quarterly.price)} /{' '}
                    {settings.plans.quarterly.months * settings.plans.quarterly.sessionsPerMonth}次，最多請假
                    {settings.plans.quarterly.maxLeaves}次）
                  </option>
                  <option value="monthly">
                    月打（{formatMoney(settings.plans.monthly.price)} /{' '}
                    {settings.plans.monthly.months * settings.plans.monthly.sessionsPerMonth}次，最多請假
                    {settings.plans.monthly.maxLeaves}次）
                  </option>
                  <option value="dropin">零打（每次 {formatMoney(settings.plans.dropin.price)}）</option>
                </select>
              </div>

              {mPlan !== 'dropin' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    本期起算週三日期
                  </label>
                  <input
                    type="date"
                    value={mStartDate}
                    onChange={(e) => setMStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">備註 / 聯絡資訊</label>
                <input
                  type="text"
                  value={mNote}
                  onChange={(e) => setMNote(e.target.value)}
                  placeholder="例：LINE名稱、球齡備註"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  {editingMember
                    ? '協助修改團員密碼（輸入新 4 碼數字，留空則不變更）'
                    : '團員登入密碼（4 碼數字）*'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  required={!editingMember}
                  value={mPassword}
                  onChange={(e) => setMPassword(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder={editingMember ? '留空不變更，或輸入 4 碼數字' : '請輸入 4 碼數字密碼'}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              {!editingMember && mPlan !== 'dropin' && (
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={mRecordPayNow}
                    onChange={(e) => setMRecordPayNow(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                  同時紀錄已收首期團費（自動計入公費收入）
                </label>
              )}

              {editingMember && (
                <div className="border-t border-slate-100 pt-3">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                    <input
                      type="checkbox"
                      checked={mActive}
                      onChange={(e) => setMActive(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600"
                    />
                    活躍團員（週三自動帶入固定名單）
                  </label>
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowMemberModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  儲存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Quick Admin Reset Member Password Modal */}
      {resetPwMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-lg font-bold text-slate-900">
                <KeyRound className="h-5 w-5 text-amber-600" />
                協助修改團員密碼
              </h3>
              <button
                onClick={() => setResetPwMember(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mt-2 text-xs text-slate-500">
              為團員 <strong>{resetPwMember.name}</strong> 設定新的 4 碼數字登入密碼：
            </p>
            <form onSubmit={handleQuickResetPassword} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">新 4 碼數字密碼 *</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={4}
                  autoFocus
                  required
                  value={resetNewPin}
                  onChange={(e) => setResetNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="請輸入 4 碼數字"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold tracking-widest outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setResetPwMember(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-amber-500 px-5 py-2 text-sm font-semibold text-white hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
                >
                  確認修改
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Pay / Renew Modal */}
      {payingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {payIsRenewal ? '續期繳費' : '記錄團費收款'} — {payingMember.name}
              </h3>
              <button
                onClick={() => setPayingMember(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {payIsRenewal && payingMember.extendedWeeks > 0 && (
              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-800">
                本期共有 <strong>{payingMember.extendedWeeks}</strong> 次有效請假，下次起算日已自動展延至{' '}
                <strong>{payingMember.nextPaymentDate}</strong>！
              </div>
            )}

            <form onSubmit={handleRecordPayment} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700">收款金額 ($)</label>
                <input
                  type="number"
                  required
                  min={0}
                  value={payAmount}
                  onChange={(e) => setPayAmount(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-bold outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">收款日期</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              {payIsRenewal && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    新週期起算週三日期（已含展延）
                  </label>
                  <input
                    type="date"
                    required
                    value={payNewStartDate}
                    onChange={(e) => setPayNewStartDate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">備註</label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPayingMember(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  確認收款
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
