-- Fix or Out: 계정 프로필, 클라우드 세이브, 명예의 전당

-- 공통: 행이 갱신될 때 updated_at을 DB가 직접 올린다 (invoker, 빈 search_path)
create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------- profiles ----------
create table public.profiles (
  id uuid not null references auth.users on delete cascade,
  email text,
  display_name text check (char_length(display_name) <= 20),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (id)
);

revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles to service_role;
alter table public.profiles enable row level security;

create policy "Users can view their own profile"
on public.profiles for select
to authenticated
using ( (select auth.uid()) = id );

create policy "Users can update their own profile"
on public.profiles for update
to authenticated
using ( (select auth.uid()) = id )
with check ( (select auth.uid()) = id );

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 가입 시 프로필 생성: 이메일은 이때 한 번만 복사하고 이후 동기화하지 않는다
create function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  t timestamptz := now();
begin
  insert into public.profiles (id, email, display_name, created_at, updated_at)
  values (new.id, new.email, nullif(left(new.raw_user_meta_data ->> 'display_name', 20), ''), t, t);
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- saves: 계정당 세이브 1개 ----------
create table public.saves (
  user_id uuid not null references auth.users on delete cascade,
  state jsonb not null,
  updated_at timestamptz not null default now(),
  primary key (user_id)
);

revoke all on public.saves from anon, authenticated;
grant select, delete on public.saves to authenticated;
grant insert (user_id, state), update (state) on public.saves to authenticated;
grant select, insert, update, delete on public.saves to service_role;
alter table public.saves enable row level security;

create policy "Users can read their own save"
on public.saves for select
to authenticated
using ( (select auth.uid()) = user_id );

create policy "Users can create their own save"
on public.saves for insert
to authenticated
with check ( (select auth.uid()) = user_id );

create policy "Users can update their own save"
on public.saves for update
to authenticated
using ( (select auth.uid()) = user_id )
with check ( (select auth.uid()) = user_id );

create policy "Users can delete their own save"
on public.saves for delete
to authenticated
using ( (select auth.uid()) = user_id );

create trigger saves_set_updated_at
  before update on public.saves
  for each row execute function public.set_updated_at();

-- ---------- hall_of_fame: 모든 사용자의 회차 기록 (이메일 등 개인정보 없음) ----------
create table public.hall_of_fame (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users on delete cascade,
  name text not null check (char_length(name) between 1 and 20),
  rank text not null,
  rank_idx smallint not null check (rank_idx between 0 and 20),
  day integer not null check (day between 1 and 100000),
  max_rep integer not null check (max_rep between 0 and 100000),
  s_count integer not null check (s_count between 0 and 100000),
  ending boolean not null default false,
  created_at timestamptz not null default now()
);

create index hall_of_fame_top_idx on public.hall_of_fame (ending desc, rank_idx desc, day desc);
create index hall_of_fame_user_id_idx on public.hall_of_fame (user_id);

revoke all on public.hall_of_fame from anon, authenticated;
grant select on public.hall_of_fame to anon, authenticated;
grant insert (name, rank, rank_idx, day, max_rep, s_count, ending, user_id) on public.hall_of_fame to authenticated;
grant select, insert, update, delete on public.hall_of_fame to service_role;
alter table public.hall_of_fame enable row level security;

create policy "Anyone can read the hall of fame"
on public.hall_of_fame for select
to anon, authenticated
using ( true );

create policy "Users can add their own record"
on public.hall_of_fame for insert
to authenticated
with check ( (select auth.uid()) = user_id );
