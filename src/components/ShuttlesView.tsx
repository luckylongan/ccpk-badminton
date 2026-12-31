import React, { useEffect, useState } from 'react';
import { ShoppingCart, Plus, Trash2, Edit3, AlertTriangle, X } from 'lucide-react';
import { AppState, ShuttleType } from '../types';
import { apiRequest, formatMoney } from '../api';
import { ShuttlecockIcon } from './ShuttlecockIcon';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
}

export const ShuttlesView: React.FC<Props> = ({ state, onStateChange, notify }) => {
  const { shuttleTypes, shuttlePurchases, sessions, isAdmin } = state;
  const [busy, setBusy] = useState(false);

  // Add/Edit Shuttle Type Modal
  const [showTypeModal, setShowTypeModal] = useState(false);
  const [editingType, setEditingType] = useState<ShuttleType | null>(null);
  const [tName, setTName] = useState('');
  const [tBrand, setTBrand] = useState('');
  const [tPerTube, setTPerTube] = useState(12);
  const [tTubePrice, setTTubePrice] = useState(720);
  const [tAlert, setTAlert] = useState(12);
  const [tNote, setTNote] = useState('');

  // Purchase form
  const [pDate, setPDate] = useState(new Date().toISOString().slice(0, 10));
  const [pTypeId, setPTypeId] = useState(shuttleTypes[0]?.id || '');
  const [pTubes, setPTubes] = useState(2);
  const [pTubePrice, setPTubePrice] = useState(shuttleTypes[0]?.tubePrice || 660);
  const [pBuyer, setPBuyer] = useState('');
  const [pNote, setPNote] = useState('');

  // Auto-sync selected shuttle type & default tube price when shuttleTypes changes (e.g. adding the first shuttle type!)
  useEffect(() => {
    if (shuttleTypes.length === 0) {
      if (pTypeId) setPTypeId('');
      return;
    }
    const existing = shuttleTypes.find((s) => s.id === pTypeId);
    if (!existing) {
      setPTypeId(shuttleTypes[0].id);
      setPTubePrice(shuttleTypes[0].tubePrice);
    }
  }, [shuttleTypes, pTypeId]);

  const handleSelectPurchaseType = (id: string) => {
    setPTypeId(id);
    const found = shuttleTypes.find((s) => s.id === id);
    if (found) setPTubePrice(found.tubePrice);
  };

  const openAddType = () => {
    setEditingType(null);
    setTName('');
    setTBrand('');
    setTPerTube(12);
    setTTubePrice(720);
    setTAlert(12);
    setTNote('');
    setShowTypeModal(true);
  };

  const openEditType = (st: ShuttleType) => {
    setEditingType(st);
    setTName(st.name);
    setTBrand(st.brand);
    setTPerTube(st.perTube);
    setTTubePrice(st.tubePrice);
    setTAlert(st.lowStockAlert);
    setTNote(st.note);
    setShowTypeModal(true);
  };

  const handleSaveType = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tName.trim()) {
      notify('請輸入羽球品名', 'error');
      return;
    }
    setBusy(true);
    try {
      let next: AppState;
      if (editingType) {
        next = await apiRequest<AppState>(`/api/shuttle-types/${editingType.id}`, {
          method: 'PUT',
          body: {
            name: tName.trim(),
            brand: tBrand.trim(),
            perTube: tPerTube,
            tubePrice: tTubePrice,
            lowStockAlert: tAlert,
            note: tNote.trim(),
          },
        });
        notify(`已更新羽球「${tName.trim()}」單價與資訊`);
      } else {
        next = await apiRequest<AppState>('/api/shuttle-types', {
          method: 'POST',
          body: {
            name: tName.trim(),
            brand: tBrand.trim(),
            perTube: tPerTube,
            tubePrice: tTubePrice,
            lowStockAlert: tAlert,
            note: tNote.trim(),
          },
        });
        notify(`已新增羽球品項「${tName.trim()}」`);
      }
      onStateChange(next);
      setShowTypeModal(false);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '儲存失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteType = async (st: ShuttleType) => {
    if (!window.confirm(`確定要刪除羽球品項「${st.name}」嗎？`)) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/shuttle-types/${st.id}`, { method: 'DELETE' });
      onStateChange(next);
      notify(`已刪除「${st.name}」`);
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTypeId = pTypeId || shuttleTypes[0]?.id || '';
    if (!resolvedTypeId || pTubes <= 0) {
      notify('請選擇羽球種類並輸入購買桶數', 'error');
      return;
    }
    const st = shuttleTypes.find((s) => s.id === resolvedTypeId);
    const perTube = st?.perTube || 12;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/shuttle-purchases', {
        method: 'POST',
        body: {
          date: pDate,
          shuttleTypeId: resolvedTypeId,
          tubes: pTubes,
          shuttleCount: Math.round(pTubes * perTube),
          tubePrice: pTubePrice,
          totalCost: Math.round(pTubes * pTubePrice),
          buyer: pBuyer.trim(),
          note: pNote.trim(),
        },
      });
      onStateChange(next);
      setPNote('');
      notify(
        `已登記購買 ${pTubes} 桶羽球（${formatMoney(pTubes * pTubePrice)} 已從公費扣除並補入庫存）`
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '新增失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePurchase = async (id: string) => {
    if (!window.confirm('確定要刪除此筆買球紀錄嗎？（庫存與公費支出將同步調整）')) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/shuttle-purchases/${id}`, { method: 'DELETE' });
      onStateChange(next);
      notify('已刪除該筆採購紀錄');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const usageHistory = sessions.flatMap((s) =>
    s.shuttleUsage.map((u) => {
      const st = shuttleTypes.find((t) => t.id === u.shuttleTypeId);
      return {
        id: u.id,
        date: s.date,
        shuttleName: st?.name || '已刪除品項',
        quantity: u.quantity,
        unitPrice: u.unitPriceSnapshot,
        cost: Math.round(u.quantity * u.unitPriceSnapshot),
        note: u.note,
      };
    })
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {isAdmin ? '買羽毛球與庫存消耗管理' : '羽毛球現有庫存與用球紀錄'}
          </h2>
          <p className="text-sm text-slate-500">
            {isAdmin
              ? '支援多種羽球型號獨立定價、採購自動扣公費、週三用球自動扣庫存'
              : '查看目前社團各款羽毛球剩餘庫存與每週用球數'}
          </p>
        </div>
        {isAdmin && (
          <button
            onClick={openAddType}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            新增羽球種類
          </button>
        )}
      </div>

      {/* Shuttle Types Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {shuttleTypes.map((st) => (
          <div
            key={st.id}
            className={`rounded-2xl border bg-white p-5 shadow-sm ${
              st.isLowStock ? 'border-amber-300' : 'border-slate-200'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-slate-900">{st.name}</h3>
                  {st.isLowStock && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                      <AlertTriangle className="h-3 w-3" />
                      低庫存
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {st.brand ? `${st.brand} ・ ` : ''}
                  {st.note || '無備註'}
                </p>
              </div>
              {isAdmin && (
                <div className="flex gap-1">
                  <button
                    onClick={() => openEditType(st)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    onClick={() => handleDeleteType(st)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {isAdmin && (
              <div className="mt-4 grid grid-cols-2 gap-3 rounded-xl bg-slate-50 p-3 text-xs">
                <div>
                  <div className="text-slate-500">每桶單價 ({st.perTube}顆)</div>
                  <div className="mt-0.5 text-base font-bold text-slate-900">
                    {formatMoney(st.tubePrice)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-500">單顆價格</div>
                  <div className="mt-0.5 text-base font-bold text-sky-700">
                    {formatMoney(st.unitPrice)} / 顆
                  </div>
                </div>
              </div>
            )}

            <div className="mt-3 flex items-end justify-between text-xs">
              <div className="text-slate-500">
                累計進貨 {st.purchasedQty} 顆 ・ 已用 {st.usedQty} 顆
              </div>
              <div className="text-right">
                <span className="text-xl font-bold text-emerald-700">{st.currentStock}</span>
                <span className="ml-1 text-slate-500">顆 ({st.currentTubes}桶)</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Purchase Form & Ledger (Admin only) + Usage History */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {isAdmin && (
          <form
            onSubmit={handleRecordPurchase}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-2"
          >
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShoppingCart className="h-4 w-4 text-emerald-600" />
              登記買羽毛球（公費支出）
            </h3>
            <div className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">採購日期</label>
                <input
                  type="date"
                  required
                  value={pDate}
                  onChange={(e) => setPDate(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700">羽球種類</label>
                <select
                  value={pTypeId}
                  onChange={(e) => handleSelectPurchaseType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                >
                  {shuttleTypes.map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.name}（預設 {formatMoney(st.tubePrice)}/桶）
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">購買桶數</label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    required
                    value={pTubes}
                    onChange={(e) => setPTubes(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    本次每桶單價 ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={pTubePrice}
                    onChange={(e) => setPTubePrice(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-emerald-50 p-3 text-xs text-emerald-900">
                本次共購入{' '}
                <strong>
                  {pTubes *
                    (shuttleTypes.find((s) => s.id === (pTypeId || shuttleTypes[0]?.id))?.perTube ||
                      12)}
                </strong>{' '}
                顆，總金額 <strong className="text-sm">{formatMoney(pTubes * pTubePrice)}</strong>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">採購人</label>
                  <input
                    type="text"
                    value={pBuyer}
                    onChange={(e) => setPBuyer(e.target.value)}
                    placeholder="例：陳志豪"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">備註</label>
                  <input
                    type="text"
                    value={pNote}
                    onChange={(e) => setPNote(e.target.value)}
                    placeholder="例：團購優惠"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                確認進貨並扣除公費
              </button>
            </div>
          </form>
        )}

        <div className={`space-y-6 ${isAdmin ? 'lg:col-span-3' : 'lg:col-span-5'}`}>
          {/* Purchases Table: ADMIN ONLY */}
          {isAdmin && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h3 className="text-base font-bold text-slate-900">買羽毛球進貨紀錄（管理者檢視）</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-3">日期</th>
                      <th className="py-2.5 pr-3">羽球品項</th>
                      <th className="py-2.5 pr-3">數量</th>
                      <th className="py-2.5 pr-3">每桶價</th>
                      <th className="py-2.5 pr-3">總花費</th>
                      <th className="py-2.5 pr-3">採購人 / 備註</th>
                      <th className="py-2.5 text-right">刪除</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {shuttlePurchases.map((p) => {
                      const st = shuttleTypes.find((t) => t.id === p.shuttleTypeId);
                      return (
                        <tr key={p.id}>
                          <td className="py-2.5 pr-3 text-slate-600">{p.date}</td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {st?.name || '已刪除品項'}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-700">
                            {p.tubes} 桶 ({p.shuttleCount} 顆)
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600">{formatMoney(p.tubePrice)}</td>
                          <td className="py-2.5 pr-3 font-bold text-rose-600">
                            −{formatMoney(p.totalCost)}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-500">
                            {[p.buyer, p.note].filter(Boolean).join(' ・ ') || '—'}
                          </td>
                          <td className="py-2.5 text-right">
                            <button
                              disabled={busy}
                              onClick={() => handleDeletePurchase(p.id)}
                              className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Usage History Table */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <ShuttlecockIcon className="h-4 w-4 text-sky-600" />
              各週三每次用球消耗明細
            </h3>
            <div className="mt-3 overflow-x-auto">
              {usageHistory.length === 0 ? (
                <p className="py-4 text-center text-xs text-slate-500">尚無用球紀錄</p>
              ) : (
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-slate-100 text-slate-500">
                    <tr>
                      <th className="py-2.5 pr-3">場次日期</th>
                      <th className="py-2.5 pr-3">羽球品項</th>
                      <th className="py-2.5 pr-3">使用顆數</th>
                      {isAdmin && <th className="py-2.5 pr-3">單顆單價</th>}
                      {isAdmin && <th className="py-2.5 pr-3">消耗成本</th>}
                      <th className="py-2.5">備註</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {usageHistory.map((u) => (
                      <tr key={u.id}>
                        <td className="py-2.5 pr-3 font-medium text-slate-700">{u.date}</td>
                        <td className="py-2.5 pr-3 font-semibold text-slate-900">
                          {u.shuttleName}
                        </td>
                        <td className="py-2.5 pr-3 font-bold text-sky-700">{u.quantity} 顆</td>
                        {isAdmin && (
                          <td className="py-2.5 pr-3 text-slate-600">{formatMoney(u.unitPrice)}</td>
                        )}
                        {isAdmin && (
                          <td className="py-2.5 pr-3 font-semibold text-slate-800">
                            {formatMoney(u.cost)}
                          </td>
                        )}
                        <td className="py-2.5 text-slate-500">{u.note || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Add/Edit Shuttle Type Modal */}
      {showTypeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">
                {editingType ? '編輯羽球種類與單價' : '新增羽球種類'}
              </h3>
              <button
                onClick={() => setShowTypeModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveType} className="mt-4 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  羽球名稱 / 型號 *
                </label>
                <input
                  type="text"
                  required
                  value={tName}
                  onChange={(e) => setTName(e.target.value)}
                  placeholder="例：Yonex AS-30、勝利藍蓋"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">品牌</label>
                  <input
                    type="text"
                    value={tBrand}
                    onChange={(e) => setTBrand(e.target.value)}
                    placeholder="例：Yonex / Victor / RSL"
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">每桶顆數</label>
                  <input
                    type="number"
                    min={1}
                    required
                    value={tPerTube}
                    onChange={(e) => setTPerTube(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">每桶單價 ($)</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={tTubePrice}
                    onChange={(e) => setTTubePrice(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">低庫存警示 (顆)</label>
                  <input
                    type="number"
                    min={0}
                    value={tAlert}
                    onChange={(e) => setTAlert(Number(e.target.value))}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="rounded-xl bg-sky-50 p-3 text-xs text-sky-900">
                自動換算單顆價格：
                <strong>${(tTubePrice / Math.max(1, tPerTube)).toFixed(1)} 元 / 顆</strong>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">備註說明</label>
                <input
                  type="text"
                  value={tNote}
                  onChange={(e) => setTNote(e.target.value)}
                  placeholder="例：比賽專用、耐打度佳"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowTypeModal(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-sm text-slate-600 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  儲存
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
