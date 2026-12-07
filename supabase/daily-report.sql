-- Daily Telegram report: every night at 10:00 PM IST, sends each linked user
-- a summary of that day's food diary (calories, macros, exercise, water, meals).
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

-- The report text for one user and one day, or null if the user has no synced data.
-- Goal maths mirrors diary.js goals() and maintenance (Harris-Benedict).
create or replace function public.daily_report_text(p_user uuid, p_day date) returns text
language plpgsql stable set search_path = public as $$
declare
  st record;
  d text := to_char(p_day, 'YYYY-MM-DD');
  g jsonb; m jsonb;
  w numeric; h numeric; a numeric; tdee numeric;
  cal numeric; g_carbs numeric; g_fat numeric; g_protein numeric;
  t record; burned numeric; water numeric; note text; left_kcal numeric;
  meal record; item record;
  out text;
begin
  select fitness, diary into st from app_state where user_id = p_user;
  if not found then return null; end if;

  -- goals
  g := coalesce(st.diary -> 'goals', '{}'::jsonb);
  m := st.diary -> '_maintenance';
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
  g_carbs   := cal * coalesce(report_num(g -> 'carbs'), 50) / 100 / 4;
  g_fat     := cal * coalesce(report_num(g -> 'fat'), 30) / 100 / 9;
  g_protein := cal * coalesce(report_num(g -> 'protein'), 20) / 100 / 4;
  if g ->> 'macroMode' = 'grams' and jsonb_typeof(g -> 'grams') = 'object' then
    g_carbs   := coalesce(report_num(g -> 'grams' -> 'carbs'), 0);
    g_fat     := coalesce(report_num(g -> 'grams' -> 'fat'), 0);
    g_protein := coalesce(report_num(g -> 'grams' -> 'protein'), 0);
  end if;

  -- totals for the day
  select coalesce(sum(report_num(f -> 'calories')), 0) as calories,
         coalesce(sum(report_num(f -> 'protein')), 0)  as protein,
         coalesce(sum(report_num(f -> 'carbs')), 0)    as carbs,
         coalesce(sum(report_num(f -> 'fat')), 0)      as fat,
         count(*) as n
    into t
    from jsonb_array_elements(case when jsonb_typeof(st.fitness -> 'foods') = 'array' then st.fitness -> 'foods' else '[]' end) f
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
      from jsonb_array_elements(case when jsonb_typeof(st.fitness -> 'foods') = 'array' then st.fitness -> 'foods' else '[]' end) f
     where f ->> 'date' = d
     group by 1 order by 3, 1
  loop
    out := out || E'\n' || case meal.name when 'Breakfast' then '🍳 ' when 'Lunch' then '🍛 ' when 'Dinner' then '🍽 ' when 'Snack' then '🍪 ' else '• ' end
               || case meal.name when 'Snack' then 'Snacks' else meal.name end
               || ' · ' || report_fmt(meal.kcal) || E' kcal\n';
    for item in
      select f ->> 'name' as name, report_num(f -> 'calories') as kcal
        from jsonb_array_elements(st.fitness -> 'foods') f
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

-- Not callable from the app (functions in public are exposed over the API by default).
revoke execute on function public.report_num(jsonb), public.report_fmt(numeric),
  public.daily_report_text(uuid, date), public.send_daily_reports(date) from public, anon, authenticated;

-- 10:00 PM IST = 16:30 UTC, every day.
select cron.schedule('daily-telegram-report', '30 16 * * *', $$select public.send_daily_reports()$$);
