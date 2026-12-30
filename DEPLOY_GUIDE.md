# CCPK打羽球 — GitHub + Vercel + Supabase 免費上線指南

本專案已設定好 **Supabase 雲端資料庫** 與 **Vercel Serverless API**，完全免費額度即可 24 小時穩定運作，並可直接將網址貼到 LINE 群組讓球友手機使用。

---

## 步驟一：建立 Supabase 免費資料庫（約 2 分鐘）

1. 前往 [https://supabase.com](https://supabase.com) 以 GitHub 帳號登入，點選 **New Project** 建立一個免費專案（Region 可選 `Northeast Asia (Tokyo)` 或 `Southeast Asia (Singapore)`）。
2. 專案建立完成後，點左側選單 **SQL Editor** → **New query**。
3. 複製本專案中 [supabase/schema.sql](supabase/schema.sql) 的內容貼上並按 **Run**：
   ```sql
   create table if not exists public.club_store (
     id text primary key,
     data jsonb not null,
     updated_at timestamptz not null default now()
   );

   alter table public.club_store enable row level security;
   ```
4. 點左側 **Project Settings**（齒輪圖示）→ **API**，記下這兩個值：
   - **Project URL**（格式為 `https://xxxxx.supabase.co`）
   - **service_role** key（點 Reveal 複製，⚠️ 請妥善保管，勿公開於前端或 GitHub）

---

## 步驟二：將程式碼推上 GitHub（約 1 分鐘）

1. 前往 [https://github.com/new](https://github.com/new) 建立一個新的 Repository（可設為 Private 私人）。
2. 在本機專案資料夾執行：
   ```bash
   git init
   git add .
   git commit -m "Initial CCPK badminton club app"
   git branch -M main
   git remote add origin https://github.com/<你的帳號>/<Repo名稱>.git
   git push -u origin main
   ```

---

## 步驟三：連結 Vercel 免費上線（約 2 分鐘）

1. 前往 [https://vercel.com](https://vercel.com) 以 GitHub 帳號登入，點 **Add New... → Project**。
2. 選擇剛剛建立的 GitHub Repository，點 **Import**。
3. 展開 **Environment Variables（環境變數）**，新增以下 3 組變數：

   | Name | Value |
   | :--- | :--- |
   | `SUPABASE_URL` | 步驟一複製的 Project URL |
   | `SUPABASE_SERVICE_ROLE_KEY` | 步驟一複製的 `service_role` secret key |
   | `TOKEN_SECRET` | 隨意輸入一串 32 字元以上的英數字亂碼 |

4. 點選 **Deploy**，等待約 30 秒建置完成即可取得專屬 HTTPS 網址（如 `https://ccpk-badminton.vercel.app`）！

---

## 步驟四：驗證資料庫連線

- 開啟 `https://<你的網址>/api/health`，若看到：
  ```json
  { "ok": true, "storage": "supabase" }
  ```
  即代表已成功連上 Supabase 雲端資料庫！
- 首次進入網站時系統會自動寫入初始設定，建議以管理者登入後於「後台設定」更改管理者密碼。

---

## 本機開發說明

- 在本機若未設定 `.env` 的 `SUPABASE_URL`，系統會自動使用本機 `server/data/club-data.json` 存檔，不影響雲端正式資料。
- 若想本機直接連 Supabase 測試，可複製 `.env.example` 為 `.env` 並填入對應金鑰後啟動 `node --env-file=.env server/index.js`。
