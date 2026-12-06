-- Cloud backup of the app's browser data, one row per signed-in user.
-- fitness = localStorage 'form-fitness-v1' (exercises + food entries)
-- diary   = localStorage 'form-diary-v1'   (water, notes, exercise burned, My Foods, goals)
-- Run once in Supabase: SQL Editor -> New query -> paste -> Run.

create table if not exists public.app_state (
  user_id    uuid primary key references auth.users (id) on delete cascade default auth.uid(),
  fitness    jsonb not null default '{}'::jsonb,
  diary      jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.app_state enable row level security;

-- Each user can only see and change their own row.
drop policy if exists "own row select" on public.app_state;
drop policy if exists "own row insert" on public.app_state;
drop policy if exists "own row update" on public.app_state;
create policy "own row select" on public.app_state for select to authenticated using (user_id = auth.uid());
create policy "own row insert" on public.app_state for insert to authenticated with check (user_id = auth.uid());
create policy "own row update" on public.app_state for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

revoke all on public.app_state from anon;
grant select, insert, update on public.app_state to authenticated;
