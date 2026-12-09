-- Daily Telegram report: every night at 10:00 PM IST, sends each linked user
-- a summary of that day's food diary (calories, macros, exercise, water, meals).
-- Weekly report: every Sunday at 9:00 PM IST, a summary of the last 7 days.
-- Runs entirely inside Supabase (pg_cron + pg_net), no server needed.
--
-- Setup, once, in Supabase: SQL Editor -> New query -> paste this file -> Run.
-- Then, in a new query (keep the token out of this file and out of git):
--   select vault.create_secret('<BOT_TOKEN>', 'telegram_bot_token');
--   insert into public.telegram_reports (user_id, chat_id)
--     select id, '<CHAT_ID>' from auth.users where email = '<YOUR_EMAIL>';
-- Test right away:  select public.send_daily_reports();

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Who gets a report, and where.
create table if not exists public.telegram_reports (
  user_id uuid primary key references auth.users (id) on delete cascade,
  chat_id text not null
);
alter table public.telegram_reports enable row level security; -- no policies: not reachable from the app
revoke all on public.telegram_reports from anon, authenticated;

-- jsonb value -> number, or null when it is missing or not a number (the app stores some as strings).
create or replace function public.report_num(v jsonb) returns numeric
language sql immutable set search_path = '' as $$
  select case
    when jsonb_typeof(v) = 'number' then (v #>> '{}')::numeric
    when jsonb_typeof(v) = 'string' and trim(v #>> '{}') ~ '^-?\d+(\.\d+)?$' then trim(v #>> '{}')::numeric
  end
$$;

create or replace function public.report_fmt(n numeric) returns text
language sql immutable set search_path = '' as $$
  select to_char(round(coalesce(n, 0)), 'FM9,999,990')
$$;

-- Foods sent to the Telegram bot wait here until the app picks them up (telegram_inbox_take in telegram-connect.sql).
create table if not exists public.telegram_inbox (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  entry      jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists telegram_inbox_user on public.telegram_inbox (user_id, created_at);
alter table public.telegram_inbox enable row level security;
revoke all on public.telegram_inbox from anon, authenticated;

-- All food entries of a user: synced ones plus any still waiting in the inbox.
create or replace function public.report_foods(p_user uuid) returns jsonb
language sql stable set search_path = public as $$
  select coalesce((select case when jsonb_typeof(fitness -> 'foods') = 'array' then fitness -> 'foods' end from app_state where user_id = p_user), '[]'::jsonb)
      || coalesce((select jsonb_agg(entry order by created_at) from telegram_inbox where user_id = p_user), '[]'::jsonb)
$$;

-- Daily goals from the synced diary. Mirrors diary.js goals() and the maintenance calculator (Harris-Benedict).
create or replace function public.report_goals(p_diary jsonb, out cal numeric, out carbs numeric, out fat numeric, out protein numeric)
language plpgsql immutable set search_path = public as $$
declare g jsonb := coalesce(p_diary -> 'goals', '{}'::jsonb); m jsonb := p_diary -> '_maintenance';
  w numeric; h numeric; a numeric; tdee numeric;
begin
  w := report_num(m -> 'weight'); h := report_num(m -> 'height'); a := report_num(m -> 'age');
  if coalesce(w, 0) > 0 and coalesce(h, 0) > 0 and coalesce(a, 0) > 0 then
    tdee := (case when m ->> 'sex' = 'female'
                  then 447.593 + 9.247 * w + 3.098 * h - 4.33 * a
                  else 88.362 + 13.397 * w + 4.799 * h - 5.677 * a end)
            * coalesce(nullif(report_num(m -> 'activity'), 0), 1.2);
  end if;
  if coalesce((g ->> 'auto')::boolean, true) and tdee is not null then
    cal := tdee + coalesce(report_num(g -> 'weekly'), 0) * 7700 / 7;
  else
    cal := coalesce(nullif(report_num(g -> 'calories'), 0), 2000);
  end if;
  cal := greatest(0, round(cal));
  carbs   := cal * coalesce(report_num(g -> 'carbs'), 50) / 100 / 4;
  fat     := cal * coalesce(report_num(g -> 'fat'), 30) / 100 / 9;
  protein := cal * coalesce(report_num(g -> 'protein'), 20) / 100 / 4;
  if g ->> 'macroMode' = 'grams' and jsonb_typeof(g -> 'grams') = 'object' then
    carbs   := coalesce(report_num(g -> 'grams' -> 'carbs'), 0);
    fat     := coalesce(report_num(g -> 'grams' -> 'fat'), 0);
    protein := coalesce(report_num(g -> 'grams' -> 'protein'), 0);
  end if;
  -- Body-weight mode: protein and fat are g per kg, carbs fill the calories that are left.
  if g ->> 'macroMode' = 'bw' and jsonb_typeof(g -> 'bw') = 'object' then
    w := coalesce(nullif(report_num(g -> 'bw' -> 'weight'), 0), w, 0);
    protein := w * coalesce(report_num(g -> 'bw' -> 'proteinPerKg'), 0);
    fat     := w * coalesce(report_num(g -> 'bw' -> 'fatPerKg'), 0);
    carbs   := greatest(0, (cal - protein * 4 - fat * 9) / 4);
  end if;
end
$$;

-- The report text for one user and one day, or null if the user has no synced data.
-- Goal maths mirrors diary.js goals() and maintenance (Harris-Benedict).
create or replace function public.daily_report_text(p_user uuid, p_day date) returns text
language plpgsql stable set search_path = public as $$
declare
  st record;
  d text := to_char(p_day, 'YYYY-MM-DD');
  foods jsonb;
  cal numeric; g_carbs numeric; g_fat numeric; g_protein numeric;
  t record; burned numeric; water numeric; note text; left_kcal numeric;
  meal record; item record;
  out text;
begin
  select fitness, diary into st from app_state where user_id = p_user;
  if not found then return null; end if;

  foods := report_foods(p_user);
  select r.cal, r.carbs, r.fat, r.protein into cal, g_carbs, g_fat, g_protein from report_goals(st.diary) r;

  -- totals for the day
  select coalesce(sum(report_num(f -> 'calories')), 0) as calories,
         coalesce(sum(report_num(f -> 'protein')), 0)  as protein,
         coalesce(sum(report_num(f -> 'carbs')), 0)    as carbs,
         coalesce(sum(report_num(f -> 'fat')), 0)      as fat,
         count(*) as n
    into t
    from jsonb_array_elements(foods) f
   where f ->> 'date' = d;

  select coalesce(sum(report_num(b -> 'calories')), 0) into burned
    from jsonb_array_elements(case when jsonb_typeof(st.diary -> 'burned') = 'array' then st.diary -> 'burned' else '[]' end) b
   where b ->> 'date' = d;

  water := coalesce(report_num(st.diary -> 'water' -> d), 0);
  note := nullif(trim(st.diary -> 'notes' ->> d), '');
  left_kcal := cal - t.calories + burned;

  out := '📊 Daily report · ' || to_char(p_day, 'FMDy, FMDD Mon YYYY') || E'\n\n';
  if t.n = 0 then
    out := out || E'Nothing logged today.\n';
  else
    out := out
      || '🔥 Calories: ' || report_fmt(t.calories) || ' / ' || report_fmt(cal) || E' kcal\n'
      || case when burned > 0 then '🏃 Exercise: −' || report_fmt(burned) || E' kcal\n' else '' end
      || case when left_kcal >= 0 then '✅ ' || report_fmt(left_kcal) || ' kcal left'
              else '⚠️ ' || report_fmt(-left_kcal) || ' kcal over goal' end || E'\n\n'
      || '🥩 Protein ' || report_fmt(t.protein) || ' / ' || report_fmt(g_protein) || E' g\n'
      || '🍞 Carbs '   || report_fmt(t.carbs)   || ' / ' || report_fmt(g_carbs)   || E' g\n'
      || '🧈 Fat '     || report_fmt(t.fat)     || ' / ' || report_fmt(g_fat)     || E' g\n';
  end if;
  out := out || '💧 Water ' || trim(to_char(water / 1000.0, 'FM990.0')) || E' / 2 L\n';

  -- each meal and its items
  for meal in
    select coalesce(f ->> 'meal', 'Other') as name, sum(report_num(f -> 'calories')) as kcal,
           min(case coalesce(f ->> 'meal', 'Other') when 'Breakfast' then 1 when 'Lunch' then 2 when 'Dinner' then 3 when 'Snack' then 4 else 5 end) as ord
      from jsonb_array_elements(foods) f
     where f ->> 'date' = d
     group by 1 order by 3, 1
  loop
    out := out || E'\n' || case meal.name when 'Breakfast' then '🍳 ' when 'Lunch' then '🍛 ' when 'Dinner' then '🍽 ' when 'Snack' then '🍪 ' else '• ' end
               || case meal.name when 'Snack' then 'Snacks' else meal.name end
               || ' · ' || report_fmt(meal.kcal) || E' kcal\n';
    for item in
      select f ->> 'name' as name, report_num(f -> 'calories') as kcal
        from jsonb_array_elements(foods) f
       where f ->> 'date' = d and coalesce(f ->> 'meal', 'Other') = meal.name
    loop
      out := out || '  • ' || coalesce(item.name, 'Food') || ' · ' || report_fmt(item.kcal) || E'\n';
    end loop;
  end loop;

  if note is not null then
    out := out || E'\n📝 ' || left(note, 500) || E'\n';
  end if;
  return left(out, 4000); -- Telegram allows 4096 characters
end
$$;

-- Sends the report for p_day (default: today in India) to everyone in telegram_reports.
create or replace function public.send_daily_reports(p_day date default (now() at time zone 'Asia/Kolkata')::date) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  r record; token text; msg text; sent integer := 0;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'telegram_bot_token' limit 1;
  if token is null then
    raise exception 'No bot token. Run: select vault.create_secret(''<BOT_TOKEN>'', ''telegram_bot_token'');';
  end if;
  for r in select user_id, chat_id from public.telegram_reports loop
    msg := public.daily_report_text(r.user_id, p_day);
    continue when msg is null;
    perform net.http_post(
      url := 'https://api.telegram.org/bot' || token || '/sendMessage',
      body := jsonb_build_object('chat_id', r.chat_id, 'text', msg),
      headers := '{"Content-Type": "application/json"}'::jsonb);
    sent := sent + 1;
  end loop;
  return sent;
end
$$;

-- Weekly summary for the 7 days ending p_day: averages vs goals, days within budget, best day,
-- exercise, water, workouts and weight change (weights/workouts come from diary._extras).
create or replace function public.weekly_report_text(p_user uuid, p_day date) returns text
language plpgsql stable set search_path = public as $$
declare
  st record; gl record; foods jsonb; x jsonb;
  d0 text := to_char(p_day - 6, 'YYYY-MM-DD'); d1 text := to_char(p_day, 'YYYY-MM-DD');
  days int; avg_cal numeric; avg_pro numeric; within int; best record;
  burned numeric; sessions int; water numeric; n_work int; volume numeric; w_first numeric; w_last numeric;
  out text;
begin
  select fitness, diary into st from app_state where user_id = p_user;
  if not found then return null; end if;
  select * into gl from report_goals(st.diary);
  foods := report_foods(p_user);
  x := coalesce(st.diary -> '_extras', '{}'::jsonb);

  with per_day as (
    select f ->> 'date' as d, sum(coalesce(report_num(f -> 'calories'), 0)) as cal, sum(coalesce(report_num(f -> 'protein'), 0)) as pro
      from jsonb_array_elements(foods) f where f ->> 'date' between d0 and d1 group by 1),
  burn as (
    select b ->> 'date' as d, sum(coalesce(report_num(b -> 'calories'), 0)) as kcal
      from jsonb_array_elements(case when jsonb_typeof(st.diary -> 'burned') = 'array' then st.diary -> 'burned' else '[]' end) b
     where b ->> 'date' between d0 and d1 group by 1)
  select count(*), avg(p.cal), avg(p.pro), count(*) filter (where p.cal <= gl.cal + coalesce(b.kcal, 0))
    into days, avg_cal, avg_pro, within
    from per_day p left join burn b using (d);

  with per_day as (
    select f ->> 'date' as d, sum(coalesce(report_num(f -> 'calories'), 0)) as cal
      from jsonb_array_elements(foods) f where f ->> 'date' between d0 and d1 group by 1)
  select d, cal into best from per_day order by abs(cal - gl.cal) limit 1;

  select coalesce(sum(report_num(b -> 'calories')), 0), count(*) into burned, sessions
    from jsonb_array_elements(case when jsonb_typeof(st.diary -> 'burned') = 'array' then st.diary -> 'burned' else '[]' end) b
   where b ->> 'date' between d0 and d1;

  select coalesce(sum(report_num(v)), 0) into water
    from jsonb_each(case when jsonb_typeof(st.diary -> 'water') = 'object' then st.diary -> 'water' else '{}' end) e(k, v)
   where k between d0 and d1;

  select count(*), coalesce(sum((select sum(coalesce(report_num(s -> 'reps'), 0) * coalesce(report_num(s -> 'kg'), 0))
                                   from jsonb_array_elements(case when jsonb_typeof(w -> 'sets') = 'array' then w -> 'sets' else '[]' end) s)), 0)
    into n_work, volume
    from jsonb_array_elements(case when jsonb_typeof(x -> 'workouts') = 'array' then x -> 'workouts' else '[]' end) w
   where w ->> 'date' between d0 and d1;

  select (array_agg(report_num(w -> 'kg') order by w ->> 'date'))[1], (array_agg(report_num(w -> 'kg') order by w ->> 'date' desc))[1]
    into w_first, w_last
    from jsonb_array_elements(case when jsonb_typeof(x -> 'weights') = 'array' then x -> 'weights' else '[]' end) w
   where w ->> 'date' between to_char(p_day - 7, 'YYYY-MM-DD') and d1;

  out := '📅 Weekly report · ' || to_char(p_day - 6, 'FMDD Mon') || ' – ' || to_char(p_day, 'FMDD Mon YYYY') || E'\n\n';
  if days = 0 then
    out := out || E'Nothing logged this week. A fresh start tomorrow! 💪\n';
  else
    out := out
      || '🗓 Days logged: ' || days || E'/7\n'
      || '🔥 Avg calories: ' || report_fmt(avg_cal) || ' / ' || report_fmt(gl.cal) || E' kcal\n'
      || '✅ Within budget: ' || within || '/' || days || E' days\n'
      || '🥩 Avg protein: ' || report_fmt(avg_pro) || ' / ' || report_fmt(gl.protein) || E' g\n'
      || case when best.d is not null then '⭐ Best day: ' || to_char(best.d::date, 'FMDy, FMDD Mon') || ' (' || report_fmt(best.cal) || E' kcal)\n' else '' end;
  end if;
  out := out || '💧 Avg water: ' || trim(to_char(water / 7 / 1000.0, 'FM990.0')) || E' L/day\n';
  if sessions > 0 then out := out || '🏃 Exercise: ' || sessions || ' session' || case when sessions = 1 then '' else 's' end || ' · ' || report_fmt(burned) || E' kcal\n'; end if;
  if n_work > 0 then out := out || '🏋️ Workouts: ' || n_work || ' exercise' || case when n_work = 1 then '' else 's' end || ' · ' || report_fmt(volume) || E' kg volume\n'; end if;
  if w_last is not null then
    out := out || '⚖️ Weight: ' || trim(to_char(w_last, 'FM990.0')) || ' kg'
      || case when w_first is not null and w_first <> w_last then ' (' || case when w_last > w_first then '+' else '' end || trim(to_char(w_last - w_first, 'FM990.0')) || ' kg this week)' else '' end || E'\n';
  end if;
  return left(out, 4000);
end
$$;

create or replace function public.send_weekly_reports(p_day date default (now() at time zone 'Asia/Kolkata')::date) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare r record; token text; msg text; sent integer := 0;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'telegram_bot_token' limit 1;
  if token is null then raise exception 'No bot token in vault (telegram_bot_token).'; end if;
  for r in select user_id, chat_id from public.telegram_reports loop
    msg := public.weekly_report_text(r.user_id, p_day);
    continue when msg is null;
    perform net.http_post(
      url := 'https://api.telegram.org/bot' || token || '/sendMessage',
      body := jsonb_build_object('chat_id', r.chat_id, 'text', msg),
      headers := '{"Content-Type": "application/json"}'::jsonb);
    sent := sent + 1;
  end loop;
  return sent;
end
$$;

-- Not callable from the app (functions in public are exposed over the API by default).
revoke execute on function public.report_num(jsonb), public.report_fmt(numeric), public.report_foods(uuid), public.report_goals(jsonb),
  public.daily_report_text(uuid, date), public.send_daily_reports(date),
  public.weekly_report_text(uuid, date), public.send_weekly_reports(date) from public, anon, authenticated;

-- 10:00 PM IST = 16:30 UTC, every day.
select cron.schedule('daily-telegram-report', '30 16 * * *', $$select public.send_daily_reports()$$);

-- Sunday 9:00 PM IST = 15:30 UTC: the weekly summary (the daily one still follows at 10 PM).
select cron.schedule('weekly-telegram-report', '30 15 * * 0', $$select public.send_weekly_reports()$$);
