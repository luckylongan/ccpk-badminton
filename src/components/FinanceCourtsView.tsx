import React, { useState } from 'react';
import {
  Wallet,
  Building2,
  PlusCircle,
  Trash2,
  CheckCircle2,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  ShieldAlert,
} from 'lucide-react';
import { AppState, ClubSession } from '../types';
import { apiRequest, formatMoney } from '../api';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onOpenSession: (date: string) => void;
}

export const FinanceCourtsView: React.FC<Props> = ({
  state,
  onStateChange,
  notify,
  onOpenSession,
}) => {
  const { financials, sessions, feePayments, shuttlePurchases, extraTransactions, shuttleTypes, isAdmin } = state;
  const [busy, setBusy] = useState(false);

  // Extra transaction form
  const [txDate, setTxDate] = useState(new Date().toISOString().slice(0, 10));
  const [txType, setTxType] = useState<'income' | 'expense'>('expense');
  const [txCategory, setTxCategory] = useState<'court' | 'shuttle' | 'fee' | 'other'>('other');
  const [txAmount, setTxAmount] = useState(0);
  const [txDesc, setTxDesc] = useState('');

  if (!isAdmin || !financials) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
        <h2 className="mt-3 text-lg font-bold text-slate-900">公費帳本與個人流水帳僅限管理者檢視</h2>
      </div>
    );
  }

  const handleToggleCourtPaid = async (s: ClubSession) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${s.date}`, {
        method: 'PUT',
        body: { courtPaid: !s.courtPaid },
      });
      onStateChange(next);
      notify(
        !s.courtPaid
          ? `已標記 ${s.date} 場地費 ${formatMoney(s.courtFee)} 已支付`
          : `已改回未支付狀態`
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchCourtCount = async (s: ClubSession, count: 1 | 2) => {
    const newFee = count * s.courtHourlyRate * s.courtHours;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/sessions/${s.date}`, {
        method: 'PUT',
        body: { courtCount: count, courtFee: newFee },
      });
      onStateChange(next);
      notify(`已更新 ${s.date} 為 ${count} 面場地（${formatMoney(newFee)}）`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '更新失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddTx = async (e: React.FormEvent) => {
    e.preventDefault();
    if (txAmount <= 0 || !txDesc.trim()) {
      notify('請輸入有效金額與說明', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/transactions', {
        method: 'POST',
        body: {
          date: txDate,
          type: txType,
          category: txCategory,
          amount: txAmount,
          description: txDesc.trim(),
        },
      });
      onStateChange(next);
      setTxAmount(0);
      setTxDesc('');
      notify('已新增公費收支明細');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '新增失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteTx = async (id: string) => {
    if (!window.confirm('確定要刪除此筆收支紀錄嗎？')) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/transactions/${id}`, { method: 'DELETE' });
      onStateChange(next);
      notify('已刪除該筆收支紀錄');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  type LedgerEntry = {
    id: string;
    date: string;
    type: 'income' | 'expense';
    tag: string;
    title: string;
    amount: number;
    removableTxId?: string;
  };

  const ledger: LedgerEntry[] = [];

  for (const fp of feePayments) {
    ledger.push({
      id: `fp_${fp.id}`,
      date: fp.date,
      type: 'income',
      tag: '團費收入',
      title: `${fp.memberName} (${fp.planType === 'quarterly' ? '季打' : '月打'}) ${fp.note}`,
      amount: fp.amount,
    });
  }

  for (const s of sessions) {
    if (s.courtPaid && s.courtFee > 0) {
      ledger.push({
        id: `court_${s.id}`,
        date: s.date,
        type: 'expense',
        tag: '租場地費',
        title: `${s.date} 場地費 (${s.courtCount}面 × ${s.courtHourlyRate} × ${s.courtHours}hr) ${s.courtNote}`,
        amount: s.courtFee,
      });
    }
    const dropinPaidSum = s.registrations
      .filter((r) => r.planType === 'dropin' && r.status === 'attending' && r.dropinPaid)
      .reduce((sum, r) => sum + r.dropinFee, 0);
    const dropinNames = s.registrations
      .filter((r) => r.planType === 'dropin' && r.status === 'attending' && r.dropinPaid)
      .map((r) => r.name);
    if (dropinPaidSum > 0) {
      ledger.push({
        id: `dropin_${s.id}`,
        date: s.date,
        type: 'income',
        tag: '零打公費',
        title: `${s.date} 零打收款（${dropinNames.join('、')}）`,
        amount: dropinPaidSum,
      });
    }
  }

  for (const sp of shuttlePurchases) {
    const st = shuttleTypes.find((t) => t.id === sp.shuttleTypeId);
    ledger.push({
      id: `sp_${sp.id}`,
      date: sp.date,
      type: 'expense',
      tag: '買羽毛球',
      title: `${st?.name || '羽球'} × ${sp.tubes} 桶（${sp.shuttleCount}顆）${sp.buyer ? `・採購：${sp.buyer}` : ''}`,
      amount: sp.totalCost,
    });
  }

  for (const tx of extraTransactions) {
    ledger.push({
      id: `tx_${tx.id}`,
      date: tx.date,
      type: tx.type,
      tag: tx.type === 'income' ? '其他收入' : '其他支出',
      title: tx.description,
      amount: tx.amount,
      removableTxId: tx.id,
    });
  }

  ledger.sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <h2 className="text-xl font-bold text-slate-900">租場地費用與公費帳本（管理者專屬）</h2>
        <p className="mt-1 text-sm text-slate-500">
          團費（季打/月打）與零打收入扣除實際租場地費後，剩餘金額全數納入「買球公費」；此帳本與個人收款流水帳僅管理者可見。
        </p>
      </div>

      {/* Treasury Breakdown Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">累計總收入（團費＋零打）</div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            +{formatMoney(financials.totalIncome)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            季/月打 {formatMoney(financials.membershipIncome)} ・ 零打{' '}
            {formatMoney(financials.dropinIncomePaid)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">累計租場地支出（已付）</div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            −{formatMoney(financials.paidCourtFees)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            尚有待付場地費 {formatMoney(financials.unpaidCourtFees)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="text-xs font-medium text-slate-500">累計買羽毛球支出</div>
          <div className="mt-2 text-2xl font-bold text-sky-700">
            −{formatMoney(financials.shuttlePurchaseExpense)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            場次實際已耗球值約 {formatMoney(financials.totalShuttleUsageCost)}
          </div>
        </div>

        <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50/50 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>目前買球公費餘額</span>
            <Wallet className="h-4 w-4" />
          </div>
          <div
            className={`mt-2 text-3xl font-bold ${
              financials.publicFundBalance >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatMoney(financials.publicFundBalance)}
          </div>
          <div className="mt-1.5 text-xs text-emerald-800/80">可用於後續買球與場地週轉</div>
        </div>
      </div>

      {/* Court Rental Management Table */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Building2 className="h-4 w-4 text-emerald-600" />
            各週三租場地費用明細（支援 1 或 2 面場地切換）
          </h3>
          <span className="text-xs text-slate-500">
            總場租 {formatMoney(financials.totalCourtFees)}（已付{' '}
            {formatMoney(financials.paidCourtFees)}）
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 text-slate-500">
              <tr>
                <th className="py-2.5 pr-4">日期</th>
                <th className="py-2.5 pr-4">場地數切換</th>
                <th className="py-2.5 pr-4">場地費</th>
                <th className="py-2.5 pr-4">出席人數 / 人均場租</th>
                <th className="py-2.5 pr-4">備註</th>
                <th className="py-2.5 pr-4">支付狀態</th>
                <th className="py-2.5 text-right">操作</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sessions.map((s) => {
                const attending = s.registrations.filter((r) => r.status === 'attending').length;
                const perPerson = attending > 0 ? Math.round(s.courtFee / attending) : 0;
                return (
                  <tr key={s.id} className="hover:bg-slate-50/60">
                    <td className="py-3 pr-4">
                      <button
                        onClick={() => onOpenSession(s.date)}
                        className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        {s.date}
                      </button>
                    </td>
                    <td className="py-3 pr-4">
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        {[1, 2].map((num) => (
                          <button
                            key={num}
                            disabled={busy}
                            onClick={() => handleSwitchCourtCount(s, num as 1 | 2)}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold transition cursor-pointer ${
                              s.courtCount === num
                                ? 'bg-emerald-600 text-white'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {num}面
                          </button>
                        ))}
                      </div>
                      <span className="ml-2 text-slate-400">
                        ({formatMoney(s.courtHourlyRate)}×{s.courtHours}hr)
                      </span>
                    </td>
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      {formatMoney(s.courtFee)}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {attending} 人（約 {formatMoney(perPerson)}/人）
                    </td>
                    <td className="py-3 pr-4 text-slate-500">{s.courtNote || '—'}</td>
                    <td className="py-3 pr-4">
                      {s.courtPaid ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          已付款
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 font-semibold text-amber-800">
                          <Clock className="h-3 w-3" />
                          未付款
                        </span>
                      )}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        disabled={busy}
                        onClick={() => handleToggleCourtPaid(s)}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 cursor-pointer"
                      >
                        {s.courtPaid ? '改為未付' : '標記已付'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Unified Public Fund Ledger & Extra Transaction Form */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2">
          <h3 className="text-base font-bold text-slate-900">社團公費與個人收支完整流水帳</h3>
          <div className="mt-4 space-y-2">
            {ledger.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">尚無帳目紀錄</p>
            ) : (
              ledger.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 px-4 py-3 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`rounded-lg p-1.5 ${
                        item.type === 'income'
                          ? 'bg-emerald-50 text-emerald-600'
                          : 'bg-rose-50 text-rose-600'
                      }`}
                    >
                      {item.type === 'income' ? (
                        <ArrowUpRight className="h-4 w-4" />
                      ) : (
                        <ArrowDownRight className="h-4 w-4" />
                      )}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-500">{item.date}</span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700">
                          {item.tag}
                        </span>
                      </div>
                      <div className="mt-0.5 font-medium text-slate-800">{item.title}</div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-sm font-bold ${
                        item.type === 'income' ? 'text-emerald-700' : 'text-rose-600'
                      }`}
                    >
                      {item.type === 'income' ? '+' : '−'}
                      {formatMoney(item.amount)}
                    </span>
                    {item.removableTxId && (
                      <button
                        disabled={busy}
                        onClick={() => handleDeleteTx(item.removableTxId!)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <form
          onSubmit={handleAddTx}
          className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <PlusCircle className="h-4 w-4 text-emerald-600" />
            登記其他公費收支
          </h3>
          <p className="mt-1 text-xs text-slate-500">
            例如球友贊助、額外臨時場地、飲用水或雜支
          </p>
          <div className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">日期</label>
              <input
                type="date"
                required
                value={txDate}
                onChange={(e) => setTxDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">收支類型</label>
                <select
                  value={txType}
                  onChange={(e) => setTxType(e.target.value as 'income' | 'expense')}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="expense">支出 (−)</option>
                  <option value="income">收入 (+)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">分類</label>
                <select
                  value={txCategory}
                  onChange={(e) =>
                    setTxCategory(e.target.value as 'court' | 'shuttle' | 'fee' | 'other')
                  }
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  <option value="other">雜項 / 其他</option>
                  <option value="court">額外場地費</option>
                  <option value="shuttle">球具耗材</option>
                  <option value="fee">贊助 / 補繳</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">金額 ($)</label>
              <input
                type="number"
                min={1}
                required
                value={txAmount || ''}
                onChange={(e) => setTxAmount(Number(e.target.value))}
                placeholder="輸入金額"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">項目說明</label>
              <input
                type="text"
                required
                value={txDesc}
                onChange={(e) => setTxDesc(e.target.value)}
                placeholder="例：球友贊助買球金"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
            >
              新增收支紀錄
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
