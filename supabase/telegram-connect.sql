-- "Connect Telegram" for any signed-in user, no server needed.
-- The app asks telegram_link_code() for a one-time code and opens t.me/<bot>?start=<code>.
-- Every 20 seconds pg_cron runs telegram_poll(), which reads the bot's new messages
-- (getUpdates via pg_net) and links "/start <code>" to that user in telegram_reports.
-- "/stop" in the bot unlinks that chat.
-- Once linked, any other message logs food: "2 roti, dal" (matched against My Foods and foods
-- logged before), "450 poha" or "poha 450 kcal" (calories only), "lunch: ..." to pick the meal.
-- Entries wait in telegram_inbox until the app picks them up (telegram_inbox_take).
-- Also: /today (today's report), /week (last 7 days), /undo (remove the last food sent), /help.
--
-- Needs daily-report.sql to have been run first (telegram_reports, telegram_inbox, report helpers, vault token).
-- Setup, once: SQL Editor -> New query -> paste this file -> Run.

-- One-time codes, valid for 1 hour.
create table if not exists public.telegram_link_codes (
  code       text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.telegram_link_codes enable row level security;
revoke all on public.telegram_link_codes from anon, authenticated;

-- Where reading the bot's messages got to.
create table if not exists public.telegram_poll_state (
  id           int primary key default 1 check (id = 1),
  next_offset  bigint not null default 0,
  request_id   bigint,
  requested_at timestamptz
);
insert into public.telegram_poll_state (id) values (1) on conflict do nothing;
alter table public.telegram_poll_state enable row level security;
revoke all on public.telegram_poll_state from anon, authenticated;

-- ---------- called by the app (signed-in users only) ----------

create or replace function public.telegram_status() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from telegram_reports where user_id = auth.uid())
$$;

create or replace function public.telegram_link_code() returns text
language plpgsql security definer set search_path = public as $$
declare c text;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  delete from telegram_link_codes where user_id = auth.uid() or created_at < now() - interval '1 hour';
  c := replace(gen_random_uuid()::text, '-', '');
  insert into telegram_link_codes (code, user_id) values (c, auth.uid());
  return c;
end
$$;

create or replace function public.telegram_disconnect() returns void
language sql security definer set search_path = public as $$
  delete from telegram_reports where user_id = auth.uid();
$$;

-- The app takes the foods sent to the bot (and the inbox forgets them).
create or replace function public.telegram_inbox_take() returns jsonb
language sql security definer set search_path = public as $$
  with gone as (delete from telegram_inbox where user_id = auth.uid() returning entry, created_at)
  select coalesce(jsonb_agg(entry order by created_at), '[]'::jsonb) from gone
$$;

revoke execute on function public.telegram_status(), public.telegram_link_code(), public.telegram_disconnect(), public.telegram_inbox_take() from public, anon;
grant execute on function public.telegram_status(), public.telegram_link_code(), public.telegram_disconnect(), public.telegram_inbox_take() to authenticated;

-- ---------- bot side (cron only) ----------

create or replace function public.telegram_send(p_token text, p_chat text, p_text text) returns void
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://api.telegram.org/bot' || p_token || '/sendMessage',
    body := jsonb_build_object('chat_id', p_chat, 'text', p_text),
    headers := '{"Content-Type": "application/json"}'::jsonb);
$$;

-- Turn a chat message into diary entries (in telegram_inbox) and return the bot's reply.
create or replace function public.telegram_add_food(p_user uuid, p_text text) returns text
language plpgsql security definer set search_path = public as $$
declare
  now_ist timestamp := now() at time zone 'Asia/Kolkata';
  d text := to_char(now_ist, 'YYYY-MM-DD');
  t text := lower(trim(regexp_replace(p_text, '\s+', ' ', 'g')));
  meal text; part text; m text[]; qty numeric; q text; kcal numeric;
  st record; gl record; food jsonb; base jsonb; entry jsonb;
  added text := ''; unknown text[] := '{}'; total numeric; n int := 0;
