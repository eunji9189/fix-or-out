-- 존재하지 않는 직급이 기록되어 TOP 10 자리를 차지하지 않도록 제한한다
alter table public.hall_of_fame
  add constraint hall_of_fame_rank_check
  check (rank in ('RESEARCHER','SENIOR','PRINCIPAL','PART_LEAD','TEAM_LEAD','DIRECTOR','LAB_HEAD','DIVISION_HEAD'));
