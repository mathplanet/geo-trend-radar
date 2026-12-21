-- 사용자가 자기 대화 화면만 비우는 기능 (관리자 열람용 원본 행은 보존).
-- chat_cleared_at 이후 메시지만 본인 화면/모델 맥락에 노출한다.
alter table profiles add column if not exists chat_cleared_at timestamptz;

-- profiles는 role/status 같은 민감 컬럼이 있어 본인 update 정책을 열어두지 않는다
-- (0001 마이그레이션 주석 참고). 그 원칙을 깨지 않도록, 이 컬럼 하나만 건드리는
-- security definer 함수로 좁혀서 내준다.
create or replace function reset_my_chat_history()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update profiles set chat_cleared_at = now() where id = auth.uid();
end;
$$;

grant execute on function reset_my_chat_history() to authenticated;