begin
  select fitness, diary into st from app_state where user_id = p_user;
  m := regexp_match(t, '^(breakfast|lunch|dinner|snacks?|nashta|khana)\s*[:\-]?\s*(.*)$');
  if m is not null then
    meal := case m[1] when 'breakfast' then 'Breakfast' when 'nashta' then 'Breakfast' when 'lunch' then 'Lunch' when 'dinner' then 'Dinner' when 'khana' then 'Dinner' else 'Snack' end;
    t := m[2];
  else
    meal := case when extract(hour from now_ist) < 11 then 'Breakfast' when extract(hour from now_ist) < 16 then 'Lunch'
                 when extract(hour from now_ist) < 19 then 'Snack' else 'Dinner' end;
  end if;

  foreach part in array regexp_split_to_array(t, '\s*(,|\+|;|\n|\sand\s|\saur\s)\s*') loop
    part := trim(part);
    continue when part = '';
    food := null; kcal := null; qty := 1;
    -- "450 kcal poha" / "poha 450 kcal" / "450 cal"
    m := regexp_match(part, '^(\d+(?:\.\d+)?)\s*(?:kcal|cal|calories)\s*(.*)$');
    if m is null then m := regexp_match(part, '^(.*?)\s*(\d+(?:\.\d+)?)\s*(?:kcal|cal|calories)$'); if m is not null then m := array[m[2], m[1]]; end if; end if;
    if m is not null then
      kcal := m[1]::numeric; q := nullif(trim(m[2]), '');
    else
      m := regexp_match(part, '^(\d+(?:\.\d+)?)?\s*(?:x\s*)?(.+)$');
      qty := coalesce(m[1]::numeric, 1); q := trim(m[2]);
      if m[1] is not null and qty >= 20 then kcal := qty; qty := 1; end if; -- "450 poha": calories, not 450 servings
    end if;
    if kcal is null then
      -- My Foods first, then foods logged before (newest first): exact name, then partial match.
      select f into food from (
        select f, 0 as src, ord0 as ord from jsonb_array_elements(case when jsonb_typeof(st.diary -> 'myFoods') = 'array' then st.diary -> 'myFoods' else '[]' end) with ordinality as x(f, ord0)
        union all
        select f, 1, -ord0 from jsonb_array_elements(case when jsonb_typeof(st.fitness -> 'foods') = 'array' then st.fitness -> 'foods' else '[]' end) with ordinality as x(f, ord0)
         where not coalesce((f ->> 'quick')::boolean, false)
      ) c
      where lower(f ->> 'name') = q or lower(f ->> 'name') like '%' || q || '%' or (length(f ->> 'name') > 2 and q like '%' || lower(f ->> 'name') || '%')
      order by (lower(f ->> 'name') = q) desc, src, ord limit 1;
    end if;

    if food is not null then
      base := coalesce(food -> 'base', jsonb_build_object(
        'calories', coalesce(report_num(food -> 'calories'), 0) / coalesce(nullif(report_num(food -> 'servings'), 0), 1),
        'carbs',    coalesce(report_num(food -> 'carbs'), 0)    / coalesce(nullif(report_num(food -> 'servings'), 0), 1),
        'fat',      coalesce(report_num(food -> 'fat'), 0)      / coalesce(nullif(report_num(food -> 'servings'), 0), 1),
        'protein',  coalesce(report_num(food -> 'protein'), 0)  / coalesce(nullif(report_num(food -> 'servings'), 0), 1)));
      entry := jsonb_build_object('id', gen_random_uuid(), 'date', d, 'meal', meal, 'name', food ->> 'name',
        'serving', coalesce(food ->> 'serving', '1 serving'), 'servings', qty, 'base', base, 'source', 'telegram',
        'calories', round(coalesce(report_num(base -> 'calories'), 0) * qty, 1), 'carbs', round(coalesce(report_num(base -> 'carbs'), 0) * qty, 1),
        'fat', round(coalesce(report_num(base -> 'fat'), 0) * qty, 1), 'protein', round(coalesce(report_num(base -> 'protein'), 0) * qty, 1));
      added := added || E'\n• ' || case when qty <> 1 then rtrim(rtrim(round(qty, 2)::text, '0'), '.') || ' × ' else '' end || (food ->> 'name')
        || ' · ' || report_fmt(report_num(entry -> 'calories')) || ' kcal';
    elsif kcal is not null then
      entry := jsonb_build_object('id', gen_random_uuid(), 'date', d, 'meal', meal, 'name', coalesce(initcap(q), 'Quick add'),
        'serving', 'Quick add', 'servings', 1, 'quick', true, 'source', 'telegram',
        'base', jsonb_build_object('calories', kcal, 'carbs', 0, 'fat', 0, 'protein', 0), 'calories', kcal, 'carbs', 0, 'fat', 0, 'protein', 0);
      added := added || E'\n• ' || coalesce(initcap(q), 'Quick add') || ' · ' || report_fmt(kcal) || ' kcal';
    else
      unknown := unknown || part; continue;
    end if;
    insert into telegram_inbox (user_id, entry) values (p_user, entry);
    n := n + 1;
  end loop;

  if n = 0 and cardinality(unknown) = 0 then return 'Send what you ate, e.g. "2 roti, dal" or "450 poha". /help for more.'; end if;
  select coalesce(sum(report_num(f -> 'calories')), 0) into total from jsonb_array_elements(report_foods(p_user)) f where f ->> 'date' = d;
  if st.diary is not null then select * into gl from report_goals(st.diary); end if;
  return case when n > 0 then '✅ Added to ' || case meal when 'Snack' then 'Snacks' else meal end || ':' || added
              || E'\n\n🔥 Today: ' || report_fmt(total) || coalesce(' / ' || report_fmt(gl.cal), '') || ' kcal' else '' end
      || case when cardinality(unknown) > 0 then case when n > 0 then E'\n\n' else '' end
              || '❓ Not found: ' || array_to_string(unknown, ', ')
              || E'\nSend it with calories (e.g. "' || unknown[1] || E' 300 kcal") or add it once in the app (Create food → Save to My Foods).' else '' end;
