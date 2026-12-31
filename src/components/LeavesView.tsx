import React, { useEffect, useState } from 'react';
import {
  CalendarOff,
  ArrowRight,
  Trash2,
  AlertCircle,
  CheckCircle2,
  LogIn,
  UserPlus,
} from 'lucide-react';
import { AppState } from '../types';
import { apiRequest, addDaysToDateStr, planBadgeClass, planLabel } from '../api';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onOpenMemberLogin: () => void;
  onOpenMemberRegister: () => void;
}

export const LeavesView: React.FC<Props> = ({
  state,
  onStateChange,
  notify,
  onOpenMemberLogin,
  onOpenMemberRegister,
}) => {
  const { members, leaves, settings, isAdmin, currentMember, nearestWednesday } = state;
  const eligibleMembers = members.filter(
    (m) => m.active && (m.planType === 'quarterly' || m.planType === 'monthly')
  );

  const [memberId, setMemberId] = useState(
    currentMember ? currentMember.id : eligibleMembers[0]?.id || ''
  );
  const [sessionDate, setSessionDate] = useState(nearestWednesday);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (currentMember) {
      setMemberId(currentMember.id);
    } else if (isAdmin && !memberId && eligibleMembers.length > 0) {
      setMemberId(eligibleMembers[0].id);
    }
  }, [currentMember, isAdmin, eligibleMembers, memberId]);

  const selectedMember = isAdmin
    ? eligibleMembers.find((m) => m.id === memberId) || null
    : currentMember;

  const isEligiblePlan = Boolean(
    selectedMember && (selectedMember.planType === 'quarterly' || selectedMember.planType === 'monthly')
  );
  const willExtend =
    isEligiblePlan && selectedMember
      ? selectedMember.extendedWeeks < selectedMember.cycleMaxLeaves
      : false;
  const previewNewNextDate =
    selectedMember?.nextPaymentDate && willExtend
      ? addDaysToDateStr(selectedMember.nextPaymentDate, 7)
      : selectedMember?.nextPaymentDate || null;

  const handleCreateLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedMember || !sessionDate) {
      notify('請選擇團員與請假日期', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/leaves', {
        method: 'POST',
        body: {
          memberId: selectedMember.id,
          sessionDate,
          reason: reason.trim() || '請假',
        },
      });
      onStateChange(next);
      setReason('');
      notify(
        willExtend
          ? `請假登記成功！已同步週三名單並自動展延下次收費日 +1 週`
          : `請假登記成功（已達本期請假上限，不予展延到期日）`
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '請假失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteLeave = async (leaveId: string) => {
    if (!window.confirm('確定要取消這筆請假紀錄嗎？（取消後將自動還原展延的週數並恢復該週三出席）')) {
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/leaves/${leaveId}`, { method: 'DELETE' });
      onStateChange(next);
      notify('已取消請假並還原到期日展延');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '取消失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">請假與收費展延管理</h2>
        <p className="mt-1 text-sm text-slate-500">
          目前規則：<strong>季打</strong>每季最多可請假{' '}
          <span className="font-bold text-emerald-700">{settings.plans.quarterly.maxLeaves} 次</span>
          、<strong>月打</strong>每月最多可請假{' '}
          <span className="font-bold text-sky-700">{settings.plans.monthly.maxLeaves} 次</span>
          ；額度內請假將自動展延下次收錢的時間（每次 +1 週），並同步更新該週三出席名單。
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Leave Registration Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <CalendarOff className="h-4 w-4 text-amber-600" />
            {isAdmin ? '登記團員請假（管理者）' : '團員線上自助請假'}
          </h3>

          {!isAdmin && !currentMember ? (
            <div className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-5 text-center">
              <p className="text-sm font-semibold text-slate-800">請先登入團員帳號即可自助請假</p>
              <p className="mt-1 text-xs text-slate-500">
                登入自己的姓名與 4 碼數字密碼即可自助請假；若尚未註冊可直接點選註冊帳號，忘記密碼可聯繫管理者協助修改。
              </p>
              <div className="mt-4 flex justify-center gap-2">
                <button
                  onClick={onOpenMemberLogin}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5" />
                  團員登入
                </button>
                <button
                  onClick={onOpenMemberRegister}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 cursor-pointer"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  註冊帳號
                </button>
              </div>
            </div>
          ) : !isAdmin && currentMember && !isEligiblePlan ? (
            <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
              <p className="font-semibold">
                您目前方案為「{planLabel(currentMember.planType)}」
              </p>
              <p className="mt-1">
                請假展延制度適用於季打與月打團員；如已報名特定週三零打但臨時無法出席，請直接至「報名表」點選自己的名字取消或標記請假，或聯繫管理者協助調整方案。
              </p>
            </div>
          ) : (
            <form onSubmit={handleCreateLeave} className="mt-4 space-y-4">
              {isAdmin ? (
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    選擇團員（季打 / 月打）
                  </label>
                  <select
                    value={memberId}
                    onChange={(e) => setMemberId(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                  >
                    {eligibleMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}（{planLabel(m.planType)}｜已請假 {m.extendedWeeks}/{m.cycleMaxLeaves} 次）
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                selectedMember && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-900">{selectedMember.name}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 font-semibold ${planBadgeClass(
                          selectedMember.planType
                        )}`}
                      >
                        {planLabel(selectedMember.planType)}
                      </span>
                    </div>
                    <div className="mt-1 text-slate-600">
                      本期已請假 {selectedMember.extendedWeeks} / {selectedMember.cycleMaxLeaves} 次
                    </div>
                  </div>
                )
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700">請假日期（週三）</label>
                <input
                  type="date"
                  required
                  value={sessionDate}
                  onChange={(e) => setSessionDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">請假原因</label>
                <input
                  type="text"
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="例：加班、出差、旅遊"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500"
                />
              </div>

              {selectedMember && isEligiblePlan && (
                <div
                  className={`rounded-xl border p-3.5 text-xs ${
                    willExtend
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  <div className="flex items-center gap-1.5 font-semibold">
                    {willExtend ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        符合請假展延資格（剩餘 {selectedMember.remainingLeavesQuota} 次額度）
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4 text-amber-600" />
                        已達本期請假展延上限（{selectedMember.extendedWeeks}/{selectedMember.cycleMaxLeaves} 次）
                      </>
                    )}
                  </div>
                  {selectedMember.nextPaymentDate && (
                    <div className="mt-2 flex items-center gap-2 font-medium">
                      <span>下次收費日：</span>
                      <span>{selectedMember.nextPaymentDate}</span>
                      {willExtend && previewNewNextDate && (
                        <>
                          <ArrowRight className="h-3.5 w-3.5" />
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 font-bold text-white">
                            {previewNewNextDate} (+1週)
                          </span>
                        </>
                      )}
                    </div>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={busy || !selectedMember}
                className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-amber-600 disabled:opacity-50 cursor-pointer"
              >
                送出請假登記
              </button>
            </form>
          )}
        </div>

        {/* Quota Overview & Leave History: Admin sees all; Member sees ONLY themselves; Guest sees none */}
        <div className="space-y-6 lg:col-span-3">
          {(isAdmin || currentMember) ? (
            <>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-base font-bold text-slate-900">
                  {isAdmin ? '團員本期請假額度與展延總覽（管理者）' : '我的本期請假額度與展延總覽'}
                </h3>
                {(() => {
                  const visibleQuotaMembers = isAdmin
                    ? eligibleMembers
                    : eligibleMembers.filter((m) => currentMember && m.id === currentMember.id);

                  if (visibleQuotaMembers.length === 0) {
                    return (
                      <p className="mt-3 text-xs text-slate-500">
                        {isAdmin
                          ? '目前尚無季打或月打團員'
                          : '您目前的類別為零打，不適用季／月打請假展延額度。'}
                      </p>
                    );
                  }

                  return (
                    <div
                      className={`mt-3 grid grid-cols-1 gap-3 ${
                        isAdmin ? 'sm:grid-cols-2' : ''
                      }`}
                    >
                      {visibleQuotaMembers.map((m) => {
                        const isSelf = Boolean(currentMember && currentMember.id === m.id);
                        const ratio =
                          m.cycleMaxLeaves > 0
                            ? Math.min(100, (m.extendedWeeks / m.cycleMaxLeaves) * 100)
                            : 100;
                        return (
                          <div
                            key={m.id}
                            className={`rounded-xl border p-3.5 ${
                              isSelf
                                ? 'border-sky-300 bg-sky-50/50'
                                : 'border-slate-100 bg-slate-50/70'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold text-slate-900">
                                  {m.name}
                                  {isSelf && (
                                    <span className="ml-1 text-[10px] font-bold text-sky-700">
                                      (本人)
                                    </span>
                                  )}
                                </span>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${planBadgeClass(
                                    m.planType
                                  )}`}
                                >
                                  {planLabel(m.planType)}
                                </span>
                              </div>
                              <span className="text-xs font-bold text-slate-700">
                                {m.extendedWeeks} / {m.cycleMaxLeaves} 次
                              </span>
                            </div>
                            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className={`h-full rounded-full ${
                                  m.extendedWeeks >= m.cycleMaxLeaves
                                    ? 'bg-amber-500'
                                    : 'bg-emerald-500'
                                }`}
                                style={{ width: `${ratio}%` }}
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
                              <span>原到期：{m.originalNextPaymentDate || '—'}</span>
                              <span className="font-semibold text-emerald-700">
                                展延後：{m.nextPaymentDate || '—'}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h3 className="text-base font-bold text-slate-900">
                  {isAdmin ? '歷史請假紀錄（全部團員）' : '我的歷史請假紀錄'}
                </h3>
                <div className="mt-3 overflow-x-auto">
                  {leaves.length === 0 ? (
                    <p className="py-6 text-center text-sm text-slate-500">尚無請假紀錄</p>
                  ) : (
                    <table className="w-full text-left text-xs">
                      <thead className="border-b border-slate-100 text-slate-500">
                        <tr>
                          <th className="py-2.5 pr-3">請假日期</th>
                          <th className="py-2.5 pr-3">團員</th>
                          <th className="py-2.5 pr-3">類別</th>
                          <th className="py-2.5 pr-3">原因</th>
                          <th className="py-2.5 pr-3">展延狀態</th>
                          <th className="py-2.5 text-right">操作</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {leaves.map((lv) => {
                          const canCancel =
                            isAdmin || Boolean(currentMember && lv.memberId === currentMember.id);
                          return (
                            <tr key={lv.id}>
                              <td className="py-2.5 pr-3 font-semibold text-slate-800">
                                {lv.sessionDate}
                              </td>
                              <td className="py-2.5 pr-3 font-medium text-slate-900">
                                {lv.memberName}
                              </td>
                              <td className="py-2.5 pr-3">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${planBadgeClass(
                                    lv.planType
                                  )}`}
                                >
                                  {planLabel(lv.planType)}
                                </span>
                              </td>
                              <td className="py-2.5 pr-3 text-slate-600">{lv.reason || '—'}</td>
                              <td className="py-2.5 pr-3">
                                {lv.extendsCycle ? (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-semibold text-emerald-800">
                                    展延 +1 週
                                  </span>
                                ) : (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-slate-500">
                                    超額不展延
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 text-right">
                                {canCancel && (
                                  <button
                                    disabled={busy}
                                    onClick={() => handleDeleteLeave(lv.id)}
                                    title="取消請假"
                                    className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <p className="text-sm font-semibold text-slate-700">
                個人請假額度、展延到期日與請假紀錄僅限本人登入檢視
              </p>
              <p className="mt-1 text-xs text-slate-500">
                登入您的團員帳號後，即可查看自己本期的請假額度與展延日期，不會看到其他團員的個人紀錄。
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
