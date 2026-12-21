-- 챗봇 대화 저장 (사용자별 단일 연속 히스토리, 모델 맥락용으로도 재사용됨)
create table if not exists chat_messages (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  role       text not null check (role in ('user', 'assistant')),
  content    text not null,
  sources    jsonb,
  created_at timestamptz not null default now()
);

create index if not exists chat_messages_user_id_created_at_idx
  on chat_messages (user_id, created_at);

alter table chat_messages enable row level security;

-- is_admin()/is_approved()는 0001_profiles_and_requests_auth.sql에서 생성된 security definer 헬퍼
drop policy if exists "chat_messages_select_own_or_admin" on chat_messages;
create policy "chat_messages_select_own_or_admin" on chat_messages
  for select using (user_id = auth.uid() or is_admin());

drop policy if exists "chat_messages_insert_own" on chat_messages;
create policy "chat_messages_insert_own" on chat_messages
  for insert with check (is_approved() and user_id = auth.uid());