end
$$;

create or replace function public.telegram_poll() returns void
language plpgsql security definer set search_path = public, extensions as $$
declare
  token text; st record; res record; upd jsonb; txt text; chat text; uid uuid;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name = 'telegram_bot_token' limit 1;
  if token is null then return; end if;
  select * into st from telegram_poll_state where id = 1 for update;

  -- 1. Handle the answer to the last getUpdates call.
  if st.request_id is not null then
    select status_code, content into res from net._http_response where id = st.request_id;
    if not found then
      if st.requested_at > now() - interval '2 minutes' then return; end if; -- still waiting
    elsif res.status_code = 200 then
      for upd in select * from jsonb_array_elements(coalesce(res.content::jsonb -> 'result', '[]'::jsonb)) loop
        st.next_offset := greatest(st.next_offset, (upd ->> 'update_id')::bigint + 1);
        txt  := trim(coalesce(upd -> 'message' ->> 'text', ''));
        chat := upd -> 'message' -> 'chat' ->> 'id';
        continue when chat is null;

        if txt ~ '^/start\s+\S+' then
          uid := null;
          delete from telegram_link_codes
           where code = substring(txt from '^/start\s+(\S+)') and created_at > now() - interval '1 hour'
           returning user_id into uid;
          if uid is null then
            perform telegram_send(token, chat, 'This link has expired. Open the website, tap ☁ and then "Connect Telegram" again.');
          else
            insert into telegram_reports (user_id, chat_id) values (uid, chat)
              on conflict (user_id) do update set chat_id = excluded.chat_id;
            perform telegram_send(token, chat, E'✅ Connected!\nYou will get your food diary report here every night at 10 PM.\nSend /stop to turn it off.');
          end if;
        elsif txt ~ '^/start' then
          perform telegram_send(token, chat, 'Hi! To get your daily food report, open the website, tap ☁ and then "Connect Telegram".');
        elsif txt ~ '^/stop' then
          delete from telegram_reports where chat_id = chat;
          perform telegram_send(token, chat, 'Daily reports turned off. Tap "Connect Telegram" on the website to turn them back on.');
        else
          uid := null;
          select user_id into uid from telegram_reports where chat_id = chat limit 1;
          if uid is null then
            perform telegram_send(token, chat, 'This chat is not connected yet. Open the website, tap ☁ and then "Connect Telegram".');
          elsif txt ~* '^/(help|commands)' then
            perform telegram_send(token, chat, E'Send what you ate and I will add it to your diary:\n• "2 roti, dal" (foods you have logged before or saved in My Foods)\n• "450 poha" or "poha 450 kcal" (calories only)\n• "lunch: rice, rajma" to choose the meal\n\n/today — today so far\n/week — last 7 days\n/undo — remove the last food you sent\n/stop — turn off reports');
          elsif txt ~* '^/today' then
            perform telegram_send(token, chat, coalesce(daily_report_text(uid, (now() at time zone 'Asia/Kolkata')::date), 'No synced data yet. Open the app once while signed in.'));
          elsif txt ~* '^/week' then
            perform telegram_send(token, chat, coalesce(weekly_report_text(uid, (now() at time zone 'Asia/Kolkata')::date), 'No synced data yet. Open the app once while signed in.'));
          elsif txt ~* '^/undo' then
            with last as (delete from telegram_inbox where id = (select id from telegram_inbox where user_id = uid order by created_at desc limit 1) returning entry)
            select entry ->> 'name' into txt from last;
            perform telegram_send(token, chat, case when txt is null then 'Nothing to undo. (Foods already synced to the app can be deleted there.)' else '↩️ Removed ' || txt end);
          elsif txt ~ '^/' then
            perform telegram_send(token, chat, 'Unknown command. Send /help to see what I can do.');
          elsif txt <> '' then
            perform telegram_send(token, chat, left(telegram_add_food(uid, txt), 4000));
          end if;
        end if;
      end loop;
    end if;
  end if;

  -- 2. Ask for anything newer.
  update telegram_poll_state set
    next_offset  = st.next_offset,
    request_id   = net.http_get(
                     url := 'https://api.telegram.org/bot' || token || '/getUpdates',
                     params := jsonb_build_object('offset', st.next_offset::text, 'timeout', '0', 'allowed_updates', '["message"]')),
    requested_at = now()
  where id = 1;
end
$$;

revoke execute on function public.telegram_send(text, text, text), public.telegram_poll(), public.telegram_add_food(uuid, text) from public, anon, authenticated;

-- Check the bot every 20 seconds; keep cron's own log small.
select cron.schedule('telegram-poll', '20 seconds', $$select public.telegram_poll()$$);
select cron.schedule('cron-log-cleanup', '0 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '2 days'$$);
