create table public.player_stats (
  user_id uuid primary key references auth.users(id) on delete cascade,
  stats jsonb not null default '{}'::jsonb,
  version integer not null default 1,
  updated_at timestamptz not null default now(),
  constraint stats_is_small_object check (jsonb_typeof(stats) = 'object' and length(stats::text) < 100000)
);
alter table public.player_stats enable row level security;
revoke all on public.player_stats from anon, authenticated;
grant select, insert, update on public.player_stats to authenticated;
grant all on public.player_stats to service_role;
create policy "read own stats" on public.player_stats for select to authenticated using ((select auth.uid()) = user_id);
create policy "add own stats" on public.player_stats for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "change own stats" on public.player_stats for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Slows down mass sign-ups. Holds a salted hash of the address for an hour, never the address itself.
create table public.signup_log (
  id bigint generated always as identity primary key,
  who text not null,
  at timestamptz not null default now()
);
create index signup_log_who_at on public.signup_log (who, at);
alter table public.signup_log enable row level security;
revoke all on public.signup_log from anon, authenticated;
grant all on public.signup_log to service_role;
