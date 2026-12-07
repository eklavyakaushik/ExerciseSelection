-- "Connect Telegram" for any signed-in user, no server needed.
-- The app asks telegram_link_code() for a one-time code and opens t.me/<bot>?start=<code>.
-- Every 20 seconds pg_cron runs telegram_poll(), which reads the bot's new messages
-- (getUpdates via pg_net) and links "/start <code>" to that user in telegram_reports.
-- "/stop" in the bot unlinks that chat.
--
-- Needs daily-report.sql to have been run first (telegram_reports, vault token).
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

revoke execute on function public.telegram_status(), public.telegram_link_code(), public.telegram_disconnect() from public, anon;
grant execute on function public.telegram_status(), public.telegram_link_code(), public.telegram_disconnect() to authenticated;

-- ---------- bot side (cron only) ----------

create or replace function public.telegram_send(p_token text, p_chat text, p_text text) returns void
language sql security definer set search_path = public, extensions as $$
  select net.http_post(
    url := 'https://api.telegram.org/bot' || p_token || '/sendMessage',
    body := jsonb_build_object('chat_id', p_chat, 'text', p_text),
    headers := '{"Content-Type": "application/json"}'::jsonb);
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

revoke execute on function public.telegram_send(text, text, text), public.telegram_poll() from public, anon, authenticated;

-- Check the bot every 20 seconds; keep cron's own log small.
select cron.schedule('telegram-poll', '20 seconds', $$select public.telegram_poll()$$);
select cron.schedule('cron-log-cleanup', '0 3 * * *', $$delete from cron.job_run_details where end_time < now() - interval '2 days'$$);
