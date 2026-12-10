-- Who created an AI tour, without storing an IP address or an email.
-- device_id is the same anonymous id track.js stores as page_views.session_id
-- (localStorage tripme_session_id). notrack is true when that browser opted out
-- of page_views with ?notrack=1; the tour row is still written so tests can be filtered.
-- Inserts stay on the tour-ai function (service role). The public API can read the
-- tour, not the creator.

alter table public.tours_generated
  add column if not exists device_id text,
  add column if not exists notrack boolean not null default false;

alter table public.tours_generated
  drop constraint if exists tours_generated_device_id_chk;
alter table public.tours_generated
  add constraint tours_generated_device_id_chk
  check (device_id is null or device_id ~ '^[A-Za-z0-9_-]{8,80}$');

create index if not exists tours_generated_device_id_idx
  on public.tours_generated (device_id)
  where device_id is not null;

comment on column public.tours_generated.device_id is
  'Anonymous device id. Same value as page_views.session_id in the usage project (localStorage tripme_session_id).';
comment on column public.tours_generated.notrack is
  'True when the creating browser had tripme_notrack set. Page views stay off; the flag is kept so owner tests can be filtered.';

revoke select on table public.tours_generated from anon, authenticated;
grant select (
  id, place, lat, lng, lang, duration, title, stations, route, model,
  rating_sum, rating_count, created_at
) on table public.tours_generated to anon, authenticated;

notify pgrst, 'reload schema';
