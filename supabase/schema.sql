-- 在 Supabase Dashboard -> SQL Editor 貼上並執行此指令即可建立資料表

create table if not exists public.club_store (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- 開啟 RLS（列層級安全性），禁止前端匿名直接讀寫，僅允許後端使用 service_role key 存取
alter table public.club_store enable row level security;
