-- upsert(ON CONFLICT DO UPDATE)는 user_id 컬럼에도 UPDATE 권한이 필요하다.
-- 정책의 with check가 user_id를 본인 값으로만 허용하므로 다른 사용자 행으로 바꿀 수 없다.
grant update (user_id, state) on public.saves to authenticated;
