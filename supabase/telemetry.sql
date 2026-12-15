-- Pitstop — telemetria anonima: coda di eventi ed errori per il bot Telegram "Pitstop-Track".
-- Da eseguire in Supabase: Dashboard → SQL Editor → New query → incolla → Run.
-- ADDITIVO e rieseguibile: crea solo la tabella pitstop_events e le funzioni pitstop_*; può stare nello stesso
-- progetto di altre app (es. accanto ad app_events) senza toccare nulla di esistente.
--
-- Flusso: app (web/iPhone/Android) → INSERT in pitstop_events (solo inserimento, mai lettura) → il bot, con la chiave
-- segreta, legge le righe non consegnate, le invia su Telegram e le marca come consegnate.
-- Nessun dato personale: Pitstop non ha account; device_id è un identificativo casuale dell'installazione.

create table if not exists public.pitstop_events (
  id           bigserial primary key,
  created_at   timestamptz not null default now(),
  client_at    timestamptz,
  kind         text not null check (kind in ('event', 'error')),
  name         text not null check (name ~ '^[a-z0-9_]{1,60}$'),
  platform     text not null default 'web' check (platform in ('android', 'ios-app', 'ios-safari', 'web')),
  app_version  text not null default '' check (char_length(app_version) <= 20),
  user_label   text check (char_length(user_label) <= 60),
  device_id    text check (char_length(device_id) <= 40),
  detail       jsonb not null default '{}'::jsonb
               check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) < 4000),
  delivered_at timestamptz,
  resolved_at  timestamptz
);

create index if not exists pitstop_events_pending_idx on public.pitstop_events (id) where delivered_at is null;
create index if not exists pitstop_events_created_idx on public.pitstop_events (created_at);
create index if not exists pitstop_events_device_idx  on public.pitstop_events (device_id, created_at);

create or replace function public.pitstop_before_insert()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.created_at := now(); new.delivered_at := null; new.resolved_at := null; new.user_label := null;
  if new.client_at is null or new.client_at > now() + interval '5 minutes' or new.client_at < now() - interval '30 days' then
    new.client_at := now();
  end if;
  -- limiti anti-abuso: righe oltre soglia scartate in silenzio
  if new.device_id is not null and (select count(*) from public.pitstop_events e
       where e.device_id = new.device_id and e.created_at > now() - interval '1 minute') >= 60 then return null; end if;
  if (select count(*) from public.pitstop_events e where e.created_at > now() - interval '1 minute') >= 600 then return null; end if;
  return new;
end; $$;

drop trigger if exists pitstop_events_before_insert on public.pitstop_events;
create trigger pitstop_events_before_insert before insert on public.pitstop_events
  for each row execute function public.pitstop_before_insert();

alter table public.pitstop_events enable row level security;
drop policy if exists pitstop_events_insert on public.pitstop_events;
create policy pitstop_events_insert on public.pitstop_events for insert to anon, authenticated with check (true);

revoke all on public.pitstop_events from anon, authenticated;
grant insert (client_at, kind, name, platform, app_version, device_id, detail) on public.pitstop_events to anon, authenticated;
revoke all on sequence public.pitstop_events_id_seq from public, anon, authenticated;
grant usage on sequence public.pitstop_events_id_seq to anon, authenticated;
grant all on public.pitstop_events to service_role;
grant all on sequence public.pitstop_events_id_seq to service_role;

create or replace function public.pitstop_purge(p_days integer default 90)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from public.pitstop_events where delivered_at is not null
    and created_at < now() - make_interval(days => greatest(p_days, 7)) and (kind = 'event' or resolved_at is not null);
  get diagnostics n = row_count; return n;
end; $$;
revoke all on function public.pitstop_purge(integer) from public, anon, authenticated;
revoke all on function public.pitstop_before_insert() from public, anon, authenticated;
grant execute on function public.pitstop_purge(integer) to service_role;
