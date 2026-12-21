-- =====================================================================
-- GEO Trend Radar - 계정 시스템 (profiles) + 요청 게시판 인증화
-- 이 레포에는 마이그레이션 툴/CI가 없음 - Supabase SQL Editor에서 수동 실행.
-- (docs/REFERENCE.md의 기존 스키마/RLS 문서화 방식을 그대로 따름)
-- =====================================================================

-- 1. profiles 테이블 - auth.users 1:1
create table if not exists profiles (
  id           uuid primary key references auth.users(id) on delete cascade,
  email        text not null,
  display_name text,
  status       text not null default 'pending'
               check (status in ('pending', 'approved', 'rejected')),
  role         text not null default 'user'
               check (role in ('user', 'admin')),
  created_at   timestamptz not null default now()
);

-- 2. 가입 시 자동으로 pending 프로필 생성
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (new.id, new.email, new.raw_user_meta_data->>'display_name')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- 3. RLS 재귀 방지용 security definer 헬퍼 함수.
-- "admin은 모든 행 수정 가능" 정책이 profiles를 다시 조회하면서 같은 정책을
-- 재귀 호출하는 문제를 막기 위해, 이 함수는 RLS를 우회해서 조회한다.
create or replace function is_admin()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from profiles where id = auth.uid() and role = 'admin' and status = 'approved'
  );
$$;

create or replace function is_approved()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from profiles where id = auth.uid() and status = 'approved');
$$;

-- 4. profiles RLS
alter table profiles enable row level security;

drop policy if exists "profiles_select_own_or_admin" on profiles;
create policy "profiles_select_own_or_admin" on profiles
  for select using (id = auth.uid() or is_admin());

drop policy if exists "profiles_update_admin" on profiles;
create policy "profiles_update_admin" on profiles
  for update using (is_admin()) with check (true);
-- 주의: 본인 프로필 self-update 정책은 넣지 않음 (self-service 프로필 수정
-- UI가 범위 밖이라, role/status 컬럼까지 본인이 바꿀 수 있는 구멍을 만들
-- 이유가 없음). 나중에 "표시 이름 변경" 같은 기능을 추가하면 컬럼 단위
-- 제한(트리거 등)을 같이 고려할 것.

-- 5. requests 테이블 - 소유자 컬럼 추가 + RLS 교체
alter table requests add column if not exists author_id uuid references auth.users(id);

drop policy if exists "requests_select_anon" on requests;
drop policy if exists "requests_insert_anon" on requests;
drop policy if exists "requests_update_anon" on requests;
drop policy if exists "requests_delete_anon" on requests;

create policy "requests_select_approved" on requests
  for select using (is_approved());

create policy "requests_insert_approved_own" on requests
  for insert with check (is_approved() and author_id = auth.uid());

create policy "requests_update_own_or_admin" on requests
  for update using (is_approved() and (author_id = auth.uid() or is_admin()))
  with check (is_approved() and (author_id = auth.uid() or is_admin()));

create policy "requests_delete_own_or_admin" on requests
  for delete using (is_approved() and (author_id = auth.uid() or is_admin()));

-- =====================================================================
-- 이 스크립트 실행 후 수동으로 할 일 (README/REFERENCE.md 참고):
-- 1. Supabase 대시보드 -> Authentication -> Providers -> Email -> "Confirm email" 끄기
-- 2. /signup으로 본인 계정 가입
-- 3. 아래 SQL로 첫 관리자 지정 (이메일 교체):
--    update profiles set role = 'admin', status = 'approved' where email = '본인이메일';
-- =====================================================================
