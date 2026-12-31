import React, { useEffect, useState } from 'react';
import {
  MessageSquare,
  Send,
  Lock,
  User,
  UserX,
  Trash2,
  Reply,
  ShieldCheck,
  Power,
  LogIn,
} from 'lucide-react';
import { AppState, BoardMessage } from '../types';
import { apiRequest } from '../api';

interface Props {
  state: AppState;
  onStateChange: (next: AppState) => void;
  notify: (msg: string, type?: 'success' | 'error') => void;
  onOpenMemberLogin: () => void;
}

function formatTimestamp(iso: string): string {
  try {
    const dt = new Date(iso);
    const y = dt.getFullYear();
    const m = String(dt.getMonth() + 1).padStart(2, '0');
    const d = String(dt.getDate()).padStart(2, '0');
    const hh = String(dt.getHours()).padStart(2, '0');
    const mm = String(dt.getMinutes()).padStart(2, '0');
    return `${y}-${m}-${d} ${hh}:${mm}`;
  } catch {
    return iso;
  }
}

export const MessageBoardView: React.FC<Props> = ({
  state,
  onStateChange,
  notify,
  onOpenMemberLogin,
}) => {
  const { messages = [], settings, isAdmin, currentMember } = state;
  const boardEnabled = settings.messageBoardEnabled !== false;
  const isLoggedIn = Boolean(isAdmin || currentMember);

  const [isAnonymous, setIsAnonymous] = useState(false);
  const [authorName, setAuthorName] = useState(
    isAdmin ? '管理者' : currentMember?.name || ''
  );
  const [adminOnly, setAdminOnly] = useState(false);
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);

  // Admin reply editing
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  // Filter for admin (all / public / private)
  const [filter, setFilter] = useState<'all' | 'public' | 'private'>('all');

  useEffect(() => {
    if (isAdmin && !authorName) {
      setAuthorName('管理者');
    } else if (currentMember && !authorName) {
      setAuthorName(currentMember.name);
    }
  }, [isAdmin, currentMember, authorName]);

  useEffect(() => {
    if (!isLoggedIn && adminOnly) {
      setAdminOnly(false);
    }
  }, [isLoggedIn, adminOnly]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) {
      notify('請輸入留言內容', 'error');
      return;
    }
    if (!isAnonymous && !authorName.trim()) {
      notify('實名留言請填寫姓名，或改選匿名留言', 'error');
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/messages', {
        method: 'POST',
        body: {
          content: content.trim(),
          isAnonymous,
          authorName: isAnonymous ? '' : authorName.trim(),
          adminOnly,
        },
      });
      onStateChange(next);
      setContent('');
      notify(
        adminOnly
          ? '已送出私密留言！（僅管理員看得到）'
          : '留言已發佈！'
      );
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '留言送出失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveReply = async (msgId: string) => {
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/messages/${msgId}/reply`, {
        method: 'PUT',
        body: { adminReply: replyDraft.trim() },
      });
      onStateChange(next);
      setReplyingId(null);
      setReplyDraft('');
      notify('已更新管理者回覆');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '回覆失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (msg: BoardMessage) => {
    if (!window.confirm('確定要刪除這則留言嗎？')) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>(`/api/messages/${msg.id}`, {
        method: 'DELETE',
      });
      onStateChange(next);
      notify('已刪除留言');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '刪除失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleBoard = async () => {
    const nextEnabled = !boardEnabled;
    if (
      !nextEnabled &&
      !window.confirm('確定要關閉留言板嗎？關閉後一般球友將隱藏留言板且無法留言（現有留言會保留）。')
    ) {
      return;
    }
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/messages/settings', {
        method: 'PUT',
        body: { enabled: nextEnabled },
      });
      onStateChange(next);
      notify(nextEnabled ? '已重新開啟留言板' : '已關閉留言板（一般球友已隱藏）');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '切換失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleClearAllMessages = async () => {
    if (!window.confirm(`確定要清空全部 ${messages.length} 則留言嗎？此動作無法復原。`)) return;
    setBusy(true);
    try {
      const next = await apiRequest<AppState>('/api/messages', {
        method: 'DELETE',
      });
      onStateChange(next);
      notify('已清空全部留言');
    } catch (err: unknown) {
      notify(err instanceof Error ? err.message : '清空失敗', 'error');
    } finally {
      setBusy(false);
    }
  };

  const filteredMessages = messages.filter((m) => {
    if (filter === 'public') return !m.adminOnly;
    if (filter === 'private') return m.adminOnly;
    return true;
  });

  const privateCount = messages.filter((m) => m.adminOnly).length;

  if (!boardEnabled && !isAdmin) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center shadow-sm">
        <MessageSquare className="mx-auto h-10 w-10 text-slate-300" />
        <h2 className="mt-3 text-lg font-bold text-slate-800">留言板目前已關閉</h2>
        <p className="mt-1 text-sm text-slate-500">管理者暫時關閉了留言板功能。</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="flex items-center gap-2 text-xl font-bold text-slate-900">
              <MessageSquare className="h-5 w-5 text-emerald-600" />
              社團留言板
            </h2>
            {isAdmin && (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  boardEnabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-700'
                }`}
              >
                {boardEnabled ? '目前開放中' : '目前已關閉（僅管理者可見）'}
              </span>
            )}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            歡迎大家交流打球心得、揪團或提出社團建議；可選擇「實名」或「匿名」，也能勾選「只讓管理員看得到」傳送悄悄話。
          </p>
        </div>

        {isAdmin && (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleBoard}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2 text-xs font-bold shadow-xs transition cursor-pointer ${
                boardEnabled
                  ? 'border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              <Power className="h-3.5 w-3.5" />
              {boardEnabled ? '關閉留言板' : '重新開啟留言板'}
            </button>
            {messages.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={handleClearAllMessages}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                清空留言
              </button>
            )}
          </div>
        )}
      </div>

      {/* Compose Form */}
      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
      >
        {/* 1. 留言身分 */}
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700">留言身分</label>
            <div className="mt-1.5 grid max-w-sm grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setIsAnonymous(false)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                  !isAnonymous
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <User className="h-3.5 w-3.5" />
                實名留言
              </button>
              <button
                type="button"
                onClick={() => setIsAnonymous(true)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-bold transition cursor-pointer ${
                  isAnonymous
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <UserX className="h-3.5 w-3.5" />
                匿名留言
              </button>
            </div>
          </div>

          {!isAnonymous && (
            <div>
              <label className="block text-xs font-semibold text-slate-700">您的姓名 / 稱呼 *</label>
              <input
                type="text"
                required
                value={authorName}
                onChange={(e) => setAuthorName(e.target.value)}
                placeholder="請輸入姓名"
                className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm outline-none focus:border-emerald-500 sm:max-w-sm"
              />
            </div>
          )}
        </div>

        {/* 2. 誰可以看到這則留言（勾選方式，位於留言身分與留言內容中間；需登入才能勾選） */}
        {isLoggedIn ? (
          <label
            className={`flex cursor-pointer flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm transition ${
              adminOnly
                ? 'border-amber-400 bg-amber-50 text-amber-950'
                : 'border-slate-200 bg-slate-50/70 text-slate-700 hover:border-slate-300'
            }`}
          >
            <input
              type="checkbox"
              checked={adminOnly}
              onChange={(e) => setAdminOnly(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <Lock
              className={`h-4 w-4 shrink-0 ${adminOnly ? 'text-amber-600' : 'text-slate-400'}`}
            />
            <span className="font-semibold">只讓管理員看得到</span>
            <span className="text-xs text-slate-500">
              （僅您本人與管理員可見，方便日後查看管理員回覆）
            </span>
          </label>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                disabled
                checked={false}
                className="h-4 w-4 cursor-not-allowed rounded border-slate-300 opacity-50"
              />
              <Lock className="h-4 w-4 shrink-0 text-slate-400" />
              <span>
                <strong className="text-slate-700">只讓管理員看得到</strong>
                （需先登入團員帳號才能使用，以便您日後查看留言與回覆）
              </span>
            </div>
            <button
              type="button"
              onClick={onOpenMemberLogin}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" />
              團員登入
            </button>
          </div>
        )}

        {/* 3. 留言內容 */}
        <div>
          <label className="block text-xs font-semibold text-slate-700">留言內容 *</label>
          <textarea
            rows={3}
            required
            maxLength={1000}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              adminOnly
                ? '輸入想悄悄告訴管理員的話（其他球友看不到）...'
                : '輸入想跟大家分享或討論的內容...'
            }
            className="mt-1 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs text-slate-500">
            {adminOnly ? (
              <span className="inline-flex items-center gap-1 font-semibold text-amber-700">
                <Lock className="h-3.5 w-3.5" />
                此留言僅管理員可見
              </span>
            ) : (
              <span>此留言將公開顯示於留言板</span>
            )}
            {isAnonymous && ' ・ 顯示為「匿名球友」'}
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white shadow-xs hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-4 w-4" />
            送出留言
          </button>
        </div>
      </form>

      {/* Filter Bar for Admin (or logged-in member with private messages) */}
      {(isAdmin || privateCount > 0) && (
        <div className="flex flex-wrap gap-2">
          {[
            { key: 'all', label: `全部留言 (${messages.length})` },
            { key: 'public', label: `公開留言 (${messages.length - privateCount})` },
            { key: 'private', label: `僅管理員可見 (${privateCount})` },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setFilter(tab.key as typeof filter)}
              className={`rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                filter === tab.key
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-emerald-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      )}

      {/* Messages Feed */}
      <div className="space-y-3">
        {filteredMessages.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-sm text-slate-500">
            目前還沒有留言，歡迎成為第一個留言的球友！
          </div>
        ) : (
          filteredMessages.map((msg) => {
            const isOwner = Boolean(currentMember && msg.memberId === currentMember.id);
            const canDelete = isAdmin || isOwner;
            return (
              <div
                key={msg.id}
                className={`rounded-2xl border p-4 shadow-xs sm:p-5 ${
                  msg.adminOnly
                    ? 'border-amber-200 bg-amber-50/40'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                      {msg.isAnonymous ? (
                        <UserX className="h-4 w-4 text-slate-500" />
                      ) : (
                        <User className="h-4 w-4 text-emerald-600" />
                      )}
                      {msg.authorName}
                    </span>
                    {msg.isAnonymous && (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                        匿名
                      </span>
                    )}
                    {msg.adminOnly && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        <Lock className="h-3 w-3" />
                        僅管理員可見
                      </span>
                    )}
                    <span className="text-xs text-slate-400">
                      {formatTimestamp(msg.createdAt)}
                    </span>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingId(replyingId === msg.id ? null : msg.id);
                          setReplyDraft(msg.adminReply || '');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
                      >
                        <Reply className="h-3.5 w-3.5" />
                        回覆
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleDelete(msg)}
                        title="刪除留言"
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 hover:bg-rose-100 cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        刪除
                      </button>
                    )}
                  </div>
                </div>

                <p className="mt-2.5 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-800">
                  {msg.content}
                </p>

                {/* Admin Reply Display */}
                {msg.adminReply && replyingId !== msg.id && (
                  <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 text-xs text-emerald-950">
                    <div className="flex items-center gap-1.5 font-bold text-emerald-800">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      管理者回覆
                      {msg.repliedAt && (
                        <span className="font-normal text-emerald-700/70">
                          ・ {formatTimestamp(msg.repliedAt)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 whitespace-pre-wrap">{msg.adminReply}</p>
                  </div>
                )}

                {/* Admin Reply Editor */}
                {isAdmin && replyingId === msg.id && (
                  <div className="mt-3 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <textarea
                      rows={2}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="輸入管理者回覆（留空儲存可清除回覆）"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-emerald-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 cursor-pointer"
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleSaveReply(msg.id)}
                        className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                      >
                        儲存回覆
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
