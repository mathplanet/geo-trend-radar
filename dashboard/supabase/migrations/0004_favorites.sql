-- 즐겨찾기 (로그인 사용자가 다이제스트/검색에서 기사에 별표시, 마이페이지에서 모아보기)
create table if not exists favorites (
  user_id    uuid not null references auth.users(id) on delete cascade,
  item_id    bigint not null references items(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, item_id)
);

create index if not exists favorites_user_id_idx on favorites (user_id);

alter table favorites enable row level security;

-- is_approved()는 0001_profiles_and_requests_auth.sql에서 생성된 security definer 헬퍼
drop policy if exists "favorites_select_own" on favorites;
create policy "favorites_select_own" on favorites
  for select using (user_id = auth.uid());

drop policy if exists "favorites_insert_own" on favorites;
create policy "favorites_insert_own" on favorites
  for insert with check (is_approved() and user_id = auth.uid());

drop policy if exists "favorites_delete_own" on favorites;
create policy "favorites_delete_own" on favorites
  for delete using (user_id = auth.uid());
